import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

// Ayah start-time lookup for whole-surah reciters.
//
// The mp3quran catalogue serves one MP3 per *surah*, so to play a single tapped
// ayah exactly we need its offset inside that track. Offsets come from the open
// "quran-ayah-timestamps" dataset (CC BY 4.0): we match our reciter to the
// dataset by normalised name, then read each surah's `ayah_start_ms`. Reciters
// the dataset does not cover simply fall back to playing the surah from the start.
//
// IMPORTANT: `ayah_start_ms` is only valid for the dataset's *own* audio file
// (`audio_url`), which is often a different recording/host than the track the
// mp3quran catalogue serves for the same reciter (their durations differ by
// minutes). Seeking the mp3quran file with these offsets lands on the wrong
// ayah — so tracked reciters must stream the dataset's file (see `audioUrlFor`).

const DATASET_CDN = "https://cdn.jsdelivr.net/gh/wsyedr/quran-ayah-timestamps@main/";
const INDEX_URL = `${DATASET_CDN}data/reciters.json`;
const ONE_DAY = 1000 * 60 * 60 * 24;

export const AYAH_TIMINGS_INDEX_KEY = ["ayah-timings", "index"] as const;

/** Raw shape of one entry in the dataset's `data/reciters.json`. */
interface DatasetIndexEntry {
  id: string;
  name: string;
  /** Surahs the dataset has *complete* ayah timings for; 114 = whole Quran. */
  complete_timed_surah_count?: number;
  /** Host serving the dataset's own audio — offsets are valid only against it. */
  audio_host?: string;
}

/** A reciter the dataset can follow ayah-by-ayah, resolved from the index. */
export interface ReciterIndexEntry {
  id: string;
  /** Surahs with complete ayah timings (114 = full Quran). */
  completeTimedSurahCount: number;
  /** Host for the dataset's own audio, used to reject dead hosts. */
  audioHost: string;
}

/**
 * The timings index, keyed both by normalised name (to match the mp3quran
 * catalogue) and by dataset id (to resolve the curated alias table).
 */
export interface ReciterTimingsIndex {
  byName: Map<string, ReciterIndexEntry>;
  byId: Map<string, ReciterIndexEntry>;
}

interface DatasetSurah {
  surah: number;
  first_ayah: number;
  ayah_start_ms: number[];
  /** The dataset's own audio file these offsets were measured against. */
  audio_url?: string;
}

interface DatasetReciterFile {
  surahs?: DatasetSurah[];
}

/** Lowercase + drop everything but a–z0–9 so names match across both sources. */
export function normalizeReciterName(name: string | undefined | null): string {
  return (name ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * A handful of well-known reciters are spelt differently across the two
 * catalogues (e.g. mp3quran "Mishary Alafasi" vs the dataset's
 * "Mishari Rashid Al-Afasy"), so a normalised-name lookup can't connect them.
 * Map those names to the dataset id explicitly; without this they could only
 * play from the start of a surah. Keys are `normalizeReciterName` outputs.
 */
const RECITER_ID_ALIASES: Record<string, string> = {
  misharyalafasi: "mishari-rashid-al-afasy",
  abdulrahmanalsudaes: "abdur-rahman-as-sudais",
  abdullahaljohany: "abdullah-al-juhani",
  abdullahalmattrod: "abdullah-matroud",
  mahmoudkhalilalhussary: "mahmoud-al-husary-murattal",
  mohammedsiddiqalminshawi: "muhammad-siddiq-al-minshawi",
  maheralmeaqli: "maher-al-muaqily",
  khalidaljileel: "khalid-al-jalil",
  mohammedjibreel: "muhammad-jibreel",
  bandarbalilah: "bandar-baleela",
  baderalturki: "badr-al-turki",
  shaikabubakralshatri: "abu-bakr-al-shatri",
  alialhuthaifi: "ali-al-hudhayfi",
  alijaber: "ali-jabir",
};

/**
 * The Quran has 114 surahs. A reciter only counts as ayah-syncable when the
 * dataset has *complete* timings for all of them — a partial set means popular
 * surahs are missing, so a tapped ayah there would play from the start of the
 * surah instead of its own verse. The index reports this per reciter, so we
 * filter on it rather than guessing.
 */
const FULL_QURAN_SURAH_COUNT = 114;

/**
 * Hosts that no longer serve the files the offsets were measured against (404),
 * so playback falls back to a different recording and any seek/highlight lands
 * on the wrong ayah. Reciters on these hosts are not offered as ayah-synced.
 */
const DEAD_AUDIO_HOSTS = new Set(["audio-cdn.tarteel.ai"]);

/** True when the dataset can follow this reciter across the whole Quran. */
function isIndexEntryUsable(entry: ReciterIndexEntry | undefined | null): boolean {
  if (!entry) return false;
  if (entry.completeTimedSurahCount < FULL_QURAN_SURAH_COUNT) return false;
  if (entry.audioHost && DEAD_AUDIO_HOSTS.has(entry.audioHost)) return false;
  return true;
}

/** Resolves a reciter name to a usable dataset entry, via the index or aliases. */
function resolveIndexEntry(
  reciterName: string | undefined | null,
  index: ReciterTimingsIndex | undefined
): ReciterIndexEntry | null {
  if (!index) return null;
  const key = normalizeReciterName(reciterName);
  if (!key) return null;
  const direct = index.byName.get(key);
  if (direct) return isIndexEntryUsable(direct) ? direct : null;
  const aliasId = RECITER_ID_ALIASES[key];
  if (!aliasId) return null;
  const viaAlias = index.byId.get(aliasId);
  return viaAlias && isIndexEntryUsable(viaAlias) ? viaAlias : null;
}

/**
 * True when the timings dataset covers this reciter *across the whole Quran*,
 * so every ayah can be followed in the reciter's own voice. Used to keep the
 * catalogue to reciters we can fully sync (partial coverage is dropped, else
 * popular surahs would have no timings and play from the start).
 */
export function isReciterTimed(
  reciterName: string | undefined | null,
  index: ReciterTimingsIndex | undefined
): boolean {
  return resolveIndexEntry(reciterName, index) !== null;
}

/** A pending "jump to this offset" request for the player. */
export interface AyahSeekTarget {
  /** Start offset of the ayah inside its surah track, in milliseconds. */
  ms: number;
  /** Monotonic id so the player re-seeks even when the offset is unchanged. */
  key: number;
}

export interface ReciterTimings {
  /** Start offset (ms) of an ayah inside its surah track, or null if unknown. */
  startMsFor: (surahNumber: number, ayahInSurah: number) => number | null;
  /**
   * The dataset's own audio file for a surah. Its offsets are only valid against
   * this file, which may differ from the mp3quran catalogue's track, so tracked
   * reciters must stream it to seek exactly. Null when the dataset lacks the
   * surah (fall back to the catalogue track and play from the start).
   */
  audioUrlFor: (surahNumber: number) => string | null;
  isLoading: boolean;
  /** True once the dataset has timings for this reciter. */
  isTracked: boolean;
}

const UNTRACKED: ReciterTimings = {
  startMsFor: () => null,
  audioUrlFor: () => null,
  isLoading: false,
  isTracked: false,
};

/** Loads the dataset index once and maps it by normalised name and by id. */
export async function fetchReciterIndex(): Promise<ReciterTimingsIndex> {
  const res = await fetch(INDEX_URL);
  if (!res.ok) throw new Error("Failed to load ayah timing index");
  const json = await res.json();
  const list: DatasetIndexEntry[] = Array.isArray(json?.reciters)
    ? json.reciters
    : Array.isArray(json)
      ? json
      : [];
  const byName = new Map<string, ReciterIndexEntry>();
  const byId = new Map<string, ReciterIndexEntry>();
  for (const entry of list) {
    if (!entry?.id) continue;
    const resolved: ReciterIndexEntry = {
      id: entry.id,
      completeTimedSurahCount:
        typeof entry.complete_timed_surah_count === "number"
          ? entry.complete_timed_surah_count
          : 0,
      audioHost: entry.audio_host ?? "",
    };
    if (!byId.has(entry.id)) byId.set(entry.id, resolved);
    const key = normalizeReciterName(entry?.name);
    if (key && !byName.has(key)) byName.set(key, resolved);
  }
  return { byName, byId };
}

/**
 * Normalised names of every reciter the timings dataset *fully* covers, so
 * reciter pickers can flag which whole-surah reciters jump to an exact ayah.
 * Shares the index query with `useReciterTimings` (same key, so only one
 * network call).
 */
export function useTimedReciterNames(): Set<string> {
  const { data } = useQuery<ReciterTimingsIndex>({
    queryKey: AYAH_TIMINGS_INDEX_KEY,
    staleTime: ONE_DAY,
    gcTime: ONE_DAY,
    retry: 1,
    queryFn: fetchReciterIndex,
  });
  return useMemo(() => {
    const set = new Set<string>();
    data?.byName.forEach((entry, name) => {
      if (isIndexEntryUsable(entry)) set.add(name);
    });
    for (const [key, id] of Object.entries(RECITER_ID_ALIASES)) {
      const entry = data?.byId.get(id);
      if (entry && isIndexEntryUsable(entry)) set.add(key);
    }
    return set;
  }, [data]);
}

/**
 * Resolves ayah start offsets for a reciter by matching its name against the
 * timestamps dataset. Disable for per-ayah reciters (their files are already a
 * single ayah, so no seeking is required).
 */
export function useReciterTimings(
  reciterName: string | undefined | null,
  enabled: boolean
): ReciterTimings {
  const indexQuery = useQuery<ReciterTimingsIndex>({
    queryKey: AYAH_TIMINGS_INDEX_KEY,
    staleTime: ONE_DAY,
    gcTime: ONE_DAY,
    enabled,
    retry: 1,
    queryFn: fetchReciterIndex,
  });

  const datasetId = useMemo(() => {
    if (!enabled || !indexQuery.data) return null;
    return resolveIndexEntry(reciterName, indexQuery.data)?.id ?? null;
  }, [enabled, indexQuery.data, reciterName]);

  const timingsQuery = useQuery<Map<number, DatasetSurah>>({
    queryKey: ["ayah-timings", "reciter", datasetId],
    staleTime: ONE_DAY,
    gcTime: ONE_DAY,
    enabled: enabled && !!datasetId,
    retry: 1,
    queryFn: async () => {
      const res = await fetch(`${DATASET_CDN}data/reciters/${datasetId}.json`);
      if (!res.ok) throw new Error("Failed to load ayah timings");
      const json: DatasetReciterFile = await res.json();
      const map = new Map<number, DatasetSurah>();
      for (const surah of json?.surahs ?? []) {
        if (surah && typeof surah.surah === "number" && Array.isArray(surah.ayah_start_ms)) {
          map.set(surah.surah, surah);
        }
      }
      return map;
    },
  });

  return useMemo(() => {
    if (!enabled) return UNTRACKED;
    const surahMap = timingsQuery.data;
    return {
      isLoading: indexQuery.isLoading || timingsQuery.isLoading,
      isTracked: !!surahMap,
      startMsFor: (surahNumber: number, ayahInSurah: number) => {
        const surah = surahMap?.get(surahNumber);
        if (!surah) return null;
        const index = ayahInSurah - (surah.first_ayah ?? 1);
        const ms = surah.ayah_start_ms[index];
        return typeof ms === "number" ? ms : null;
      },
      audioUrlFor: (surahNumber: number) => surahMap?.get(surahNumber)?.audio_url ?? null,
    };
  }, [enabled, timingsQuery.data, timingsQuery.isLoading, indexQuery.isLoading]);
}
