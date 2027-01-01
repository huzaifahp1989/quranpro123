import { useState, useEffect, useRef, useMemo, Fragment } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  Loader2,
  BookOpen,
  Play,
  Mic,
  Settings2,
  Eye,
  EyeOff,
  CornerDownRight,
  ChevronDown,
  ChevronUp,
  ChevronsUp,
  Minus,
  Plus,
  Type,
  Sparkles,
  History,
  Bookmark,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SurahSelector } from "@/components/SurahSelector";
import { VerseDisplay } from "@/components/VerseDisplay";
import { AudioPlayer } from "@/components/AudioPlayer";
import { OfflineSaveButton } from "@/components/OfflineSaveButton";
import { TafseerPanel } from "@/components/TafseerPanel";
import { VoiceRecognitionButton } from "@/components/VoiceRecognitionButton";
import { TopNav } from "@/components/TopNav";
import { Surah, VerseWithTranslations, Tafseer, allJuz } from "@shared/schema";
import {
  useReciterCatalog,
  findReciter,
  isSurahReciterId,
  buildSurahAudioUrl,
} from "@/lib/reciters";
import { useReciterTimings, useTimedReciterNames, normalizeReciterName, type AyahSeekTarget } from "@/lib/ayah-timings";
import { fetchQuranEncSurah, fetchQuranEncTranslations, quranEncAudioUrl } from "@/lib/islamic-content";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettings, readerBgClass } from "@/lib/settings";
import { useReadingLog } from "@/hooks/use-reading-log";
import { useNotes } from "@/hooks/use-notes";
import { addRecentlyPlayed } from "@/lib/audio-prefs";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const TOTAL_QURAN_AYAHS = 6236;

// The app scrolls an inner container (see the App shell), not the window, so
// find the nearest vertically-scrolling ancestor to read or change its offset.
function findScrollContainer(el: HTMLElement | null): HTMLElement | null {
  let node: HTMLElement | null = el;
  while (node) {
    const overflowY = getComputedStyle(node).overflowY;
    if (overflowY === "auto" || overflowY === "scroll") return node;
    node = node.parentElement;
  }
  return null;
}

// Easy explanation payloads served by /api/surah-info and /api/juz-info.
interface SurahOverview {
  surah: number;
  shortText: string;
  text: string;
  source: string;
}

interface JuzOverview {
  juz: number;
  name: string;
  arabicName: string;
  startSurah: number;
  startAyah: number;
  endSurah: number;
  endAyah: number;
  surahs: { number: number; shortText: string }[];
}

export default function QuranReader() {
  const { settings, updateSettings, toggleTheme } = useSettings();
  const theme = settings.theme;
  const { logAyahs, lastRead, setLastRead, todayCount, totalAyahs } = useReadingLog();
  const { noteFor, addNote, updateNote, deleteNote } = useNotes();

  const initialJuz = parseInt(new URLSearchParams(window.location.search).get("juz") || "");

  const [mode, setMode] = useState<"surah" | "juz">(
    Number.isFinite(initialJuz) && initialJuz >= 1 && initialJuz <= 30 ? "juz" : "surah"
  );
  const [selectedSurah, setSelectedSurah] = useState(() => {
    const s = parseInt(new URLSearchParams(window.location.search).get("surah") || "");
    return Number.isFinite(s) && s >= 1 && s <= 114 ? s : 1;
  });
  const [selectedJuz, setSelectedJuz] = useState(
    Number.isFinite(initialJuz) && initialJuz >= 1 && initialJuz <= 30 ? initialJuz : 1
  );
  const [currentVerse, setCurrentVerse] = useState(() => {
    const a = parseInt(new URLSearchParams(window.location.search).get("ayah") || "");
    return Number.isFinite(a) && a >= 1 ? a : 1;
  });
  const [selectedReciter, setSelectedReciter] = useState(
    new URLSearchParams(window.location.search).get("reciter") || settings.defaultReciter
  );
  const [isTafseerOpen, setIsTafseerOpen] = useState(false);
  const [selectedVerseForTafseer, setSelectedVerseForTafseer] = useState<number | null>(null);
  const [tafsirEdition, setTafsirEdition] = useState<string>(() => {
    return localStorage.getItem("tafsirEdition") || settings.defaultTafsir;
  });
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [isPlayerVisible, setIsPlayerVisible] = useState(false);
  const [playerMinimized, setPlayerMinimized] = useState(true);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [shouldAutoPlay, setShouldAutoPlay] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<{ surah: number; ayah: number } | null>(null);
  const [bookmarkedVerses, setBookmarkedVerses] = useState<{ surah: number; ayah: number }[]>([]);
  const [memorizeMode, setMemorizeMode] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [jumpAyah, setJumpAyah] = useState("");
  const [noteTarget, setNoteTarget] = useState<number | null>(null);
  const [noteText, setNoteText] = useState("");
  const [noteTags, setNoteTags] = useState("");
  const [overviewExpanded, setOverviewExpanded] = useState(false);
  const loggedRef = useRef<string>("");

  const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";

  // Merged reciter catalogue (17 ayah-synced + 200+ whole-surah reciters).
  const { catalog, isLoading: isCatalogLoading } = useReciterCatalog();
  const activeReciter = findReciter(catalog, selectedReciter);
  const isSurahReciter = isSurahReciterId(selectedReciter) || activeReciter?.source === "surah";

  // Ayah start offsets so a tapped ayah plays exactly inside a whole-surah track.
  const reciterTimings = useReciterTimings(activeReciter?.name, isSurahReciter);
  const timedReciterNames = useTimedReciterNames();
  const [seekTarget, setSeekTarget] = useState<AyahSeekTarget | null>(null);
  const seekKeyRef = useRef(0);
  // Bumped on every tap / reciter switch to force playback to start at once.
  const [playToken, setPlayToken] = useState(0);
  // Set when the reciter changes so we can re-seek to the current ayah once the
  // new reciter's timing data has loaded (keeps whole-surah playback accurate).
  const pendingReciterSeekRef = useRef(false);
  // Remember which untimed reciter we've already told the user about.
  const untimedWarnedRef = useRef<string | null>(null);
  // Guards the live-follow highlight after we issue a seek: time reports from
  // before the audio reaches the target would otherwise flash the wrong ayah.
  const syncGuardRef = useRef<{ ms: number; until: number } | null>(null);

  // The timing dataset's offsets are only valid for its own audio file. When a
  // surah falls back to the mp3quran track, applying them would jump to the
  // wrong ayah — so only return an offset when we stream the dataset's file.
  const exactAyahOffsetMs = (surahNo: number, ayahNo: number): number | null =>
    reciterTimings.audioUrlFor(surahNo) ? reciterTimings.startMsFor(surahNo, ayahNo) : null;

  // A whole-surah reciter the catalogue no longer offers (a stale link, or one
  // whose dataset coverage wasn't complete so it can't be followed ayah-by-ayah)
  // would leave playback with no audio. Fall back to the default reciter so
  // every ayah still plays in a reciter's own voice.
  useEffect(() => {
    if (isCatalogLoading) return;
    if (!isSurahReciterId(selectedReciter)) return;
    if (findReciter(catalog, selectedReciter)) return;
    const fallback =
      findReciter(catalog, settings.defaultReciter)?.identifier ?? catalog[0]?.identifier;
    if (fallback && fallback !== selectedReciter) setSelectedReciter(fallback);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, isCatalogLoading, selectedReciter]);

  // Floating "back to top" helper: lets readers jump straight back up to the
  // controls (surah, reciter, jump-to-ayah) from deep inside a long surah.
  const pageRootRef = useRef<HTMLDivElement>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // QuranEnc translation edition chosen for the reading view ("" = default view).
  const quranEncKey = settings.quranEncTranslation;
  const { data: quranEncTranslations } = useQuery({
    queryKey: ["quranenc-translations"],
    staleTime: 1000 * 60 * 60 * 24,
    queryFn: () => fetchQuranEncTranslations(),
  });
  const quranEncMeta = quranEncKey
    ? (quranEncTranslations ?? []).find((t) => t.key === quranEncKey)
    : undefined;

  // Let the Translations page deep-link straight into a QuranEnc edition.
  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get("quranenc");
    if (key && key !== settings.quranEncTranslation) {
      updateSettings({ quranEncTranslation: key });
    }
    // Run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Exact boundaries of the selected Juz (start/end surah:ayah).
  const juzInfo = mode === "juz" ? allJuz[selectedJuz - 1] : undefined;
  const juzSurahList = useMemo(
    () =>
      juzInfo
        ? Array.from(
            { length: juzInfo.endSurah - juzInfo.startSurah + 1 },
            (_, i) => juzInfo.startSurah + i
          )
        : [],
    [juzInfo]
  );

  const { data: surahs, isLoading: isSurahsLoading } = useQuery<Surah[]>({
    queryKey: ["surahs"],
    queryFn: async () => {
      const res = await fetch(`${ALQURAN_CLOUD_API}/surah`);
      const json = await res.json();
      if (json.code !== 200 || !json.data) {
        throw new Error("Failed to fetch surahs");
      }
      const surahs: Surah[] = json.data.map((surah: any) => ({
        number: surah.number,
        name: surah.name,
        englishName: surah.englishName,
        englishNameTranslation: surah.englishNameTranslation,
        numberOfAyahs: surah.numberOfAyahs,
        revelationType: surah.revelationType,
      }));
      return surahs;
    },
  });

  const { data: verses, isLoading: isVersesLoading, error: versesError } = useQuery<VerseWithTranslations[]>({
    // In Juz mode the payload depends on the Juz (not the anchor surah), so the
    // key uses the Juz number — advancing surahs inside a Juz won't refetch.
    queryKey: ["content", mode, mode === "surah" ? selectedSurah : `juz-${selectedJuz}`, selectedReciter, quranEncKey],
    queryFn: async () => {
      // Whole-surah reciters aren't published by alquran.cloud, so use a per-ayah
      // edition for the text payload — their audio is served by mp3quran instead.
      const audioEdition = isSurahReciter ? "ar.alafasy" : selectedReciter;
      // `quran-tajweed` ships the same Arabic with inline tajweed markers plus a
      // per-ayah Mushaf `page`, so both reading extras ride along for free.
      const editions = `quran-uthmani,${audioEdition},ur.jalandhry,en.sahih,quran-tajweed`;
      const fetchSurah = async (surahNum: number): Promise<VerseWithTranslations[]> => {
        const res = await fetch(`${ALQURAN_CLOUD_API}/surah/${surahNum}/editions/${editions}`);
        const json = await res.json();
        if (json.code !== 200 || !json.data) {
          throw new Error("Failed to fetch surah data");
        }
        const [arabicData, audioData, urduData, englishData, tajweedData] = json.data;
        const base: VerseWithTranslations[] = arabicData.ayahs.map((ayah: any, index: number) => ({
          ayah: {
            number: ayah.number,
            numberInSurah: ayah.numberInSurah,
            text: ayah.text,
            tajweedText: tajweedData?.ayahs?.[index]?.text || undefined,
            mushafPage: tajweedData?.ayahs?.[index]?.page || undefined,
            audio: (() => {
              const raw = audioData.ayahs[index]?.audio || undefined;
              if (!raw) return undefined;
              return raw.replace(/^http:\/\//, "https://");
            })(),
            surah: {
              number: arabicData.number,
              name: arabicData.name,
              englishName: arabicData.englishName,
            },
          },
          urduTranslation: urduData?.ayahs?.[index]
            ? {
                text: urduData.ayahs[index].text || "",
                language: "Urdu",
                translator: "Fateh Muhammad Jalandhry",
              }
            : undefined,
          englishTranslation: englishData?.ayahs?.[index]
            ? {
                text: englishData.ayahs[index].text || "",
                language: "English",
                translator: "Sahih International",
              }
            : undefined,
        }));

        // Overlay the chosen QuranEnc translation (and its per-ayah audio) when a
        // QuranEnc edition is selected in the reading settings.
        if (quranEncKey) {
          try {
            const enc = await fetchQuranEncSurah(quranEncKey, surahNum);
            const byAyah = new Map(enc.map((a) => [Number(a.aya), a]));
            const hasAudio = Boolean(quranEncMeta?.audio_path);
            return base.map((v) => {
              const e = byAyah.get(v.ayah.numberInSurah);
              if (!e) return v;
              return {
                ...v,
                quranEncTranslation: {
                  text: e.translation,
                  language: quranEncMeta?.language_iso_code ?? "",
                  translator: quranEncMeta?.title ?? "QuranEnc",
                },
                quranEncAudio: hasAudio
                  ? quranEncAudioUrl(quranEncKey, surahNum, v.ayah.numberInSurah)
                  : undefined,
              };
            });
          } catch {
            return base;
          }
        }
        return base;
      };

      if (mode === "surah") {
        return await fetchSurah(selectedSurah);
      } else {
        try {
          const res = await fetch(`/api/juz/${selectedJuz}/${audioEdition}`, { headers: { Accept: "application/json" } });
          if (res.ok) {
            const json = await res.json().catch(() => null);
            if (Array.isArray(json)) {
              const mapped: VerseWithTranslations[] = json.map((item: any) => ({
                ayah: {
                  number: item.ayah.number,
                  numberInSurah: item.ayah.numberInSurah,
                  text: item.ayah.text,
                  audio: (() => {
                    const raw = item.ayah.audio || undefined;
                    if (!raw) return undefined;
                    const normalized = raw.replace(/^http:\/\//, "https://");
                    if (import.meta.env.DEV) {
                      return normalized.replace("https://cdn.islamic.network/quran/audio", "/quran-audio");
                    }
                    return normalized;
                  })(),
                  surah: item.ayah.surah,
                },
                urduTranslation: item.urduTranslation,
                englishTranslation: item.englishTranslation,
              }));
              return mapped;
            }
          }
        } catch (_err) {}

        const juz = allJuz[selectedJuz - 1];
        const surahRange = Array.from({ length: juz.endSurah - juz.startSurah + 1 }, (_, i) => juz.startSurah + i);
        const all = await Promise.all(surahRange.map((s) => fetchSurah(s)));
        const combined = all.flat();
        const filtered = combined.filter((v) => {
          const sNum = v.ayah.surah?.number || 0;
          const aNum = v.ayah.numberInSurah;
          if (sNum === juz.startSurah && aNum < juz.startAyah) return false;
          if (sNum === juz.endSurah && aNum > juz.endAyah) return false;
          return true;
        });
        return filtered;
      }
    },
    // Wait for the QuranEnc catalogue when an edition is selected so its audio
    // capability is known before the text is overlaid.
    enabled:
      (mode === "surah" ? selectedSurah > 0 : selectedJuz > 0) &&
      (!quranEncKey || !!quranEncTranslations),
  });

  useEffect(() => {
    if (mode !== "juz") return;
    const juz = allJuz[selectedJuz - 1];
    if (!juz) return;
    // Snap the anchor surah into the Juz only when it currently sits outside it.
    // This keeps the header/tafseer anchor valid on first load without resetting
    // it while stepping between the Juz's surahs or when changing reciter.
    if (selectedSurah < juz.startSurah || selectedSurah > juz.endSurah) {
      setSelectedSurah(juz.startSurah);
    }
  }, [mode, selectedJuz, selectedSurah]);

  const { data: tafseer, isLoading: isTafseerLoading, error: tafseerError } = useQuery<Tafseer>({
    queryKey: ["tafseer", selectedSurah, selectedVerseForTafseer, tafsirEdition],
    queryFn: async () => {
      const surahNum = selectedSurah;
      const ayahNum = selectedVerseForTafseer as number;
      const TAFSIR_CDN = "https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir";
      const TAFSIR_NAMES: Record<string, string> = {
        "en-tafisr-ibn-kathir": "Tafsir Ibn Kathir",
        "en-tafsir-maarif-ul-quran": "Maariful Quran",
        "en-tafsir-al-mukhtasar": "Easy Explanation (Al-Mukhtasar)",
        "en-al-jalalayn": "Tafsir Al-Jalalayn",
        "en-tafsir-ibn-abbas": "Tafsir Ibn Abbas",
      };
      const editionsToTry = [
        tafsirEdition,
        "en-tafisr-ibn-kathir",
        "en-tafsir-maarif-ul-quran",
        "en-tafsir-al-mukhtasar",
        "en-al-jalalayn",
        "en-tafsir-ibn-abbas",
      ];
      for (const edition of editionsToTry.filter((v, i, a) => a.indexOf(v) === i)) {
        try {
          const res = await fetch(`${TAFSIR_CDN}/${edition}/${surahNum}.json`);
          const data = await res.json();
          if (data?.ayahs && Array.isArray(data.ayahs)) {
            const ayahTafsir = data.ayahs.find((t: any) => t.ayah === ayahNum);
            if (ayahTafsir?.text) {
              return {
                ayahNumber: ayahNum,
                text: ayahTafsir.text,
                tafseerName: TAFSIR_NAMES[edition] || edition,
                language: "English",
              } as Tafseer;
            }
          }
        } catch (_err) {
          continue;
        }
      }
      throw new Error("Tafseer not available for this verse");
    },
    enabled: selectedVerseForTafseer !== null && isTafseerOpen,
  });

  // Easy explanation — the selected surah's own overview (name, revelation,
  // theme), shown above the ayat so the reader has context before diving in.
  const { data: surahOverview, isLoading: isSurahOverviewLoading } = useQuery<SurahOverview>({
    queryKey: ["surah-info", selectedSurah],
    enabled: mode === "surah",
    staleTime: 1000 * 60 * 60 * 24,
    retry: 1,
    queryFn: async () => {
      const res = await fetch(`/api/surah-info/${selectedSurah}`);
      if (!res.ok) throw new Error("Surah overview not available");
      return res.json();
    },
  });

  // Easy explanation — the selected Juz's overview: the surahs it spans, each
  // with the one-line description used on the surah cards.
  const { data: juzOverview, isLoading: isJuzOverviewLoading } = useQuery<JuzOverview>({
    queryKey: ["juz-info", selectedJuz],
    enabled: mode === "juz",
    staleTime: 1000 * 60 * 60 * 24,
    retry: 1,
    queryFn: async () => {
      const res = await fetch(`/api/juz-info/${selectedJuz}`);
      if (!res.ok) throw new Error("Juz overview not available");
      return res.json();
    },
  });

  const handleTafsirEditionChange = (edition: string) => {
    setTafsirEdition(edition);
    localStorage.setItem("tafsirEdition", edition);
  };

  const currentSurah = surahs?.find((s) => s.number === selectedSurah);
  const currentVerseData = verses?.[currentVerse - 1];
  const surahAudioUrl = buildSurahAudioUrl(activeReciter, selectedSurah);
  // The dataset's offsets are only valid for its own audio file (often a
  // different recording than the mp3quran track), so tracked reciters stream
  // that file — otherwise the seek lands on the wrong ayah.
  const datasetSurahAudioUrl = isSurahReciter ? reciterTimings.audioUrlFor(selectedSurah) : null;
  // Until the timing data settles we don't yet know whether to stream the
  // dataset's file or the catalogue's. Loading the catalogue track first and
  // swapping it for the dataset file a moment later aborts the first play() and
  // loses the tap — so hold the source back until the choice is known. The
  // reciter catalogue must load first (it resolves the name the timing dataset
  // is looked up by), then the timing file itself.
  const timingsPending = isSurahReciter && (isCatalogLoading || reciterTimings.isLoading);
  const audioUrl = isSurahReciter
    ? timingsPending
      ? null
      : datasetSurahAudioUrl ?? surahAudioUrl
    : currentVerseData?.ayah?.audio || null;
  const totalVerses = verses?.length || 0;
  const progressPercent = totalVerses > 0 ? Math.min(100, Math.round((currentVerse / totalVerses) * 100)) : 0;
  const quranCompletion = Math.min(100, Math.round((totalAyahs / TOTAL_QURAN_AYAHS) * 100));

  // Everything the "save for offline" button should store for what is on screen.
  const offlineAudioUrls = useMemo(
    () => (isSurahReciter ? [audioUrl] : (verses ?? []).map((verse) => verse.ayah.audio ?? null)),
    [isSurahReciter, audioUrl, verses]
  );
  const offlineLabel =
    mode === "juz" ? `Juz ${selectedJuz}` : `Surah ${currentSurah?.englishName ?? selectedSurah}`;

  const scrollToVerse = (number: number) => {
    setTimeout(() => {
      document
        .querySelector(`[data-verse-number="${number}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
  };

  // In Juz mode an ayah number repeats across the Juz's surahs, so scroll by
  // render position (the verses list order matches the DOM order).
  const scrollToPosition = (position: number) => {
    setTimeout(() => {
      document
        .querySelectorAll("[data-verse-number]")
        [position - 1]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
  };

  // Scroll to the first verse of a surah within the current Juz.
  const scrollToSurahStart = (surahNumber: number) => {
    const idx = verses?.findIndex((v) => v.ayah.surah?.number === surahNumber) ?? -1;
    if (idx >= 0) scrollToPosition(idx + 1);
  };

  const syncUrl = (params: { surah?: number | null; ayah?: number | null; juz?: number | null; reciter?: string | null }) => {
    try {
      const sp = new URLSearchParams(window.location.search);
      Object.entries(params).forEach(([k, v]) => {
        if (v === undefined) return;
        if (v === null) sp.delete(k);
        else sp.set(k, String(v));
      });
      const qs = sp.toString();
      window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
    } catch {}
  };

  const handleSurahChange = (surahNumber: number) => {
    setSelectedSurah(surahNumber);
    setCurrentVerse(1);
    setSelectedVerseForTafseer(null);
    setSeekTarget(null);
    setIsAudioPlaying(false);
    setShouldAutoPlay(false);
    setIsPlayerVisible(false);
    // Once a surah is chosen, tuck the controls away so the ayat are visible.
    setControlsCollapsed(true);
    syncUrl({ surah: surahNumber, ayah: 1, juz: null });
  };

  const handleJuzChange = (juzNumber: number) => {
    const juz = allJuz.find((j) => j.number === juzNumber);
    if (juz) {
      setSelectedJuz(juzNumber);
      setSelectedSurah(juz.startSurah);
      setCurrentVerse(1);
      setSelectedVerseForTafseer(null);
      setSeekTarget(null);
      setIsAudioPlaying(true);
      setShouldAutoPlay(true);
      setIsPlayerVisible(true);
      // Once a Juz is chosen, tuck the controls away so the ayat are visible.
      setControlsCollapsed(true);
      syncUrl({ juz: juzNumber, surah: juz.startSurah, ayah: 1 });
    }
  };

  const handleReciterChange = (value: string) => {
    setSelectedReciter(value);
    // Remember the choice as the app-wide default so opening any surah — e.g.
    // from Home's "Popular Surahs", which carries no reciter — plays this qari
    // instead of silently reverting to the stock default.
    updateSettings({ defaultReciter: value });
    syncUrl({ reciter: value });
    setSeekTarget(null);
    // Resume at once with the newly chosen reciter instead of stopping and
    // making the user press play again.
    setIsAudioPlaying(true);
    setShouldAutoPlay(true);
    setIsPlayerVisible(true);
    setPlayToken((t) => t + 1);
    // Whole-surah reciters serve a single track per surah, so line up a seek to
    // the ayah we're on once the new reciter's timings resolve.
    pendingReciterSeekRef.current = true;
    // Keep the player as the slim bar; the user can expand it from the chevron.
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
    // Same guard as `requestAyahSeek`: hold the request until the catalogue and
    // timings have settled, otherwise we'd clear the flag before the offset is
    // known and the tapped ayah would be skipped.
    if (timingsPending) return;
    pendingReciterSeekRef.current = false;
    const verse = verses?.[currentVerse - 1];
    const surahNo = verse?.ayah.surah?.number ?? selectedSurah;
    const ayahNo = verse?.ayah.numberInSurah ?? currentVerse;
    const ms = exactAyahOffsetMs(surahNo, ayahNo);
    if (ms != null) {
      seekKeyRef.current += 1;
      syncGuardRef.current = { ms, until: Date.now() + 4000 };
      setSeekTarget({ ms, key: seekKeyRef.current });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSurahReciter, reciterTimings, timingsPending, currentVerse, selectedSurah, verses]);

  const toggleBookmark = (surah: number, ayah: number) => {
    const isBookmarked = bookmarkedVerses.some((v) => v.surah === surah && v.ayah === ayah);
    const next = isBookmarked
      ? bookmarkedVerses.filter((v) => !(v.surah === surah && v.ayah === ayah))
      : [...bookmarkedVerses, { surah, ayah }];
    setBookmarkedVerses(next);
    try {
      localStorage.setItem("bookmarkedVerses", JSON.stringify(next));
    } catch {}
  };

  useEffect(() => {
    const saved = localStorage.getItem("bookmarkedVerses");
    if (saved) {
      try {
        setBookmarkedVerses(JSON.parse(saved));
      } catch {}
    }
  }, []);

  // Track reading activity and remember the last read position.
  // In Juz mode `currentVerse` is the Juz-relative index, so resolve the real
  // surah:ayah of the current verse before recording it.
  useEffect(() => {
    const verse = verses?.[currentVerse - 1];
    const surahNo = mode === "juz" ? verse?.ayah.surah?.number ?? selectedSurah : selectedSurah;
    const ayahNo = mode === "juz" ? verse?.ayah.numberInSurah ?? currentVerse : currentVerse;
    const key = `${surahNo}:${ayahNo}`;
    if (loggedRef.current === key) return;
    loggedRef.current = key;
    logAyahs(1);
    setLastRead(surahNo, ayahNo);
  }, [selectedSurah, currentVerse, mode, verses, logAyahs, setLastRead]);

  // Keep the URL in sync with the current position
  useEffect(() => {
    if (mode === "surah") syncUrl({ surah: selectedSurah, ayah: currentVerse, juz: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSurah, currentVerse, mode]);

  // Auto-scroll to the verse currently playing
  useEffect(() => {
    if (mode !== "surah") return;
    if (!settings.autoScrollToPlaying || !isAudioPlaying) return;
    document.querySelector(`[data-verse-number="${currentVerse}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [currentVerse, mode, isAudioPlaying, settings.autoScrollToPlaying]);

  // Auto-minimize the player whenever audio is playing so the expanded panel
  // never covers the ayat being listened to.
  useEffect(() => {
    if (isAudioPlaying) setPlayerMinimized(true);
  }, [isAudioPlaying]);

  // Collapse the control panel while listening so it doesn't take up screen space.
  useEffect(() => {
    setControlsCollapsed(isAudioPlaying);
  }, [isAudioPlaying]);

  // Surface the "back to top" button once the reader is scrolled well down.
  // Re-runs when the surah list finishes loading, since the reader renders a
  // loading screen (without the root ref) until then.
  useEffect(() => {
    if (isSurahsLoading) return;
    const scrollEl = findScrollContainer(pageRootRef.current);
    if (!scrollEl) return;
    const onScroll = () => setShowScrollTop(scrollEl.scrollTop > 480);
    onScroll();
    scrollEl.addEventListener("scroll", onScroll, { passive: true });
    return () => scrollEl.removeEventListener("scroll", onScroll);
  }, [isSurahsLoading]);

  const scrollToTop = () => {
    const scrollEl = findScrollContainer(pageRootRef.current);
    if (scrollEl) scrollEl.scrollTo({ top: 0, behavior: "smooth" });
    else window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Remember the reciter as recently played when playback starts
  useEffect(() => {
    if (isAudioPlaying && selectedSurah) addRecentlyPlayed(selectedSurah, selectedReciter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAudioPlaying, selectedSurah, selectedReciter]);

  const openNoteEditor = (ayah: number) => {
    const existing = noteFor(selectedSurah, ayah);
    setNoteTarget(ayah);
    setNoteText(existing?.text || "");
    setNoteTags(existing?.tags.join(", ") || "");
  };

  const saveNote = () => {
    if (noteTarget === null) return;
    const existing = noteFor(selectedSurah, noteTarget);
    const tags = noteTags.split(",").map((t) => t.trim()).filter(Boolean);
    if (existing) {
      if (noteText.trim()) updateNote(existing.id, { text: noteText, tags });
      else deleteNote(existing.id);
    } else if (noteText.trim()) {
      addNote(selectedSurah, noteTarget, noteText, tags);
    }
    setNoteTarget(null);
  };

  const handlePreviousVerse = () => {
    if (mode === "juz") {
      if (currentVerse > 1) setCurrentVerse(currentVerse - 1);
      else setIsAudioPlaying(false);
      return;
    }
    if (currentVerse > 1) {
      setCurrentVerse(currentVerse - 1);
    } else if (selectedSurah > 1) {
      const previousSurah = surahs?.find((s) => s.number === selectedSurah - 1);
      if (previousSurah) {
        setSelectedSurah(selectedSurah - 1);
        setCurrentVerse(previousSurah.numberOfAyahs);
      }
    }
  };

  const handleNextVerse = () => {
    if (mode === "juz") {
      if (verses && currentVerse < verses.length) {
        setCurrentVerse(currentVerse + 1);
        setShouldAutoPlay(true);
      } else {
        setIsAudioPlaying(false);
      }
      return;
    }
    if (verses && currentVerse < verses.length) {
      setCurrentVerse(currentVerse + 1);
      setShouldAutoPlay(true);
    } else if (selectedSurah < 114) {
      setSelectedSurah(selectedSurah + 1);
      setCurrentVerse(1);
      setShouldAutoPlay(true);
    } else {
      setIsAudioPlaying(false);
    }
  };

  const handleRepeatSurah = () => {
    setCurrentVerse(1);
    setShouldAutoPlay(true);
    setIsAudioPlaying(true);
    scrollToVerse(1);
  };

  // Resolve the real surah:ayah for a verse position. In Juz mode the position
  // is a Juz-relative index, so also keep the anchor surah in step for tafseer.
  const resolveVerseContext = (position: number): number => {
    const verse = verses?.[position - 1];
    const surahNo = verse?.ayah.surah?.number;
    if (surahNo && surahNo !== selectedSurah) setSelectedSurah(surahNo);
    return verse?.ayah.numberInSurah ?? position;
  };

  // For whole-surah reciters, translate a tapped verse into an offset inside its
  // surah track so playback starts exactly at that ayah (falls back to the start
  // of the surah when the reciter has no published timings).
  const requestAyahSeek = (position: number) => {
    if (!isSurahReciter) return;
    // Timings are still resolving, so we can't know the offset yet (nor which
    // file we'll stream). Remember the tap and let the effect below seek to the
    // current ayah the moment the data is ready. (Check `timingsPending`, not
    // just `reciterTimings.isLoading`: the timings query stays idle until the
    // reciter catalogue resolves the name it is looked up by, so the raw
    // loading flag can read false while the offset is still unknown.)
    if (timingsPending) {
      pendingReciterSeekRef.current = true;
      return;
    }
    const verse = verses?.[position - 1];
    const surahNo = verse?.ayah.surah?.number ?? selectedSurah;
    const ayahNo = verse?.ayah.numberInSurah ?? position;
    const ms = exactAyahOffsetMs(surahNo, ayahNo);
    // No usable per-ayah offset, so the tap can only start the surah from the
    // beginning — say so once instead of silently playing on.
    if (ms == null && untimedWarnedRef.current !== selectedReciter) {
      untimedWarnedRef.current = selectedReciter;
      toast({
        title: "Playing from the start of the surah",
        description: `${activeReciter?.name ?? "This reciter"} has no exact per-ayah timings for this surah. Pick a reciter tagged "Ayah" to jump to an exact ayah.`,
      });
    }
    seekKeyRef.current += 1;
    syncGuardRef.current = { ms: ms ?? 0, until: Date.now() + 4000 };
    setSeekTarget({ ms: ms ?? 0, key: seekKeyRef.current });
  };

  // Follow the recitation live: translate the elapsed time of a whole-surah
  // track into the ayah being recited, so the reader highlights and scrolls to
  // it — the same feel as the "Listen & Follow" page.
  const handleRecitationTime = (seconds: number) => {
    if (!isSurahReciter || mode !== "surah") return;
    const ms = seconds * 1000;
    const guard = syncGuardRef.current;
    if (guard) {
      // Hold the highlight still until the pending seek lands (or the guard
      // times out), so a tapped ayah isn't briefly overridden by the old spot.
      if (ms >= guard.ms - 400 || Date.now() > guard.until) syncGuardRef.current = null;
      else return;
    }
    let active = 0;
    for (let n = 1; n <= totalVerses; n++) {
      const start = reciterTimings.startMsFor(selectedSurah, n);
      if (start == null || start > ms) break;
      active = n;
    }
    if (active >= 1 && active !== currentVerse) {
      setCurrentVerse(active);
      setSelectedVerseForTafseer(active);
    }
  };

  const handleVerseClick = (position: number) => {
    const ayahNo = resolveVerseContext(position);
    setSelectedVerseForTafseer(ayahNo);
    requestAyahSeek(position);
    if (position !== currentVerse) setIsAudioPlaying(false);
    setCurrentVerse(position);
    setShouldAutoPlay(true);
    setIsPlayerVisible(true);
    setPlayerMinimized(true);
    setIsAudioPlaying(true);
    setPlayToken((t) => t + 1);
    scrollToPosition(position);
  };

  const handlePlayVerseClick = (position: number) => {
    resolveVerseContext(position);
    requestAyahSeek(position);
    if (position !== currentVerse) setIsAudioPlaying(false);
    setCurrentVerse(position);
    setShouldAutoPlay(true);
    setIsPlayerVisible(true);
    setPlayToken((t) => t + 1);
    // Show the slim player bar so more ayat stay visible while listening.
    setPlayerMinimized(true);
    scrollToPosition(position);
  };

  const handleJumpToAyah = (ayah: number) => {
    const max = mode === "surah" ? currentSurah?.numberOfAyahs || verses?.length || ayah : verses?.length || ayah;
    const target = Math.min(Math.max(1, ayah), max);
    setCurrentVerse(target);
    if (mode === "surah") setSelectedVerseForTafseer(target);
    setJumpAyah("");
    setTimeout(() => {
      const num = mode === "surah" ? target : verses?.[target - 1]?.ayah.numberInSurah;
      if (num) scrollToVerse(num);
    }, 100);
  };

  // Whole-surah reciters have a single track per surah, so next/previous move between surahs.
  // Inside a Juz they walk the Juz's surahs only, stopping at its exact end.
  const goToNextSurah = () => {
    if (mode === "juz" && juzSurahList.length > 0) {
      const idx = juzSurahList.indexOf(selectedSurah);
      if (idx >= 0 && idx < juzSurahList.length - 1) {
        const next = juzSurahList[idx + 1];
        setSelectedSurah(next);
        setCurrentVerse(1);
        setShouldAutoPlay(true);
        setIsAudioPlaying(true);
        scrollToSurahStart(next);
      } else {
        setIsAudioPlaying(false);
      }
      return;
    }
    if (selectedSurah >= 114) {
      setIsAudioPlaying(false);
      return;
    }
    setSelectedSurah(selectedSurah + 1);
    setCurrentVerse(1);
    setShouldAutoPlay(true);
    setIsAudioPlaying(true);
    scrollToVerse(1);
  };

  const goToPreviousSurah = () => {
    if (mode === "juz" && juzSurahList.length > 0) {
      const idx = juzSurahList.indexOf(selectedSurah);
      if (idx > 0) {
        const prev = juzSurahList[idx - 1];
        setSelectedSurah(prev);
        setCurrentVerse(1);
        setShouldAutoPlay(true);
        setIsAudioPlaying(true);
        scrollToSurahStart(prev);
      }
      return;
    }
    if (selectedSurah <= 1) return;
    setSelectedSurah(selectedSurah - 1);
    setCurrentVerse(1);
    setShouldAutoPlay(true);
    setIsAudioPlaying(true);
    scrollToVerse(1);
  };

  useEffect(() => {
    if (shouldAutoPlay) {
      const timer = setTimeout(() => setShouldAutoPlay(false), 100);
      return () => clearTimeout(timer);
    }
  }, [shouldAutoPlay]);

  // Handle pending navigation after verses load
  useEffect(() => {
    if (pendingNavigation && !isVersesLoading && verses && verses.length > 0) {
      const { surah, ayah } = pendingNavigation;
      if (selectedSurah === surah) {
        setCurrentVerse(Math.min(ayah, verses.length));
        setIsAudioPlaying(true);
        setShouldAutoPlay(true);
        scrollToVerse(ayah);
        setPendingNavigation(null);
      }
    }
  }, [pendingNavigation, isVersesLoading, verses, selectedSurah]);

  const startSurahPlayback = () => {
    setCurrentVerse(1);
    setShouldAutoPlay(true);
    setIsPlayerVisible(true);
    // Keep the player slim so the ayat remain the focus.
    setPlayerMinimized(true);
    setIsAudioPlaying(true);
  };

  if (isSurahsLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Loading the Noble Quran…</p>
        </div>
      </div>
    );
  }

  const bismillah = !(selectedSurah === 1 || selectedSurah === 9);

  const readerToolbar = surahs && (
    <div className="sticky top-16 z-30 border-b border-border/70 glass">
      <div className="page-shell">
        {controlsCollapsed ? (
          <div className="flex items-center justify-between gap-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-primary" />
              <span className="truncate text-sm font-medium">
                {currentSurah ? `${currentSurah.number}. ${currentSurah.englishName}` : "Now playing"}
                {totalVerses > 0 && <span className="text-muted-foreground"> · Ayah {currentVerse}/{totalVerses}</span>}
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-9 shrink-0 gap-1 rounded-full"
              onClick={() => setControlsCollapsed(false)}
              data-testid="btn-expand-controls"
            >
              <ChevronDown className="h-4 w-4" /> Show
            </Button>
          </div>
        ) : (
          <div className="space-y-2.5 py-3">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="flex shrink-0 items-center gap-1 rounded-full bg-muted p-0.5">
                <button
                  onClick={() => setMode("surah")}
                  data-testid="btn-mode-surah"
                  aria-pressed={mode === "surah"}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-sm font-semibold transition-colors sm:px-3.5",
                    mode === "surah" ? "bg-brand-gradient text-white shadow-card" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Surah
                </button>
                <button
                  onClick={() => setMode("juz")}
                  data-testid="btn-mode-juz"
                  aria-pressed={mode === "juz"}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-sm font-semibold transition-colors sm:px-3.5",
                    mode === "juz" ? "bg-brand-gradient text-white shadow-card" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Juz
                </button>
              </div>

              <div className="min-w-0 flex-1">
                {mode === "surah" ? (
                  <SurahSelector
                    surahs={surahs}
                    selectedSurah={selectedSurah}
                    onSurahChange={handleSurahChange}
                    isLoading={isVersesLoading}
                  />
                ) : (
                  <Select value={selectedJuz.toString()} onValueChange={(val) => handleJuzChange(parseInt(val))}>
                    <SelectTrigger className="h-11 min-w-0 [&>span]:min-w-0" data-testid="select-juz">
                      <SelectValue placeholder="Choose a Juz" />
                    </SelectTrigger>
                    <SelectContent className="max-h-[360px]">
                      {allJuz.map((juz) => (
                        <SelectItem key={juz.number} value={juz.number.toString()}>
                          <span className="font-semibold">Juz {juz.number}</span>
                          <span className="ml-2 text-muted-foreground">{juz.name}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline" size="icon" className="h-11 w-11 shrink-0 rounded-full" aria-label="Reading settings" data-testid="btn-reader-settings">
                    <Type className="h-4 w-4" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-full max-w-sm overflow-y-auto">
                  <SheetHeader>
                    <SheetTitle className="font-display">Reading settings</SheetTitle>
                  </SheetHeader>
                  <div className="mt-5 space-y-6">
                    <div>
                      <p className="mb-2 text-sm font-semibold">Arabic font size</p>
                      <div className="flex items-center gap-3">
                        <Button variant="outline" size="icon" className="h-10 w-10 rounded-full" onClick={() => updateSettings({ arabicFontScale: Math.max(0.8, +(settings.arabicFontScale - 0.1).toFixed(2)) })} aria-label="Decrease Arabic font size">
                          <Minus className="h-4 w-4" />
                        </Button>
                        <Slider value={[settings.arabicFontScale * 100]} min={80} max={200} step={5} onValueChange={(v) => updateSettings({ arabicFontScale: v[0] / 100 })} className="flex-1" aria-label="Arabic font size" />
                        <Button variant="outline" size="icon" className="h-10 w-10 rounded-full" onClick={() => updateSettings({ arabicFontScale: Math.min(2, +(settings.arabicFontScale + 0.1).toFixed(2)) })} aria-label="Increase Arabic font size">
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                      <p className="mt-2 text-center text-xs text-muted-foreground">{(settings.arabicFontScale * 100).toFixed(0)}%</p>
                    </div>

                    <div>
                      <p className="mb-2 text-sm font-semibold">Arabic line height</p>
                      <Slider value={[settings.lineHeight * 10]} min={18} max={35} step={1} onValueChange={(v) => updateSettings({ lineHeight: v[0] / 10 })} aria-label="Arabic line height" />
                    </div>

                    <div>
                      <p className="mb-2 text-sm font-semibold">Translation font size</p>
                      <Slider value={[settings.translationFontScale * 100]} min={80} max={160} step={5} onValueChange={(v) => updateSettings({ translationFontScale: v[0] / 100 })} aria-label="Translation font size" />
                    </div>

                    <div>
                      <p className="mb-2 text-sm font-semibold">Translations</p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => updateSettings({ showEnglish: !settings.showEnglish })}
                          className={cn("flex-1 rounded-xl border px-3 py-2 text-sm font-medium transition-colors", settings.showEnglish ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground")}
                        >
                          English
                        </button>
                        <button
                          onClick={() => updateSettings({ showUrdu: !settings.showUrdu })}
                          className={cn("flex-1 rounded-xl border px-3 py-2 text-sm font-medium transition-colors", settings.showUrdu ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground")}
                        >
                          Urdu
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 text-sm font-semibold">Tajweed &amp; Mushaf</p>
                      <div className="space-y-2">
                        <button
                          onClick={() => updateSettings({ showTajweed: !settings.showTajweed })}
                          className="flex w-full items-center justify-between rounded-xl border border-border px-3 py-3 text-sm font-medium"
                          data-testid="toggle-tajweed"
                          aria-pressed={settings.showTajweed}
                        >
                          <span className="flex flex-col items-start gap-0.5 text-left">
                            <span>Colour-code tajweed</span>
                            <span className="text-xs font-normal text-muted-foreground">Show each rule in its own colour</span>
                          </span>
                          <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", settings.showTajweed ? "bg-primary" : "bg-muted")}>
                            <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", settings.showTajweed ? "left-[22px]" : "left-0.5")} />
                          </span>
                        </button>
                        <button
                          onClick={() => updateSettings({ mushafMode: !settings.mushafMode })}
                          className="flex w-full items-center justify-between rounded-xl border border-border px-3 py-3 text-sm font-medium"
                          data-testid="toggle-mushaf"
                          aria-pressed={settings.mushafMode}
                        >
                          <span className="flex flex-col items-start gap-0.5 text-left">
                            <span>Madani Mushaf pages</span>
                            <span className="text-xs font-normal text-muted-foreground">Mark printed page breaks (1–604)</span>
                          </span>
                          <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", settings.mushafMode ? "bg-primary" : "bg-muted")}>
                            <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", settings.mushafMode ? "left-[22px]" : "left-0.5")} />
                          </span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 text-sm font-semibold">QuranEnc translation</p>
                      <Select
                        value={settings.quranEncTranslation || "__default__"}
                        onValueChange={(value) =>
                          updateSettings({ quranEncTranslation: value === "__default__" ? "" : value })
                        }
                      >
                        <SelectTrigger aria-label="QuranEnc translation" data-testid="select-quranenc">
                          <SelectValue placeholder="Default translation" />
                        </SelectTrigger>
                        <SelectContent className="max-h-72">
                          <SelectItem value="__default__">Default (Sahih · Jalandhry)</SelectItem>
                          {(quranEncTranslations ?? []).map((t) => (
                            <SelectItem key={t.key} value={t.key}>
                              {t.title}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        Adds QuranEnc's translations (and per-ayah audio where available) to the reading view.
                      </p>
                    </div>

                    <div>
                      <p className="mb-2 text-sm font-semibold">Reading background</p>
                      <div className="grid grid-cols-3 gap-2">
                        {(["default", "sepia", "night"] as const).map((bg) => (
                          <button
                            key={bg}
                            onClick={() => updateSettings({ readerBg: bg })}
                            className={cn("rounded-xl border px-2 py-2 text-xs font-semibold capitalize transition-colors", settings.readerBg === bg ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground")}
                          >
                            {bg}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={() => updateSettings({ autoScrollToPlaying: !settings.autoScrollToPlaying })}
                      className="flex w-full items-center justify-between rounded-xl border border-border px-3 py-3 text-sm font-medium"
                    >
                      <span>Auto-scroll to playing ayah</span>
                      <span className={cn("relative h-6 w-11 rounded-full transition-colors", settings.autoScrollToPlaying ? "bg-primary" : "bg-muted")}>
                        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", settings.autoScrollToPlaying ? "left-[22px]" : "left-0.5")} />
                      </span>
                    </button>

                    <div className="flex gap-2">
                      <Button variant="outline" className="flex-1 gap-2" onClick={toggleTheme}>
                        {theme === "dark" ? <EyeOff className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                        {theme === "dark" ? "Light mode" : "Dark mode"}
                      </Button>
                      <Link href="/settings" className="flex-1">
                        <Button variant="outline" className="w-full gap-2">
                          <Settings2 className="h-4 w-4" /> All settings
                        </Button>
                      </Link>
                    </div>
                  </div>
                </SheetContent>
              </Sheet>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-[150px] flex-1">
                <Select value={selectedReciter} onValueChange={handleReciterChange}>
                  <SelectTrigger className="h-11 min-w-0" data-testid="select-reciter">
                    <div className="flex min-w-0 items-center gap-2 overflow-hidden [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate">
                      <Mic className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <SelectValue placeholder="Select Reciter" />
                    </div>
                  </SelectTrigger>
                  <SelectContent className="max-h-[320px]">
                    {catalog.map((reciter) => (
                      <SelectItem key={reciter.identifier} value={reciter.identifier}>
                        <div className="flex flex-col text-left">
                          <span className="font-medium">{reciter.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {reciter.style}
                            {reciter.source === "surah"
                              ? timedReciterNames.has(normalizeReciterName(reciter.name))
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

              {mode === "surah" && (
                <div className="flex w-[132px] shrink-0 items-center gap-1">
                  <Input
                    type="number"
                    min={1}
                    placeholder="Ayah"
                    value={jumpAyah}
                    onChange={(e) => setJumpAyah(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        const n = parseInt(jumpAyah, 10);
                        if (Number.isFinite(n)) handleJumpToAyah(n);
                      }
                    }}
                    className="h-11"
                    data-testid="input-jump-ayah"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-11 w-11 shrink-0"
                    title="Jump to ayah"
                    onClick={() => {
                      const n = parseInt(jumpAyah, 10);
                      if (Number.isFinite(n)) handleJumpToAyah(n);
                    }}
                  >
                    <CornerDownRight className="h-4 w-4" />
                  </Button>
                </div>
              )}

              <div className="flex shrink-0 items-center gap-2">
              <Button
                variant={isTafseerOpen ? "default" : "outline"}
                size="icon"
                onClick={() => setIsTafseerOpen(!isTafseerOpen)}
                className="h-11 w-11 shrink-0 rounded-full"
                data-testid="btn-toggle-tafseer"
                title="Tafseer"
                aria-label="Toggle tafseer"
              >
                <BookOpen className="h-4 w-4" />
              </Button>

              <Button
                variant={memorizeMode ? "default" : "outline"}
                size="icon"
                onClick={() => setMemorizeMode(!memorizeMode)}
                className="h-11 w-11 shrink-0 rounded-full"
                data-testid="btn-toggle-memorize"
                title="Memorise mode"
                aria-label="Toggle memorise mode"
              >
                {memorizeMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>

              <Button
                variant="outline"
                size="icon"
                onClick={() => setFocusMode(true)}
                className="hidden h-11 w-11 shrink-0 rounded-full sm:inline-flex"
                title="Focus mode"
                aria-label="Enter focus mode"
                data-testid="btn-focus-mode"
              >
                <ChevronsUp className="h-4 w-4" />
              </Button>

              <OfflineSaveButton
                audioUrls={offlineAudioUrls}
                label={offlineLabel}
                className="h-11 w-11 shrink-0 rounded-full"
              />

              <Button
                variant="ghost"
                size="icon"
                onClick={() => setControlsCollapsed(true)}
                className="inline-flex h-11 w-11 shrink-0 rounded-full text-muted-foreground"
                data-testid="btn-minimize-controls"
                title="Minimise controls"
                aria-label="Minimise controls"
              >
                <ChevronUp className="h-4 w-4" />
              </Button>

              <div className="hidden lg:block">
                <VoiceRecognitionButton
                  verses={verses}
                  surahs={surahs}
                  currentSurah={selectedSurah}
                  onOpenTafseer={(surah, ayah) => {
                    setSelectedVerseForTafseer(ayah);
                    setIsTafseerOpen(true);
                  }}
                  onNavigate={handleVoiceNavigate}
                />
              </div>
              </div>
            </div>
          </div>
        )}
      </div>
      {/* Reading progress */}
      <div className="h-0.5 w-full bg-border/60" aria-hidden>
        <div className="h-full bg-gold-gradient transition-all duration-300" style={{ width: `${progressPercent}%` }} />
      </div>
    </div>
  );

  function handleVoiceNavigate(surah: number, ayah: number) {
    setSelectedVerseForTafseer(null);
    setIsAudioPlaying(true);
    setShouldAutoPlay(true);
    setIsPlayerVisible(true);
    if (mode === "juz" && verses && verses.length > 0) {
      const idx = verses.findIndex((v) => v.ayah.surah?.number === surah && v.ayah.numberInSurah === ayah);
      if (idx >= 0) {
        setCurrentVerse(idx + 1);
        setIsAudioPlaying(true);
        setShouldAutoPlay(true);
        scrollToVerse(ayah);
        return;
      }
    }
    setMode("surah");
    if (surah !== selectedSurah) {
      setSelectedSurah(surah);
      setPendingNavigation({ surah, ayah });
    } else {
      setCurrentVerse(ayah);
      setIsAudioPlaying(true);
      setShouldAutoPlay(true);
      scrollToVerse(ayah);
    }
  }

  return (
    <div ref={pageRootRef} className={cn("min-h-full pb-8", readerBgClass(settings.readerBg))}>
      <TopNav title="Read Quran" subtitle="The Noble Quran" theme={theme} onThemeToggle={toggleTheme} pageIcon="quran" />

      {focusMode ? (
        <div className="sticky top-16 z-30 border-b border-border/70 glass">
          <div className="page-shell flex items-center justify-between gap-3 py-2.5">
            <span className="truncate text-sm font-medium">
              {currentSurah ? `${currentSurah.number}. ${currentSurah.englishName}` : "Reading"}
              {totalVerses > 0 && <span className="text-muted-foreground"> · {currentVerse}/{totalVerses}</span>}
            </span>
            <Button variant="outline" size="sm" className="h-9 shrink-0 rounded-full" onClick={() => setFocusMode(false)} data-testid="btn-exit-focus">
              Exit focus
            </Button>
          </div>
        </div>
      ) : (
        readerToolbar
      )}

      <main className="mx-auto w-full max-w-4xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
        {/* Surah header */}
        {currentSurah && (
          <header className="mb-8 overflow-hidden rounded-3xl border border-gold/25 bg-hero-gradient shadow-lift sm:mb-10">
            <div className="islamic-pattern px-5 py-8 text-center sm:px-8 sm:py-12">
              {mode === "juz" && juzInfo && (
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-gold sm:text-sm">
                  Juz {selectedJuz} · {juzInfo.name} · {juzInfo.startSurah}:{juzInfo.startAyah} →{" "}
                  {juzInfo.endSurah}:{juzInfo.endAyah}
                </p>
              )}
              {bismillah && mode === "surah" && (
                <p className="arabic-display mb-4 text-lg text-white/85 sm:text-2xl" lang="ar" dir="rtl">
                  بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ
                </p>
              )}
              <h1
                className="arabic-display text-4xl leading-tight text-white sm:text-6xl"
                data-testid="text-surah-name-arabic"
                lang="ar"
                dir="rtl"
              >
                {currentSurah.name}
              </h1>
              <p className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl" data-testid="text-surah-name-english">
                {currentSurah.englishName}
              </p>
              <p className="mt-1 text-sm text-white/70 sm:text-base">
                {currentSurah.englishNameTranslation} · {currentSurah.numberOfAyahs} verses · {currentSurah.revelationType}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Button
                  onClick={startSurahPlayback}
                  className="gap-2 rounded-full bg-white px-6 text-blue-900 shadow-lg hover:bg-white/90"
                  size="lg"
                >
                  <Play className="h-5 w-5 fill-current" />
                  Play Surah
                </Button>
                <Link href={`/juz`}>
                  <Button variant="outline" size="lg" className="gap-2 rounded-full border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white">
                    <BookOpen className="h-5 w-5" />
                    All Juz
                  </Button>
                </Link>
              </div>
            </div>
          </header>
        )}

        {/* Easy explanation — an overview of the surah or the Juz being read */}
        {!focusMode &&
          ((mode === "surah" && (isSurahOverviewLoading || surahOverview)) ||
            (mode === "juz" && (isJuzOverviewLoading || juzOverview))) && (
            <section
              className="mb-8 rounded-2xl border border-primary/20 bg-primary/[0.04] p-5 shadow-card"
              data-testid="section-easy-explanation"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-card">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-base font-bold sm:text-lg">
                    {mode === "surah"
                      ? `About Surah ${currentSurah?.englishName ?? selectedSurah}`
                      : `About Juz ${selectedJuz}${juzOverview?.arabicName ? ` · ${juzOverview.arabicName}` : ""}`}
                  </h2>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Easy explanation
                  </p>
                </div>
              </div>

              {(mode === "surah" && isSurahOverviewLoading) || (mode === "juz" && isJuzOverviewLoading) ? (
                <div className="mt-4 space-y-2" aria-hidden>
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-11/12" />
                  <Skeleton className="h-4 w-4/5" />
                </div>
              ) : mode === "surah" && surahOverview ? (
                <div className="mt-4 space-y-3">
                  {surahOverview.shortText && (
                    <p className="text-sm leading-relaxed text-muted-foreground">{surahOverview.shortText}</p>
                  )}
                  {overviewExpanded && surahOverview.text && (
                    <div
                      className="prose prose-sm max-w-none text-sm leading-relaxed text-card-foreground [&_h2]:mt-4 [&_h2]:font-display [&_h2]:text-base [&_h2]:font-bold"
                      data-testid="text-surah-overview"
                      dangerouslySetInnerHTML={{ __html: surahOverview.text }}
                    />
                  )}
                  {surahOverview.text && (
                    <button
                      type="button"
                      onClick={() => setOverviewExpanded((v) => !v)}
                      className="inline-flex min-h-11 items-center gap-1 rounded-full px-1 text-sm font-semibold text-primary"
                      aria-expanded={overviewExpanded}
                      data-testid="btn-toggle-overview"
                    >
                      {overviewExpanded ? "Show less" : "Read full overview"}
                      {overviewExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                  )}
                </div>
              ) : mode === "juz" && juzOverview ? (
                <div className="mt-4">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Juz {juzOverview.juz} ({juzOverview.name}) runs from{" "}
                    <span className="font-medium text-foreground">
                      Surah {juzOverview.startSurah}:{juzOverview.startAyah}
                    </span>{" "}
                    to{" "}
                    <span className="font-medium text-foreground">
                      Surah {juzOverview.endSurah}:{juzOverview.endAyah}
                    </span>
                    , covering {juzOverview.surahs.length} surah
                    {juzOverview.surahs.length === 1 ? "" : "s"}.
                  </p>
                  {overviewExpanded && (
                    <ul className="mt-3 space-y-2">
                      {juzOverview.surahs.map((s) => (
                        <li key={s.number} className="rounded-xl border border-border/60 bg-background/60 p-3">
                          <p className="text-sm font-semibold">
                            {s.number}.{" "}
                            {surahs?.find((x) => x.number === s.number)?.englishName ?? `Surah ${s.number}`}
                          </p>
                          {s.shortText && (
                            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{s.shortText}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    onClick={() => setOverviewExpanded((v) => !v)}
                    className="mt-3 inline-flex min-h-11 items-center gap-1 rounded-full px-1 text-sm font-semibold text-primary"
                    aria-expanded={overviewExpanded}
                    data-testid="btn-toggle-overview"
                  >
                    {overviewExpanded ? "Hide surah list" : "See the surahs in this Juz"}
                    {overviewExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                </div>
              ) : null}
            </section>
          )}

        {/* Continue reading */}
        {lastRead && (lastRead.surah !== selectedSurah || lastRead.ayah !== currentVerse) && !focusMode && (
          <div className="mb-8 flex flex-col items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-primary/[0.06] p-4 sm:flex-row">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <History className="hidden h-5 w-5 shrink-0 text-primary sm:block" />
              <p className="text-sm text-muted-foreground">
                Continue from{" "}
                <span className="font-semibold text-foreground">
                  {surahs?.find((s) => s.number === lastRead.surah)?.englishName || `Surah ${lastRead.surah}`} · Ayah {lastRead.ayah}
                </span>
              </p>
            </div>
            <Button
              size="sm"
              className="gap-2 rounded-full"
              onClick={() => {
                setMode("surah");
                if (lastRead.surah !== selectedSurah) {
                  setSelectedSurah(lastRead.surah);
                  setPendingNavigation({ surah: lastRead.surah, ayah: lastRead.ayah });
                } else {
                  setCurrentVerse(lastRead.ayah);
                  scrollToVerse(lastRead.ayah);
                }
              }}
            >
              <CornerDownRight className="h-4 w-4" /> Continue
            </Button>
          </div>
        )}

        {/* Progress summary */}
        {!focusMode && totalVerses > 0 && (
          <div className="mb-6 grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-border/60 bg-card p-3 text-center shadow-card">
              <p className="text-lg font-bold text-primary sm:text-xl">{progressPercent}%</p>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">This {mode === "juz" ? "Juz" : "Surah"}</p>
            </div>
            <div className="rounded-2xl border border-border/60 bg-card p-3 text-center shadow-card">
              <p className="text-lg font-bold text-primary sm:text-xl">{todayCount}</p>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Ayahs today</p>
            </div>
            <div className="rounded-2xl border border-border/60 bg-card p-3 text-center shadow-card">
              <p className="text-lg font-bold text-primary sm:text-xl">{quranCompletion}%</p>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Quran read</p>
            </div>
          </div>
        )}

        {isVersesLoading ? (
          <div className="space-y-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-3xl border border-border/60 bg-card p-6">
                <Skeleton className="mb-4 h-6 w-12" />
                <Skeleton className="mb-4 h-20 w-full" />
                <Skeleton className="mb-3 h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ))}
          </div>
        ) : verses && verses.length > 0 ? (
          <div data-testid="container-verses">
            {verses.map((verse, i) => {
              const position = mode === "juz" ? i + 1 : verse.ayah.numberInSurah;
              const isBookmarked = bookmarkedVerses.some((v) => v.surah === (verse.ayah.surah?.number || selectedSurah) && v.ayah === verse.ayah.numberInSurah);
              // In Mushaf mode, drop a marker wherever the printed page changes.
              const page = verse.ayah.mushafPage;
              const prevPage = i > 0 ? verses[i - 1].ayah.mushafPage : undefined;
              const showPageBreak = settings.mushafMode && Boolean(page) && page !== prevPage;
              return (
                <Fragment key={verse.ayah.number}>
                  {showPageBreak && (
                    <div
                      className="mb-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground sm:mb-6"
                      data-testid={`mushaf-page-${page}`}
                    >
                      <span className="h-px flex-1 bg-border/60" aria-hidden />
                      <span className="rounded-full border border-gold/40 bg-gold/10 px-3 py-1">Page {page}</span>
                      <span className="h-px flex-1 bg-border/60" aria-hidden />
                    </div>
                  )}
                  <VerseDisplay
                    key={verse.ayah.number}
                    verse={verse}
                    memorizeMode={memorizeMode}
                    showSurahName={mode === "juz"}
                    isBookmarked={isBookmarked}
                    isPlaying={isAudioPlaying && position === currentVerse}
                    hasNote={Boolean(noteFor(verse.ayah.surah?.number || selectedSurah, verse.ayah.numberInSurah))}
                    isHighlighted={position === currentVerse}
                    onBookmarkClick={() => toggleBookmark(verse.ayah.surah?.number || selectedSurah, verse.ayah.numberInSurah)}
                    onNoteClick={() => openNoteEditor(verse.ayah.numberInSurah)}
                    onVerseClick={() => handleVerseClick(position)}
                    onPlayClick={() => handlePlayVerseClick(position)}
                  />
                </Fragment>
              );
            })}

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button variant="outline" className="gap-2 rounded-full" onClick={handlePreviousVerse}>
                <ChevronUp className="h-4 w-4" /> Previous ayah
              </Button>
              <Button className="gap-2 rounded-full" onClick={() => { handleNextVerse(); setShouldAutoPlay(false); }}>
                Next ayah <ChevronDown className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <BookOpen className="mb-4 h-16 w-16 text-muted-foreground/50" />
            {versesError ? (
              <>
                <p className="mb-2 text-lg font-medium text-destructive">Failed to load verses</p>
                <p className="max-w-md text-sm text-muted-foreground">
                  {versesError instanceof Error ? versesError.message : "Unable to load Quran verses. Please check your internet connection and try again."}
                </p>
                <Button variant="outline" className="mt-4" onClick={() => window.location.reload()} data-testid="button-retry">
                  Reload Page
                </Button>
              </>
            ) : (
              <>
                <p className="mb-2 text-lg font-medium">No verses found</p>
                <p className="text-sm text-muted-foreground">Please select a surah to start reading</p>
              </>
            )}
          </div>
        )}
      </main>

      {/* Mobile voice navigation */}
      {verses && (
        <div className="fixed bottom-36 right-4 z-40 lg:hidden">
          <VoiceRecognitionButton
            verses={verses}
            surahs={surahs}
            currentSurah={selectedSurah}
            onOpenTafseer={(surah, ayah) => {
              setSelectedVerseForTafseer(ayah);
              setIsTafseerOpen(true);
            }}
            onNavigate={handleVoiceNavigate}
          />
        </div>
      )}

      {/* Back to top: jump back to the surah/reciter controls from deep in a long surah */}
      {showScrollTop && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Scroll back to top"
          title="Back to top"
          data-testid="btn-scroll-top"
          className="absolute bottom-4 left-4 z-40 flex h-11 w-11 items-center justify-center rounded-full border border-border/70 bg-background/95 text-foreground shadow-card backdrop-blur transition-transform hover:scale-105 hover:bg-accent active:scale-95 sm:bottom-6 sm:left-6"
        >
          <ChevronsUp className="h-5 w-5" />
        </button>
      )}

      {(isPlayerVisible || isAudioPlaying || shouldAutoPlay) && (
        <AudioPlayer
          visible={isPlayerVisible}
          minimized={playerMinimized}
          onMinimizeToggle={() => setPlayerMinimized((v) => !v)}
          audioUrl={audioUrl}
          currentVerse={isSurahReciter ? 1 : currentVerse}
          totalVerses={isSurahReciter ? 1 : totalVerses}
          mode={isSurahReciter ? "surah" : "ayah"}
          surahName={currentSurah?.englishName}
          onPrevious={isSurahReciter ? goToPreviousSurah : handlePreviousVerse}
          onNext={isSurahReciter ? goToNextSurah : handleNextVerse}
          onVerseChange={setCurrentVerse}
          selectedReciter={selectedReciter}
          onReciterChange={handleReciterChange}
          isLoading={isVersesLoading || (isSurahReciter && isCatalogLoading)}
          seekTarget={isSurahReciter ? seekTarget : null}
          fallbackAudioUrl={isSurahReciter ? surahAudioUrl : null}
          playToken={playToken}
          onPlayingChange={setIsAudioPlaying}
          shouldAutoPlay={shouldAutoPlay}
          isPlaying={isAudioPlaying}
          hasBottomNav={true}
          onTimeUpdate={handleRecitationTime}
          onClose={() => {
            setIsPlayerVisible(false);
            setIsAudioPlaying(false);
            setPlayerMinimized(true);
          }}
          onEnded={isSurahReciter ? goToNextSurah : handleNextVerse}
        />
      )}

      <TafseerPanel
        tafseer={tafseer || null}
        isOpen={isTafseerOpen}
        onToggle={() => setIsTafseerOpen(!isTafseerOpen)}
        isLoading={isTafseerLoading}
        verseNumber={selectedVerseForTafseer || undefined}
        surahNumber={selectedSurah}
        selectedEdition={tafsirEdition}
        onEditionChange={handleTafsirEditionChange}
        error={tafseerError?.message || null}
      />

      <Dialog open={noteTarget !== null} onOpenChange={(open) => { if (!open) setNoteTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Note on Surah {selectedSurah}:{noteTarget}</DialogTitle>
            <DialogDescription>Your notes are stored locally in this browser.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <textarea
              className="min-h-[120px] w-full rounded-md border border-input bg-background p-3 text-sm"
              placeholder="Write your reflection, tafsir insight, or reminder…"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
            />
            <Input
              placeholder="Tags (comma separated), e.g. patience, tawakkul"
              value={noteTags}
              onChange={(e) => setNoteTags(e.target.value)}
            />
          </div>
          <DialogFooter className="gap-2">
            {noteTarget !== null && noteFor(selectedSurah, noteTarget) && (
              <Button
                variant="ghost"
                className="gap-2 text-destructive"
                onClick={() => {
                  const existing = noteFor(selectedSurah, noteTarget);
                  if (existing) deleteNote(existing.id);
                  setNoteTarget(null);
                }}
              >
                Delete
              </Button>
            )}
            <Button onClick={saveNote} className="gap-2">
              <Bookmark className="h-4 w-4" /> Save note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
