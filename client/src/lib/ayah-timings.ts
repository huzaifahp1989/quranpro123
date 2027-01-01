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

interface DatasetIndexEntry {
  id: string;
  name: string;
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
 * Dataset ids whose audio host no longer serves the files the offsets were
 * measured against — the host returns 404, so playback falls back to a
 * different recording and any seek/highlight lands on the wrong ayah. Treating
 * these as untimed keeps the catalogue honest: their recitations are not offered
 * as ayah-synced instead of drifting.
 */
const DEAD_AUDIO_IDS = new Set(["maher-al-muaqily", "ahmad-alnufais"]);

function isDeadAudioId(id: string | undefined | null): boolean {
  return !!id && DEAD_AUDIO_IDS.has(id);
}

/** Resolves a reciter name to a dataset id, via the index or the alias table. */
function resolveDatasetId(
  reciterName: string | undefined | null,
  index: Map<string, string>
): string | null {
  const key = normalizeReciterName(reciterName);
  if (!key) return null;
  const id = index.get(key) ?? RECITER_ID_ALIASES[key] ?? null;
  return isDeadAudioId(id) ? null : id;
}

/**
 * True when the timings dataset covers this reciter, so its recitation can be
 * followed ayah-by-ayah. Used to keep the catalogue to reciters we can sync.
 */
export function isReciterTimed(
  reciterName: string | undefined | null,
  index: Map<string, string> | undefined
): boolean {
  if (!index) return false;
  return resolveDatasetId(reciterName, index) !== null;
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

/** Loads the dataset index once and maps normalised reciter name -> dataset id. */
export async function fetchReciterIndex(): Promise<Map<string, string>> {
  const res = await fetch(INDEX_URL);
  if (!res.ok) throw new Error("Failed to load ayah timing index");
  const json = await res.json();
  const list: DatasetIndexEntry[] = Array.isArray(json?.reciters)
    ? json.reciters
    : Array.isArray(json)
      ? json
      : [];
  const map = new Map<string, string>();
  for (const entry of list) {
    const key = normalizeReciterName(entry?.name);
    if (key && entry?.id && !map.has(key)) map.set(key, entry.id);
  }
  return map;
}

/**
 * Normalised names of every reciter the timings dataset covers, so reciter
 * pickers can flag which whole-surah reciters jump to an exact ayah. Shares the
 * index query with `useReciterTimings` (same key, so only one network call).
 */
export function useTimedReciterNames(): Set<string> {
  const { data } = useQuery<Map<string, string>>({
    queryKey: AYAH_TIMINGS_INDEX_KEY,
    staleTime: ONE_DAY,
    gcTime: ONE_DAY,
    retry: 1,
    queryFn: fetchReciterIndex,
  });
  return useMemo(() => {
    const set = new Set<string>();
    data?.forEach((id, name) => {
      if (!isDeadAudioId(id)) set.add(name);
    });
    for (const [key, id] of Object.entries(RECITER_ID_ALIASES)) {
      if (!isDeadAudioId(id)) set.add(key);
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
  const indexQuery = useQuery<Map<string, string>>({
    queryKey: AYAH_TIMINGS_INDEX_KEY,
    staleTime: ONE_DAY,
    gcTime: ONE_DAY,
    enabled,
    retry: 1,
    queryFn: fetchReciterIndex,
  });

  const datasetId = useMemo(() => {
    if (!enabled || !indexQuery.data) return null;
    return resolveDatasetId(reciterName, indexQuery.data);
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
