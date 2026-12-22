// Typed clients for the Islamic Content APIs used by the app.
//
// - HadeethEnc (https://hadeethenc.com): topic-based, explained and graded
//   hadith in 70+ languages.
// - QuranEnc (https://quranenc.com): Quran translations in dozens of languages
//   plus optional per-ayah translation audio.
//
// Both text APIs send permissive CORS headers so they can be called straight
// from the browser. QuranEnc's audio host (d.quranenc.com) does NOT, so its
// audio is always routed through our own proxy (`/api/quranenc-audio`).

export const HADEETHENC_API = "https://hadeethenc.com/api/v1";
export const QURANENC_API = "https://quranenc.com/api/v1";

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

// ---------------------------------------------------------------------------
// HadeethEnc
// ---------------------------------------------------------------------------

export const HADITH_DEFAULT_LANGUAGE = "en";

export interface HadithLanguage {
  code: string;
  native: string;
}

export interface HadithCategory {
  id: string;
  title: string;
  hadeeths_count: string;
  parent_id: string | null;
}

export interface HadithListItem {
  id: string;
  title: string;
  translations: string[];
}

export interface HadithListPage {
  data: HadithListItem[];
  meta: {
    current_page: string;
    last_page: number;
    total_items: number;
    per_page: string;
  };
}

export interface HadithDetail {
  id: string;
  title: string;
  hadeeth: string;
  hadeeth_ar: string;
  hadeeth_intro?: string;
  hadeeth_intro_ar?: string;
  attribution: string;
  attribution_ar: string;
  grade: string;
  grade_ar: string;
  explanation: string;
  explanation_ar: string;
  hints: string[];
  hints_ar?: string[];
  categories: string[];
  translations: string[];
}

export function fetchHadithLanguages(): Promise<HadithLanguage[]> {
  return getJson<HadithLanguage[]>(`${HADEETHENC_API}/languages`);
}

export function fetchHadithRootCategories(language: string): Promise<HadithCategory[]> {
  return getJson<HadithCategory[]>(
    `${HADEETHENC_API}/categories/roots/?language=${encodeURIComponent(language)}`
  );
}

export function fetchHadithCategories(language: string): Promise<HadithCategory[]> {
  return getJson<HadithCategory[]>(
    `${HADEETHENC_API}/categories/list/?language=${encodeURIComponent(language)}`
  );
}

export function fetchHadithList(params: {
  language: string;
  categoryId: string;
  page?: number;
  perPage?: number;
}): Promise<HadithListPage> {
  const { language, categoryId, page = 1, perPage = 20 } = params;
  const q = new URLSearchParams({
    language,
    category_id: categoryId,
    page: String(page),
    per_page: String(perPage),
  });
  return getJson<HadithListPage>(`${HADEETHENC_API}/hadeeths/list/?${q.toString()}`);
}

export function fetchHadithDetail(params: { id: string; language: string }): Promise<HadithDetail> {
  const q = new URLSearchParams({ id: params.id, language: params.language });
  return getJson<HadithDetail>(`${HADEETHENC_API}/hadeeths/one/?${q.toString()}`);
}

// ---------------------------------------------------------------------------
// QuranEnc
// ---------------------------------------------------------------------------

export interface QuranEncTranslation {
  key: string;
  direction: "ltr" | "rtl";
  language_iso_code: string;
  version: string;
  title: string;
  description: string;
  /** Present only for translations that ship per-ayah recitation audio. */
  audio_path: string | null;
}

export interface QuranEncAyah {
  id: string;
  sura: string;
  aya: string;
  arabic_text: string;
  translation: string;
  footnotes: string;
}

/** All translations, or just those for one ISO language code (e.g. "en"). */
export async function fetchQuranEncTranslations(language?: string): Promise<QuranEncTranslation[]> {
  const url = language
    ? `${QURANENC_API}/translations/list/${encodeURIComponent(language)}`
    : `${QURANENC_API}/translations/list`;
  const json = await getJson<{ translations: QuranEncTranslation[] }>(url);
  return json.translations ?? [];
}

export async function fetchQuranEncSurah(translationKey: string, sura: number): Promise<QuranEncAyah[]> {
  const json = await getJson<{ result: QuranEncAyah[] }>(
    `${QURANENC_API}/translation/sura/${encodeURIComponent(translationKey)}/${sura}`
  );
  return json.result ?? [];
}

/** Proxy URL for a QuranEnc per-ayah audio file (avoids the CORS block on d.quranenc.com). */
export function quranEncAudioUrl(translationKey: string, sura: number, aya: number): string {
  const s = String(sura).padStart(3, "0");
  const a = String(aya).padStart(3, "0");
  return `/api/quranenc-audio/${encodeURIComponent(translationKey)}/${s}${a}.mp3`;
}
