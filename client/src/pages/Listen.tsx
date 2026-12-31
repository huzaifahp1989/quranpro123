import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  Headphones,
  Heart,
  ListMusic,
  Mic,
  Pause,
  Play,
  Search,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { AudioPlayer } from "@/components/AudioPlayer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettings } from "@/lib/settings";
import { type Surah } from "@shared/schema";
import {
  useReciterCatalog,
  findReciter,
  isSurahReciterId,
  buildSurahAudioUrl,
} from "@/lib/reciters";
import { useReciterTimings, useTimedReciterNames, normalizeReciterName, type AyahSeekTarget } from "@/lib/ayah-timings";
import {
  addRecentlyPlayed,
  readFavouriteReciters,
  readRecentlyPlayed,
  toggleFavouriteReciter,
  type FavouriteReciter,
} from "@/lib/audio-prefs";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";

interface ListenVerse {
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

function initialsFor(name: string): string {
  return name
    .split(" ")
    .filter((part) => part && !part.startsWith("("))
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

function SurahPicker({
  surahs,
  selected,
  onSelect,
}: {
  surahs?: Surah[];
  selected: number;
  onSelect: (n: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const list = surahs ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.englishName.toLowerCase().includes(q) ||
        s.englishNameTranslation.toLowerCase().includes(q) ||
        String(s.number) === q ||
        s.name.includes(query.trim())
    );
  }, [surahs, query]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Choose a surah"
          className="flex h-11 w-full items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium transition-colors hover:bg-accent"
        >
          <ListMusic className="h-4 w-4 shrink-0 text-primary" />
          <span className="truncate">Choose a surah</span>
        </button>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-display">Select a Surah</SheetTitle>
        </SheetHeader>
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or number"
            aria-label="Search surahs"
            className="h-11 rounded-full pl-9"
          />
        </div>
        <div className="scrollbar-thin mt-3 -mx-2 flex-1 overflow-y-auto px-2">
          {filtered.map((surah) => (
            <button
              key={surah.number}
              type="button"
              onClick={() => {
                onSelect(surah.number);
                setOpen(false);
                setQuery("");
              }}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-accent",
                surah.number === selected && "bg-primary/10"
              )}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 font-display text-xs font-bold text-primary">
                {surah.number}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">
                  {surah.englishName}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {surah.englishNameTranslation} · {surah.numberOfAyahs} ayahs
                </span>
              </span>
              <span className="arabic-display shrink-0 text-base text-muted-foreground" dir="rtl">
                {surah.name.replace(/^سُورَةُ\s*/, "")}
              </span>
            </button>
          ))}
          {surahs && filtered.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              No surahs match “{query}”.
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export default function Listen() {
  const { settings, updateSettings, toggleTheme } = useSettings();
  const { catalog, isLoading: isCatalogLoading } = useReciterCatalog();

  const [surahNumber, setSurahNumber] = useState(readInitialSurah);
  const [reciter, setReciter] = useState(() => readInitialReciter(settings.defaultReciter));
  const [currentVerse, setCurrentVerse] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPlayerVisible, setIsPlayerVisible] = useState(false);
  const [playerMinimized, setPlayerMinimized] = useState(true);
  const [shouldAutoPlay, setShouldAutoPlay] = useState(false);
  const [favourites, setFavourites] = useState<FavouriteReciter[]>(() =>
    readFavouriteReciters()
  );
  const [recent, setRecent] = useState(() => readRecentlyPlayed());
  const [seekTarget, setSeekTarget] = useState<AyahSeekTarget | null>(null);
  const seekKeyRef = useRef(0);
  // Bumped on every tap / reciter switch to force playback to start at once.
  const [playToken, setPlayToken] = useState(0);
  // Set when the reciter changes so we can re-seek to the current ayah once the
  // new reciter's timing data has loaded (keeps whole-surah playback accurate).
  const pendingReciterSeekRef = useRef(false);
  // Remember which untimed reciter we've already told the user about.
  const untimedWarnedRef = useRef<string | null>(null);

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

  const { data: verses, isLoading } = useQuery<ListenVerse[]>({
    queryKey: ["listen", surahNumber, reciter],
    staleTime: 1000 * 60 * 30,
    queryFn: async () => {
      // Whole-surah reciters aren't published by alquran.cloud; fall back to a per-ayah
      // edition for the text payload (their audio is served by mp3quran instead).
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

  // Ayah start offsets so a tapped ayah plays exactly inside a whole-surah track.
  const reciterTimings = useReciterTimings(activeReciter?.name, isSurahReciter);
  const timedReciterNames = useTimedReciterNames();

  // The dataset's offsets are only valid for its own audio file (often a
  // different recording than the mp3quran track), so tracked reciters stream
  // that file — otherwise the seek lands on the wrong ayah.
  const datasetSurahAudioUrl = isSurahReciter ? reciterTimings.audioUrlFor(surahNumber) : null;
  const audioUrl = isSurahReciter
    ? datasetSurahAudioUrl ?? buildSurahAudioUrl(activeReciter, surahNumber)
    : currentVerseData?.audio ?? null;
  const currentReciter = activeReciter;
  const isFavouriteReciter = favourites.some((f) => f.identifier === reciter);

  // Keep the URL in sync so a listened surah is shareable / bookmarkable.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set("surah", String(surahNumber));
    params.set("reciter", reciter);
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  }, [surahNumber, reciter]);

  // Reset the one-shot autoplay flag (matches the reader's behaviour).
  useEffect(() => {
    if (!shouldAutoPlay) return;
    const timer = setTimeout(() => setShouldAutoPlay(false), 150);
    return () => clearTimeout(timer);
  }, [shouldAutoPlay]);

  // Keep the actively playing ayah in view.
  useEffect(() => {
    if (!isPlaying) return;
    const el = document.querySelector(`[data-listen-verse="${currentVerse}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [currentVerse, isPlaying]);

  const selectSurah = (n: number) => {
    setSurahNumber(n);
    setCurrentVerse(1);
    setSeekTarget(null);
    setIsPlaying(false);
    setShouldAutoPlay(false);
    setIsPlayerVisible(false);
  };

  const startPlaybackFrom = (verseIndex: number) => {
    setCurrentVerse(verseIndex + 1);
    // Whole-surah reciters serve one track per surah, so seek to the tapped
    // ayah's offset (falls back to the start of the surah when untimed).
    if (isSurahReciter) {
      const ms = reciterTimings.startMsFor(surahNumber, verseIndex + 1);
      if (ms == null && !reciterTimings.isLoading && untimedWarnedRef.current !== reciter) {
        untimedWarnedRef.current = reciter;
        toast({
          title: "Playing from the start of the surah",
          description: `${activeReciter?.name ?? "This reciter"} has no per-ayah timings. Pick a reciter tagged "Ayah" to jump to an exact ayah.`,
        });
      }
      seekKeyRef.current += 1;
      setSeekTarget({ ms: ms ?? 0, key: seekKeyRef.current });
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
    // Persist the choice as the app-wide default so playing a surah elsewhere —
    // e.g. from Home's "Popular Surahs" — uses this qari, not the stock default.
    updateSettings({ defaultReciter: value });
    setSeekTarget(null);
    // Resume at once with the newly chosen reciter instead of stopping and
    // making the user press play again.
    setIsPlayerVisible(true);
    setIsPlaying(true);
    setShouldAutoPlay(true);
    setPlayToken((t) => t + 1);
    // Whole-surah reciters serve a single track per surah, so line up a seek to
    // the ayah we're on once the new reciter's timings resolve.
    pendingReciterSeekRef.current = true;
    // Keep the player slim; the user can expand it from the chevron.
    setPlayerMinimized(true);
  };

  // Once a whole-surah reciter's timing data is ready, seek to the ayah we were
  // on before the reciter switch so playback stays accurate.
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
      setSurahNumber(surahNumber + 1);
      setCurrentVerse(1);
      setIsPlaying(true);
      setShouldAutoPlay(true);
      addRecentlyPlayed(surahNumber + 1, reciter);
      setRecent(readRecentlyPlayed());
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
      setSurahNumber(surahNumber + 1);
      setCurrentVerse(1);
      setIsPlaying(true);
      setShouldAutoPlay(true);
      addRecentlyPlayed(surahNumber + 1, reciter);
      setRecent(readRecentlyPlayed());
    } else {
      setIsPlaying(false);
    }
  };

  const goToPreviousSurah = () => {
    if (surahNumber > 1) {
      setSurahNumber(surahNumber - 1);
      setCurrentVerse(1);
      setIsPlaying(true);
      setShouldAutoPlay(true);
    }
  };

  const handleToggleFavourite = () => {
    toggleFavouriteReciter(reciter);
    setFavourites(readFavouriteReciters());
  };

  const surahLabel = (n: number) => surahs?.find((s) => s.number === n)?.englishName ?? `Surah ${n}`;

  return (
    <div className="pb-10">
      <TopNav
        title="Listen"
        subtitle="Continuous recitation with a full-featured player"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="audio"
      />

      {/* ---------------- Now playing hero ---------------- */}
      <section className="relative isolate overflow-hidden bg-brand-gradient text-white">
        <div className="islamic-pattern absolute inset-0 opacity-50" aria-hidden="true" />
        <div className="page-shell relative py-10 sm:py-12">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium backdrop-blur">
                <Headphones className="h-3.5 w-3.5 text-gold" />
                Quran Audio
              </span>
              <h1 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                {currentSurah?.englishName ?? `Surah ${surahNumber}`}
              </h1>
              <p className="mt-2 text-sm text-white/80 sm:text-base">
                {currentSurah
                  ? `${currentSurah.englishNameTranslation} · ${currentSurah.numberOfAyahs} ayahs · ${currentSurah.revelationType}`
                  : "Loading surah details…"}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  disabled={!verses || verses.length === 0}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-forest shadow-lift transition-all hover:bg-white/90 active:scale-[0.98] disabled:opacity-60"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {isPlaying ? "Pause" : "Play surah"}
                </button>
                <button
                  type="button"
                  onClick={handleToggleFavourite}
                  aria-pressed={isFavouriteReciter}
                  aria-label={
                    isFavouriteReciter
                      ? `Remove ${currentReciter?.name} from favourites`
                      : `Add ${currentReciter?.name} to favourites`
                  }
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-sm font-semibold backdrop-blur transition-colors hover:bg-white/20"
                >
                  <Heart className={cn("h-4 w-4", isFavouriteReciter && "fill-current text-gold")} />
                  {isFavouriteReciter ? "Favourited" : "Favourite reciter"}
                </button>
              </div>
            </div>

            <div className="w-full shrink-0 animate-scale-in lg:max-w-sm">
              <div className="rounded-3xl border border-white/15 bg-white/10 p-5 shadow-lift backdrop-blur-xl">
                <p className="text-[11px] uppercase tracking-wider text-white/60">Reciting now</p>
                <div className="mt-3 flex items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 font-display text-sm font-bold">
                    {initialsFor(currentReciter?.name ?? reciter)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{currentReciter?.name}</p>
                    <p className="text-xs text-white/70">{currentReciter?.style}</p>
                  </div>
                </div>
                {totalVerses > 0 && (
                  <div className="mt-5 flex items-center justify-between border-t border-white/15 pt-4 text-xs text-white/80">
                    <span>Ayah {currentVerse}</span>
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
                      {r.source === "surah"
                        ? timedReciterNames.has(normalizeReciterName(r.name))
                          ? " · Full surah · exact ayah"
                          : " · Full surah · from start"
                        : ""}
                    </span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </section>

      {/* ---------------- Verses ---------------- */}
      <section className="page-shell">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">Ayahs</h2>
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
            {verses.map((verse, index) => {
              const active = !isSurahReciter && index + 1 === currentVerse;
              return (
                <div
                  key={verse.numberInSurah}
                  data-listen-verse={index + 1}
                  className={cn(
                    "rounded-2xl border p-4 transition-colors sm:p-5",
                    active
                      ? "border-primary/50 bg-primary/5 shadow-card"
                      : "border-border bg-card hover:bg-accent/60"
                  )}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => startPlaybackFrom(index)}
                      aria-label={`Play ayah ${verse.numberInSurah}`}
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors",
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
                        <span className="text-xs font-semibold text-primary">
                          Ayah {verse.numberInSurah}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {surahNumber}:{verse.numberInSurah}
                        </span>
                      </div>
                      <p
                        className="arabic-display mt-3 text-right text-xl leading-loose sm:text-2xl"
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
            })}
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
