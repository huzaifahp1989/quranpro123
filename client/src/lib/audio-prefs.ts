// Local, dependency-free persistence for audio preferences shared across pages.
// Kept in localStorage so it works without an account, matching the rest of the app.

export interface RecentRecitation {
  surah: number;
  reciter: string;
  ts: number;
}

export interface FavouriteReciter {
  identifier: string;
  ts: number;
}

const RECENT_KEY = "recentlyPlayed";
const FAVOURITES_KEY = "favouriteReciters";
const CONTINUOUS_KEY = "continuousPlay";
const RECENT_LIMIT = 12;

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function readRecentlyPlayed(): RecentRecitation[] {
  const parsed = safeParse<RecentRecitation[]>(
    typeof localStorage !== "undefined" ? localStorage.getItem(RECENT_KEY) : null
  );
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((r) => r && typeof r.surah === "number" && typeof r.reciter === "string")
    .sort((a, b) => b.ts - a.ts);
}

export function addRecentlyPlayed(surah: number, reciter: string): void {
  if (typeof localStorage === "undefined") return;
  const next = [
    { surah, reciter, ts: Date.now() },
    ...readRecentlyPlayed().filter((r) => !(r.surah === surah && r.reciter === reciter)),
  ].slice(0, RECENT_LIMIT);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {}
}

export function readFavouriteReciters(): FavouriteReciter[] {
  const parsed = safeParse<FavouriteReciter[]>(
    typeof localStorage !== "undefined" ? localStorage.getItem(FAVOURITES_KEY) : null
  );
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((f) => f && typeof f.identifier === "string")
    .sort((a, b) => b.ts - a.ts);
}

export function toggleFavouriteReciter(identifier: string): boolean {
  if (typeof localStorage === "undefined") return false;
  const current = readFavouriteReciters();
  const exists = current.some((f) => f.identifier === identifier);
  const next = exists
    ? current.filter((f) => f.identifier !== identifier)
    : [{ identifier, ts: Date.now() }, ...current];
  try {
    localStorage.setItem(FAVOURITES_KEY, JSON.stringify(next));
  } catch {}
  return !exists;
}

// Continuous play keeps recitation advancing to the next ayah on its own.
// Defaults to on so playback never stops between ayat unless the user opts out.
export function readContinuousPlay(): boolean {
  if (typeof localStorage === "undefined") return true;
  const raw = localStorage.getItem(CONTINUOUS_KEY);
  return raw === null ? true : raw === "true";
}

export function writeContinuousPlay(on: boolean): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(CONTINUOUS_KEY, String(on));
  } catch {}
}
