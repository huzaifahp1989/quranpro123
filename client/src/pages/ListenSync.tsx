import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Headphones, Mic, Pause, Play, Sparkles } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { AudioPlayer } from "@/components/AudioPlayer";
import { SurahPicker } from "@/components/SurahPicker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettings } from "@/lib/settings";
import { type Surah } from "@shared/schema";
import {
  useReciterCatalog,
  findReciter,
  isSurahReciterId,
  buildSurahAudioUrl,
} from "@/lib/reciters";
import { useReciterTimings, type AyahSeekTarget } from "@/lib/ayah-timings";
import {
  addRecentlyPlayed,
  readRecentlyPlayed,
} from "@/lib/audio-prefs";
import { cn } from "@/lib/utils";

const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";

interface FollowVerse {
  numberInSurah: number;
  arabic: string;
  english: string;
  audio: string | null;
}

// Mirrors the reader: use the dev proxy for the audio CDN during development.
function normalizeAudio(raw?: string): string | null {
  if (!raw) return null;
  const https = raw.replace(/^http:\/\//, "https://");
  if (import.meta.env.DEV) {
    return https.replace("https://cdn.islamic.network/quran/audio", "/quran-audio");
  }
  return https;
}

function readInitialSurah(): number {
  const raw = new URLSearchParams(window.location.search).get("surah");
  const n = parseInt(raw ?? "", 10);
  return Number.isFinite(n) && n >= 1 && n <= 114 ? n : 1;
}

function readInitialReciter(fallback: string): string {
  const raw = new URLSearchParams(window.location.search).get("reciter");
  return raw || fallback;
}

/**
 * One ayah of the followed text. Memoised so the live highlight only re-renders
 * the rows whose active state actually changed while a surah is playing.
 */
const AyahRow = memo(function AyahRow({
  index,
  verse,
  active,
  isPlaying,
  surahNumber,
  onPlay,
}: {
  index: number;
  verse: FollowVerse;
  active: boolean;
  isPlaying: boolean;
  surahNumber: number;
  onPlay: (index: number) => void;
}) {
  return (
    <div
      data-sync-verse={index + 1}
      className={cn(
        "rounded-2xl border p-4 transition-colors duration-300 sm:p-5",
        active
          ? "border-primary/50 bg-primary/10 shadow-card ring-1 ring-primary/20"
          : "border-border bg-card hover:bg-accent/50"
      )}
    >
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => onPlay(index)}
          aria-label={`Play ayah ${verse.numberInSurah}`}
          data-testid={`button-follow-ayah-${verse.numberInSurah}`}
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors",
            active
              ? "bg-brand-gradient text-white"
              : "bg-primary/10 text-primary hover:bg-primary/20"
          )}
        >
          {active && isPlaying ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4 translate-x-[1px]" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-primary">
              Ayah {verse.numberInSurah}
              {active && isPlaying && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                  <Sparkles className="h-3 w-3" />
                  Reciting
                </span>
              )}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {surahNumber}:{verse.numberInSurah}
            </span>
          </div>
          <p
            className={cn(
              "arabic-display mt-3 text-right text-xl leading-loose transition-colors sm:text-2xl",
              active && "text-foreground"
            )}
            dir="rtl"
            lang="ar"
          >
            {verse.arabic}
          </p>
          {verse.english && (
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {verse.english}
            </p>
          )}
        </div>
      </div>
    </div>
  );
});

export default function ListenSync() {
  const { settings, updateSettings, toggleTheme } = useSettings();
  const { catalog, isLoading: isCatalogLoading } = useReciterCatalog();

  const [surahNumber, setSurahNumber] = useState(readInitialSurah);
  const [reciter, setReciter] = useState(() => readInitialReciter(settings.defaultReciter));
  const [currentVerse, setCurrentVerse] = useState(1);
  const [activeAyah, setActiveAyah] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPlayerVisible, setIsPlayerVisible] = useState(false);
  const [playerMinimized, setPlayerMinimized] = useState(true);
  const [shouldAutoPlay, setShouldAutoPlay] = useState(false);
  const [seekTarget, setSeekTarget] = useState<AyahSeekTarget | null>(null);
  const seekKeyRef = useRef(0);
  const [playToken, setPlayToken] = useState(0);
  const pendingReciterSeekRef = useRef(false);
  const [recent, setRecent] = useState(() => readRecentlyPlayed());

  const { data: surahs } = useQuery<Surah[]>({
    queryKey: ["surahs"],
    staleTime: 1000 * 60 * 60,
    queryFn: async () => {
      const res = await fetch(`${ALQURAN_CLOUD_API}/surah`);
      const json = await res.json();
      if (json.code !== 200 || !json.data) throw new Error("Failed to fetch surahs");
      return json.data.map((s: any) => ({
        number: s.number,
        name: s.name,
        englishName: s.englishName,
        englishNameTranslation: s.englishNameTranslation,
        numberOfAyahs: s.numberOfAyahs,
        revelationType: s.revelationType,
      })) as Surah[];
    },
  });

  const { data: verses, isLoading } = useQuery<FollowVerse[]>({
    queryKey: ["listen-sync", surahNumber, reciter],
    staleTime: 1000 * 60 * 30,
    queryFn: async () => {
      // Whole-surah reciters aren't published by alquran.cloud; the text payload
      // comes from a per-ayah edition while their audio is served by mp3quran.
      const audioEdition = isSurahReciterId(reciter) ? "ar.alafasy" : reciter;
      const res = await fetch(
        `${ALQURAN_CLOUD_API}/surah/${surahNumber}/editions/quran-uthmani,${audioEdition},en.sahih`
      );
      const json = await res.json();
      if (json.code !== 200 || !json.data) throw new Error("Failed to load surah");
      const [arabicData, audioData, englishData] = json.data;
      return arabicData.ayahs.map((ayah: any, i: number) => ({
        numberInSurah: ayah.numberInSurah,
        arabic: ayah.text as string,
        english: (englishData?.ayahs?.[i]?.text as string) ?? "",
        audio: normalizeAudio(audioData?.ayahs?.[i]?.audio),
      }));
    },
  });

  const currentSurah = surahs?.find((s) => s.number === surahNumber);
  const totalVerses = verses?.length ?? 0;
  const currentVerseData = verses?.[currentVerse - 1];
  const activeReciter = findReciter(catalog, reciter);
  const isSurahReciter = isSurahReciterId(reciter) || activeReciter?.source === "surah";

  const reciterTimings = useReciterTimings(activeReciter?.name, isSurahReciter);

  // A whole-surah reciter the catalogue no longer offers (a stale link, or one
  // whose dataset coverage wasn't complete so it can't be followed ayah-by-ayah)
  // would leave playback with no audio. Fall back to the default reciter so
  // every ayah still plays in a reciter's own voice.
  useEffect(() => {
    if (isCatalogLoading) return;
    if (!isSurahReciterId(reciter)) return;
    if (findReciter(catalog, reciter)) return;
    const fallback =
      findReciter(catalog, settings.defaultReciter)?.identifier ?? catalog[0]?.identifier;
    if (fallback && fallback !== reciter) setReciter(fallback);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, isCatalogLoading, reciter]);

  // The dataset's offsets are only valid for its own audio file, so tracked
  // reciters stream that file — otherwise the seek lands on the wrong ayah.
  const datasetSurahAudioUrl = isSurahReciter ? reciterTimings.audioUrlFor(surahNumber) : null;
  const audioUrl = isSurahReciter
    ? datasetSurahAudioUrl ?? buildSurahAudioUrl(activeReciter, surahNumber)
    : currentVerseData?.audio ?? null;

  // Keep the URL in sync so a followed surah is shareable / bookmarkable.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set("surah", String(surahNumber));
    params.set("reciter", reciter);
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  }, [surahNumber, reciter]);

  // Reset the one-shot autoplay flag (matches the reader / listener behaviour).
  useEffect(() => {
    if (!shouldAutoPlay) return;
    const timer = setTimeout(() => setShouldAutoPlay(false), 150);
    return () => clearTimeout(timer);
  }, [shouldAutoPlay]);

  // Per-ayah reciters: the ayah that is playing is simply the current verse.
  useEffect(() => {
    if (!isSurahReciter) setActiveAyah(currentVerse);
  }, [isSurahReciter, currentVerse]);

  // Keep the actively reciting ayah centred as it changes.
  useEffect(() => {
    if (!isPlaying) return;
    const el = document.querySelector(`[data-sync-verse="${activeAyah}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeAyah, isPlaying]);

  // Whole-surah reciters: work out which ayah the playhead is inside from the
  // start offsets, updating state only when it crosses into a new ayah.
  const handleTimeUpdate = (seconds: number) => {
    if (!isSurahReciter) return;
    const ms = seconds * 1000;
    let next = 1;
    for (let n = 1; n <= totalVerses; n += 1) {
      const start = reciterTimings.startMsFor(surahNumber, n);
      if (start == null) continue;
      if (start <= ms) next = n;
      else break;
    }
    setActiveAyah((prev) => (prev === next ? prev : next));
  };

  const selectSurah = (n: number) => {
    setSurahNumber(n);
    setCurrentVerse(1);
    setActiveAyah(1);
    setSeekTarget(null);
    setIsPlaying(false);
    setShouldAutoPlay(false);
    setIsPlayerVisible(false);
  };

  const startPlaybackFrom = (verseIndex: number) => {
    setCurrentVerse(verseIndex + 1);
    if (isSurahReciter) {
      const ms = reciterTimings.startMsFor(surahNumber, verseIndex + 1);
      seekKeyRef.current += 1;
      setSeekTarget({ ms: ms ?? 0, key: seekKeyRef.current });
    } else {
      setActiveAyah(verseIndex + 1);
    }
    setIsPlayerVisible(true);
    setShouldAutoPlay(true);
    setIsPlaying(true);
    setPlayToken((t) => t + 1);
    addRecentlyPlayed(surahNumber, reciter);
    setRecent(readRecentlyPlayed());
  };

  const togglePlay = () => {
    if (!verses || verses.length === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    setIsPlayerVisible(true);
    setShouldAutoPlay(true);
    setIsPlaying(true);
    setPlayToken((t) => t + 1);
    addRecentlyPlayed(surahNumber, reciter);
    setRecent(readRecentlyPlayed());
  };

  const handleReciterChange = (value: string) => {
    setReciter(value);
    // Persist the choice as the app-wide default so playing a surah elsewhere
    // uses this qari, not the stock default.
    updateSettings({ defaultReciter: value });
    setSeekTarget(null);
    setIsPlayerVisible(true);
    setIsPlaying(true);
    setShouldAutoPlay(true);
    setPlayToken((t) => t + 1);
    pendingReciterSeekRef.current = true;
    setPlayerMinimized(true);
  };

  // Once a whole-surah reciter's timings are ready, line the playhead up with the
  // ayah we were on before switching.
  useEffect(() => {
    if (!pendingReciterSeekRef.current) return;
    if (!isSurahReciter) {
      pendingReciterSeekRef.current = false;
      return;
    }
    if (reciterTimings.isLoading) return;
    pendingReciterSeekRef.current = false;
    const ms = reciterTimings.startMsFor(surahNumber, currentVerse);
    if (ms != null) {
      seekKeyRef.current += 1;
      setSeekTarget({ ms, key: seekKeyRef.current });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSurahReciter, reciterTimings, surahNumber, currentVerse]);

  const handleNext = () => {
    if (verses && currentVerse < verses.length) {
      setCurrentVerse(currentVerse + 1);
      setShouldAutoPlay(true);
    } else if (surahNumber < 114) {
      selectSurah(surahNumber + 1);
      setIsPlaying(true);
      setShouldAutoPlay(true);
    } else {
      setIsPlaying(false);
    }
  };

  const handlePrevious = () => {
    if (currentVerse > 1) {
      setCurrentVerse(currentVerse - 1);
      return;
    }
    if (surahNumber > 1) {
      const prev = surahs?.find((s) => s.number === surahNumber - 1);
      if (prev) {
        setSurahNumber(surahNumber - 1);
        setCurrentVerse(prev.numberOfAyahs);
      }
    }
  };

  // Whole-surah reciters have one track per surah, so next/previous move between surahs.
  const goToNextSurah = () => {
    if (surahNumber < 114) {
      selectSurah(surahNumber + 1);
      setIsPlaying(true);
      setShouldAutoPlay(true);
    } else {
      setIsPlaying(false);
    }
  };

  const goToPreviousSurah = () => {
    if (surahNumber > 1) {
      selectSurah(surahNumber - 1);
      setIsPlaying(true);
      setShouldAutoPlay(true);
    }
  };

  const surahLabel = (n: number) => surahs?.find((s) => s.number === n)?.englishName ?? `Surah ${n}`;

  const rows = useMemo(() => verses ?? [], [verses]);

  return (
    <div className="pb-10">
      <TopNav
        title="Listen & Follow"
        subtitle="Follow the recitation ayah by ayah"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="audio"
      />

      {/* ---------------- Follow-along hero ---------------- */}
      <section className="relative isolate overflow-hidden bg-brand-gradient text-white">
        <div className="islamic-pattern absolute inset-0 opacity-50" aria-hidden="true" />
        <div className="page-shell relative py-10 sm:py-12">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium backdrop-blur">
                <Sparkles className="h-3.5 w-3.5 text-gold" />
                Follow the ayaat
              </span>
              <h1 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                {currentSurah?.englishName ?? `Surah ${surahNumber}`}
              </h1>
              <p className="mt-2 text-sm text-white/80 sm:text-base">
                The current ayah highlights and scrolls into view as{" "}
                {activeReciter?.name ?? "the reciter"} recites.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  disabled={!verses || verses.length === 0}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-forest shadow-lift transition-all hover:bg-white/90 active:scale-[0.98] disabled:opacity-60"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {isPlaying ? "Pause" : "Play and follow"}
                </button>
                <Link href={`/listen?surah=${surahNumber}&reciter=${reciter}`}>
                  <span className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-sm font-semibold backdrop-blur transition-colors hover:bg-white/20">
                    <Headphones className="h-4 w-4" />
                    Open in player
                  </span>
                </Link>
              </div>
            </div>

            <div className="w-full shrink-0 animate-scale-in lg:max-w-sm">
              <div className="rounded-3xl border border-white/15 bg-white/10 p-5 shadow-lift backdrop-blur-xl">
                <p className="text-[11px] uppercase tracking-wider text-white/60">Reciting now</p>
                <div className="mt-3 flex items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 font-display text-sm font-bold">
                    {(activeReciter?.name ?? reciter)
                      .split(" ")
                      .filter((p) => p && !p.startsWith("("))
                      .slice(0, 2)
                      .map((p) => p.charAt(0))
                      .join("")
                      .toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{activeReciter?.name}</p>
                    <p className="text-xs text-white/70">{activeReciter?.style}</p>
                  </div>
                </div>
                {totalVerses > 0 && (
                  <div className="mt-5 flex items-center justify-between border-t border-white/15 pt-4 text-xs text-white/80">
                    <span>Ayah {activeAyah}</span>
                    <span>of {totalVerses}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Controls ---------------- */}
      <section className="page-shell py-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <SurahPicker surahs={surahs} selected={surahNumber} onSelect={selectSurah} />

          <Select value={reciter} onValueChange={handleReciterChange}>
            <SelectTrigger className="h-11 rounded-full" aria-label="Select reciter">
              <div className="flex items-center gap-2 truncate">
                <Mic className="h-4 w-4 shrink-0 text-primary" />
                <SelectValue placeholder="Select reciter" />
              </div>
            </SelectTrigger>
            <SelectContent className="max-h-[320px]">
              {catalog.map((r) => (
                <SelectItem key={r.identifier} value={r.identifier}>
                  <div className="flex flex-col text-left">
                    <span className="font-medium">{r.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {r.style}
                      {r.source === "surah" ? " · Full surah · ayah synced" : " · Ayah by ayah"}
                    </span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </section>

      {/* ---------------- Follow-along text ---------------- */}
      <section className="page-shell">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">Follow along</h2>
          <span className="text-xs text-muted-foreground">
            Tap any ayah to play from there
          </span>
        </div>

        {isLoading || !verses ? (
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((verse, index) => (
              <AyahRow
                key={verse.numberInSurah}
                index={index}
                verse={verse}
                active={index + 1 === activeAyah}
                isPlaying={isPlaying}
                surahNumber={surahNumber}
                onPlay={startPlaybackFrom}
              />
            ))}
          </div>
        )}
      </section>

      {/* ---------------- Recently played ---------------- */}
      <section className="page-shell pt-10">
        <div className="rounded-3xl border border-border bg-card p-6 shadow-card">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <Headphones className="h-4 w-4" />
            Recently Played
          </div>
          {recent.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              Nothing yet. Press play and your recent recitations will appear here.
            </p>
          ) : (
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {recent.slice(0, 6).map((item) => (
                <li key={`${item.surah}-${item.reciter}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setSurahNumber(item.surah);
                      setReciter(item.reciter);
                      setCurrentVerse(1);
                      setActiveAyah(1);
                      setIsPlaying(false);
                      setIsPlayerVisible(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors hover:bg-accent"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 font-display text-xs font-bold text-primary">
                      {item.surah}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {surahLabel(item.surah)}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {findReciter(catalog, item.reciter)?.name ?? item.reciter}
                      </span>
                    </span>
                    <Play className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5">
            <Link href="/reciters">
              <span className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline">
                Browse all reciters
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* ---------------- Docked player ---------------- */}
      {(isPlayerVisible || isPlaying || shouldAutoPlay) && (
        <AudioPlayer
          visible={isPlayerVisible}
          minimized={playerMinimized}
          onMinimizeToggle={() => setPlayerMinimized((v) => !v)}
          audioUrl={audioUrl}
          currentVerse={isSurahReciter ? 1 : currentVerse}
          totalVerses={isSurahReciter ? 1 : totalVerses}
          mode={isSurahReciter ? "surah" : "ayah"}
          surahName={currentSurah?.englishName}
          onPrevious={isSurahReciter ? goToPreviousSurah : handlePrevious}
          onNext={isSurahReciter ? goToNextSurah : handleNext}
          onVerseChange={setCurrentVerse}
          selectedReciter={reciter}
          onReciterChange={handleReciterChange}
          isLoading={isLoading || (isSurahReciter && isCatalogLoading)}
          seekTarget={isSurahReciter ? seekTarget : null}
          fallbackAudioUrl={isSurahReciter ? buildSurahAudioUrl(activeReciter, surahNumber) : null}
          playToken={playToken}
          onTimeUpdate={handleTimeUpdate}
          onPlayingChange={setIsPlaying}
          shouldAutoPlay={shouldAutoPlay}
          isPlaying={isPlaying}
          hasBottomNav={true}
          onClose={() => {
            setIsPlayerVisible(false);
            setIsPlaying(false);
            setPlayerMinimized(true);
          }}
          onEnded={isSurahReciter ? goToNextSurah : undefined}
        />
      )}
    </div>
  );
}
