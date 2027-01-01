import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { availableReciters } from "@shared/schema";
import {
  AYAH_TIMINGS_INDEX_KEY,
  fetchReciterIndex,
  isReciterTimed,
  type ReciterTimingsIndex,
} from "./ayah-timings";

// The app draws recitations from two sources:
//  1. islamic.network — one MP3 per ayah, perfect for ayah-by-ayah playback.
//  2. mp3quran.net — one MP3 per *surah*. Only the ones we can follow ayah-by-ayah
//     (full Quran + per-ayah timings) are kept, so every reciter tracks the ayaat.
// This module unifies both into a single catalogue so every screen can offer them.

export type ReciterSource = "ayah" | "surah";

export interface CatalogReciter {
  identifier: string;
  name: string;
  style?: string;
  source: ReciterSource;
  /** Base CDN path for full-surah audio. Only present for `source: "surah"`. */
  server?: string;
}

export const MP3QURAN_PREFIX = "mq-";

/** True for identifiers that come from the mp3quran (whole-surah) catalogue. */
export function isSurahReciterId(identifier: string | undefined | null): boolean {
  return !!identifier && identifier.startsWith(MP3QURAN_PREFIX);
}

// The original per-ayah reciters.
export const AYAH_RECITERS: CatalogReciter[] = availableReciters.map((r) => ({
  identifier: r.identifier,
  name: r.name,
  style: r.style,
  source: "ayah",
}));

interface Mp3quranMoshaf {
  id: number;
  name: string;
  rewaya_id: number;
  server: string;
  surah_total: number;
  surah_list: string;
}

interface Mp3quranReciter {
  id: number;
  name: string;
  letter?: string;
  moshaf: Mp3quranMoshaf[];
}

// A reciter can offer several riwayat; keep the most complete one (ties -> Murattal).
function pickMoshaf(moshaf: Mp3quranMoshaf[]): Mp3quranMoshaf | undefined {
  if (!moshaf?.length) return undefined;
  return [...moshaf].sort((a, b) => {
    if (b.surah_total !== a.surah_total) return b.surah_total - a.surah_total;
    const aMur = /murattal/i.test(a.name) ? 1 : 0;
    const bMur = /murattal/i.test(b.name) ? 1 : 0;
    return bMur - aMur;
  })[0];
}

/** The Quran has 114 surahs; anything less is an incomplete recitation. */
const FULL_QURAN_SURAH_TOTAL = 114;

// "Rewayat Hafs A'n Assem - Murattal" -> "Hafs A'n Assem · Murattal"
function cleanStyle(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const cleaned = name
    .replace(/^Rewayat\s+/i, "")
    .replace(/\s*-\s*/g, " · ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || undefined;
}

export function normalizeMp3quranReciters(reciters: Mp3quranReciter[]): CatalogReciter[] {
  return reciters
    .map((r): CatalogReciter | null => {
      const moshaf = pickMoshaf(r.moshaf);
      if (!moshaf?.server) return null;
      // Drop reciters whose most complete recitation isn't the whole Quran.
      if (moshaf.surah_total < FULL_QURAN_SURAH_TOTAL) return null;
      return {
        identifier: `${MP3QURAN_PREFIX}${r.id}`,
        name: r.name,
        style: cleanStyle(moshaf.name),
        source: "surah" as const,
        server: moshaf.server,
      };
    })
    .filter((r): r is CatalogReciter => r !== null);
}

const MP3QURAN_API = "https://mp3quran.net/api/v3/reciters?language=eng";
export const RECITER_CATALOG_KEY = ["reciters", "mp3quran"] as const;

async function fetchMp3quranReciters(): Promise<CatalogReciter[]> {
  const res = await fetch(MP3QURAN_API);
  if (!res.ok) throw new Error("Failed to load reciter catalogue");
  const json = await res.json();
  const list: Mp3quranReciter[] = Array.isArray(json?.reciters) ? json.reciters : [];
  return normalizeMp3quranReciters(list);
}

/**
 * Merged reciter catalogue: the 17 ayah-synced reciters (available immediately)
 * plus whole-surah reciters that (a) recite the full Quran and (b) the timings
 * dataset covers — so their recitation can be followed ayah-by-ayah. Reciters
 * failing either test are dropped. Cached for a day.
 */
export function useReciterCatalog() {
  const { data, isLoading } = useQuery<CatalogReciter[]>({
    queryKey: RECITER_CATALOG_KEY,
    staleTime: 1000 * 60 * 60 * 24,
    gcTime: 1000 * 60 * 60 * 24,
    queryFn: fetchMp3quranReciters,
    retry: 1,
  });

  // Same query key as the timing hooks, so this reuses one shared index fetch.
  const { data: timingIndex, isLoading: isIndexLoading } = useQuery<ReciterTimingsIndex>({
    queryKey: AYAH_TIMINGS_INDEX_KEY,
    staleTime: 1000 * 60 * 60 * 24,
    gcTime: 1000 * 60 * 60 * 24,
    queryFn: fetchReciterIndex,
    retry: 1,
  });

  const catalog = useMemo<CatalogReciter[]>(() => {
    const synced = (data ?? []).filter((r) => isReciterTimed(r.name, timingIndex));
    return [...AYAH_RECITERS, ...synced];
  }, [data, timingIndex]);

  return { catalog, isLoading: isLoading || isIndexLoading };
}

export function findReciter(
  catalog: CatalogReciter[],
  identifier: string | undefined | null
): CatalogReciter | undefined {
  if (!identifier) return undefined;
  return catalog.find((r) => r.identifier === identifier);
}

/** Builds the full-surah MP3 URL for a whole-surah reciter (e.g. .../001.mp3). */
export function buildSurahAudioUrl(
  reciter: CatalogReciter | undefined,
  surahNumber: number
): string | null {
  if (!reciter?.server) return null;
  return `${reciter.server}${String(surahNumber).padStart(3, "0")}.mp3`;
}
