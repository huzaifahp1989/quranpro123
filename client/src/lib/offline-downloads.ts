// Bulk "full Quran" offline downloads: caches all 114 surah texts (for offline
// reading) plus a reciter's recitation (for offline listening) into the same
// caches the service worker serves from.
//
// The text URLs are built exactly like the reader builds them, so the cached
// entries are the ones playback and reading will look for while offline.

import { OFFLINE_CACHES, isOfflineSupported } from "@/lib/pwa";
import { buildSurahAudioUrl, isSurahReciterId, type CatalogReciter } from "@/lib/reciters";

const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";
export const TOTAL_SURAHS = 114;
export const TOTAL_AYAHS = 6236;

export type DownloadPhase = "text" | "audio";

export interface BulkProgress {
  phase: DownloadPhase;
  done: number;
  total: number;
  /** Surah currently being processed (text phase only). */
  surah?: number;
}

export interface BulkResult {
  textSaved: number;
  textFailed: number;
  audioSaved: number;
  audioSkipped: number;
  failed: number;
  cancelled: boolean;
}

/**
 * The editions URL the reader uses for a surah. Keeping it identical means the
 * text we cache offline is exactly the text the reader requests offline.
 */
export function readerTextUrl(surah: number, reciterId: string): string {
  const audioEdition = isSurahReciterId(reciterId) ? "ar.alafasy" : reciterId;
  return `${ALQURAN_CLOUD_API}/surah/${surah}/editions/quran-uthmani,${audioEdition},ur.jalandhry,en.sahih,quran-tajweed`;
}

async function runPool<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
  signal: AbortSignal
): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      if (signal.aborted) return;
      const item = items[cursor++];
      try {
        await worker(item);
      } catch {
        /* a single failed file must not abort the whole download */
      }
    }
  });
  await Promise.all(runners);
}

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
  });
}

/**
 * Public Quran APIs routinely drop a few connections when many files are fetched
 * back-to-back ("Failed to fetch"). Retrying transient failures with a short
 * backoff makes a whole-Quran download complete reliably.
 */
async function fetchWithRetry(url: string, init: RequestInit, attempts = 4): Promise<Response> {
  const signal = init.signal as AbortSignal;
  let lastError: unknown = new Error("fetch failed");
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    try {
      const res = await fetch(url, init);
      // Only retry when the server is clearly struggling; other responses are final.
      if (res.ok || res.type === "opaque" || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
        return res;
      }
      lastError = new Error(`HTTP ${res.status}`);
    } catch (error) {
      lastError = error;
    }
    await delay(500 * (attempt + 1), signal);
  }
  throw lastError;
}

/**
 * Downloads every surah's text and (unless `includeAudio` is false) the chosen
 * reciter's audio for the whole Quran.
 */
export async function downloadFullQuran(params: {
  reciterId: string;
  reciter: CatalogReciter | undefined;
  /** Set false to cache only the Quran text for offline reading. */
  includeAudio?: boolean;
  onProgress?: (progress: BulkProgress) => void;
  signal: AbortSignal;
}): Promise<BulkResult> {
  const { reciterId, reciter, includeAudio = true, onProgress, signal } = params;
  const result: BulkResult = {
    textSaved: 0,
    textFailed: 0,
    audioSaved: 0,
    audioSkipped: 0,
    failed: 0,
    cancelled: false,
  };
  if (!isOfflineSupported()) return result;

  const isSurahAudio = isSurahReciterId(reciterId) || reciter?.source === "surah";
  const dataCache = await caches.open(OFFLINE_CACHES.data);
  const audioCache = await caches.open(OFFLINE_CACHES.audio);
  const surahNumbers = Array.from({ length: TOTAL_SURAHS }, (_, i) => i + 1);

  // --- Phase 1: Quran text (and, for ayah reciters, their audio URLs) --------
  const ayahAudioUrls = new Set<string>();
  let textDone = 0;
  onProgress?.({ phase: "text", done: 0, total: TOTAL_SURAHS });

  await runPool(
    surahNumbers,
    4,
    async (surah) => {
      const url = readerTextUrl(surah, reciterId);
      let res = await dataCache.match(url);
      if (!res) {
        try {
          const net = await fetchWithRetry(url, { signal });
          if (!net.ok) throw new Error(`text ${surah} · HTTP ${net.status}`);
          await dataCache.put(url, net.clone());
          result.textSaved += 1;
          res = net;
        } catch (error) {
          result.textFailed += 1;
          throw error;
        }
      }
      // Whole-surah reciters publish audio elsewhere, so only mine the edition
      // payload for the per-ayah reciters.
      if (includeAudio && !isSurahAudio) {
        try {
          const json = await res.clone().json();
          const ayahs = json?.data?.[1]?.ayahs;
          if (Array.isArray(ayahs)) {
            for (const ayah of ayahs) {
              const raw = ayah?.audio;
              if (raw) ayahAudioUrls.add(String(raw).replace(/^http:\/\//, "https://"));
            }
          }
        } catch {
          /* payload shape changed — audio list simply stays smaller */
        }
      }
      textDone += 1;
      onProgress?.({ phase: "text", done: textDone, total: TOTAL_SURAHS, surah });
    },
    signal
  );

  // --- Phase 2: recitation audio --------------------------------------------
  if (!includeAudio) {
    result.cancelled = signal.aborted;
    return result;
  }

  const audioUrls: string[] = isSurahAudio
    ? surahNumbers
        .map((n) => buildSurahAudioUrl(reciter, n))
        .filter((u): u is string => Boolean(u))
    : Array.from(ayahAudioUrls);

  let audioDone = 0;
  onProgress?.({ phase: "audio", done: 0, total: audioUrls.length });

  await runPool(
    audioUrls,
    4,
    async (url) => {
      if (await audioCache.match(url)) {
        result.audioSkipped += 1;
      } else {
        try {
          const res = await fetchWithRetry(url, { mode: "no-cors", signal });
          if (res.ok || res.type === "opaque") {
            await audioCache.put(url, res);
            result.audioSaved += 1;
          } else {
            result.failed += 1;
          }
        } catch {
          result.failed += 1;
        }
      }
      audioDone += 1;
      onProgress?.({ phase: "audio", done: audioDone, total: audioUrls.length });
    },
    signal
  );

  result.cancelled = signal.aborted;
  return result;
}

export interface OfflineCounts {
  /** How many surahs already have their reader text cached. */
  textSurahs: number;
  /** How many audio files are cached for the given reciter. */
  audioFiles: number;
}

/** Cheap cache scan — never fetches anything. */
export async function countOffline(params: {
  reciterId: string;
  reciter: CatalogReciter | undefined;
}): Promise<OfflineCounts> {
  const empty: OfflineCounts = { textSurahs: 0, audioFiles: 0 };
  if (!isOfflineSupported()) return empty;
  const { reciterId, reciter } = params;

  const dataCache = await caches.open(OFFLINE_CACHES.data);
  const surahs = new Set<string>();
  for (const req of await dataCache.keys()) {
    const match = req.url.match(/\/api\/v1\/surah\/(\d+)\/editions\//) || req.url.match(/\/v1\/surah\/(\d+)\/editions\//);
    if (match) surahs.add(match[1]);
  }

  const audioCache = await caches.open(OFFLINE_CACHES.audio);
  const keys = await audioCache.keys();
  const isSurahAudio = isSurahReciterId(reciterId) || reciter?.source === "surah";
  const audioFiles = isSurahAudio
    ? reciter?.server
      ? keys.filter((req) => req.url.startsWith(reciter.server as string)).length
      : 0
    : keys.filter((req) => req.url.includes(`/${reciterId}/`)).length;

  return { textSurahs: surahs.size, audioFiles };
}

/** Deletes the cached text or the cached audio for one reciter. */
export async function removeOffline(scope: "text" | "audio", reciterId: string, reciter?: CatalogReciter): Promise<number> {
  if (!isOfflineSupported()) return 0;
  let removed = 0;

  if (scope === "text") {
    const cache = await caches.open(OFFLINE_CACHES.data);
    for (const req of await cache.keys()) {
      if (/\/v1\/surah\/\d+\/editions\//.test(req.url)) {
        if (await cache.delete(req)) removed += 1;
      }
    }
    return removed;
  }

  const cache = await caches.open(OFFLINE_CACHES.audio);
  const isSurahAudio = isSurahReciterId(reciterId) || reciter?.source === "surah";
  for (const req of await cache.keys()) {
    const match = isSurahAudio
      ? reciter?.server
        ? req.url.startsWith(reciter.server)
        : false
      : req.url.includes(`/${reciterId}/`);
    if (match && (await cache.delete(req))) removed += 1;
  }
  return removed;
}
