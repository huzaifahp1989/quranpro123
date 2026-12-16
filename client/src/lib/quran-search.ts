// Client-side full-Quran search.
// The site is deployed as a static frontend (Vercel), so there is no backend to
// search on. The Quran editions are fetched once from the AlQuran Cloud API and
// the index is built and queried entirely in the browser.

const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";

export type SearchTypeKey = "arabic" | "translation" | "word" | "topic";

export interface SearchAyah {
  s: number;      // surah number
  sn: string;     // surah name (Arabic)
  sen: string;    // surah English name
  set?: string;   // surah English name translation
  a: number;      // ayah number in surah
  ar: string;     // Arabic text
  en: string;     // English translation
  ur: string;     // Urdu translation
}

export interface SearchResult extends SearchAyah {
  score: number;
  matched: string[];
}

// Curated topics → keyword expansions used by topic search.
export const SEARCH_TOPICS: { id: string; label: string; keywords: string[] }[] = [
  { id: "patience", label: "Patience (Sabr)", keywords: ["patience", "patient", "perseverance", "steadfast", "endure", "sabr"] },
  { id: "charity", label: "Charity & Alms", keywords: ["charity", "alms", "almsgiving", "zakat", "spend", "spending in the way", "give"] },
  { id: "prayer", label: "Prayer (Salah)", keywords: ["prayer", "pray", "salah", "prostrate", "bow", "establish prayer"] },
  { id: "fasting", label: "Fasting (Sawm)", keywords: ["fast", "fasting", "ramadan", "sawm"] },
  { id: "mercy", label: "Mercy & Forgiveness", keywords: ["mercy", "merciful", "compassion", "forgiving", "forgiveness", "pardon"] },
  { id: "paradise", label: "Paradise", keywords: ["paradise", "gardens", "jannah", "garden beneath", "bliss"] },
  { id: "hellfire", label: "Hellfire", keywords: ["hell", "hellfire", "jahannam", "blazing", "punishment"] },
  { id: "prophets", label: "Prophets & Messengers", keywords: ["prophet", "messenger", "abraham", "moses", "jesus", "noah", "muhammad", "joseph"] },
  { id: "angels", label: "Angels", keywords: ["angel", "angels", "gabriel", "jibreel"] },
  { id: "resurrection", label: "Resurrection & Judgment", keywords: ["resurrection", "day of judgment", "hereafter", "reckoning", "account"] },
  { id: "creation", label: "Creation", keywords: ["created", "creation", "heavens and the earth", "creator", "created the heavens"] },
  { id: "knowledge", label: "Knowledge & Wisdom", keywords: ["knowledge", "know", "wisdom", "learn", "understanding"] },
  { id: "justice", label: "Justice", keywords: ["justice", "just", "equity", "wrongdoing", "oppression"] },
  { id: "parents", label: "Parents & Family", keywords: ["parents", "father", "mother", "kindred", "family"] },
  { id: "orphans", label: "Orphans & the Needy", keywords: ["orphan", "orphans", "needy", "poor", "destitute"] },
  { id: "gratitude", label: "Gratitude", keywords: ["grateful", "thankful", "gratitude", "thanks", "thanksgiving"] },
  { id: "marriage", label: "Marriage", keywords: ["marriage", "wives", "spouses", "marry", "wife"] },
  { id: "jesus", label: "Jesus & Mary", keywords: ["jesus", "messiah", "mary", "son of mary"] },
  { id: "moses", label: "Moses & Pharaoh", keywords: ["moses", "pharaoh", "children of israel", "israelites"] },
  { id: "charity-reward", label: "Reward & Recompense", keywords: ["reward", "recompense", "rewarded", "paradise as reward"] },
];

function normalizeArabicForSearch(text: string): string {
  return (text || "")
    .replace(/[\u064B-\u0652]/g, "") // diacritics / tashkeel
    .replace(/[\u0640\u061C\u200E\u200F]/g, "") // tatweel + directional marks
    .replace(/[ًٌٍَُِّْ]/g, "") // harakat
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ئ/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ء/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeLatinForSearch(text: string): string {
  return (text || "")
    .toLowerCase()
    // keep word chars, whitespace and Arabic-script ranges; drop other punctuation
    .replace(/[^\w\s\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wordPresent(hayRaw: string, words: string[]): boolean {
  if (!words.length) return false;
  const hayWords = hayRaw.split(/\s+/);
  return words.every((w) => hayWords.some((hw) => hw === w || hw.startsWith(w) || w.startsWith(hw)));
}

function scoreField(hayRaw: string, nq: string, words: string[], wordOnly: boolean): number {
  if (!nq || !hayRaw) return 0;
  if (hayRaw === nq) return 1;
  if (wordOnly) return words.length && wordPresent(hayRaw, words) ? 0.8 : 0;
  if (hayRaw.includes(nq)) return 0.95;
  if (hayRaw.startsWith(nq)) return 0.9;
  if (!words.length) return 0;
  const hayWords = hayRaw.split(/\s+/);
  let exact = 0;
  let partial = 0;
  for (const w of words) {
    if (hayWords.includes(w)) exact++;
    else if (hayWords.some((hw) => hw.startsWith(w) || w.startsWith(hw))) partial++;
  }
  return (exact / words.length) * 0.8 + (partial / words.length) * 0.4;
}

let searchCorpus: SearchAyah[] | null = null;
let searchIndexPromise: Promise<SearchAyah[]> | null = null;

async function fetchEditionMap(edition: string): Promise<Map<string, string>> {
  const res = await fetch(`${ALQURAN_CLOUD_API}/quran/${edition}`);
  if (!res.ok) throw new Error(`Failed to fetch edition ${edition}`);
  const json = await res.json();
  if (json?.code !== 200 || !json?.data?.surahs) {
    throw new Error(`Failed to fetch edition ${edition}`);
  }
  const map = new Map<string, string>();
  for (const surah of json.data.surahs) {
    for (const ayah of surah.ayahs) {
      map.set(`${surah.number}:${ayah.numberInSurah}`, ayah.text || "");
    }
  }
  return map;
}

// Build the search index once (single-flight) from bulk edition downloads.
export function buildSearchIndex(): Promise<SearchAyah[]> {
  if (searchCorpus) return Promise.resolve(searchCorpus);
  if (searchIndexPromise) return searchIndexPromise;

  searchIndexPromise = (async () => {
    const arRes = await fetch(`${ALQURAN_CLOUD_API}/quran/quran-uthmani`);
    if (!arRes.ok) throw new Error("Failed to load Quran text for search");
    const arJson = await arRes.json();
    if (arJson?.code !== 200 || !arJson?.data?.surahs) {
      throw new Error("Failed to load Quran text for search");
    }
    // Arabic is required; translations degrade gracefully if unavailable.
    const [enMap, urMap] = await Promise.all([
      fetchEditionMap("en.sahih").catch(() => new Map<string, string>()),
      fetchEditionMap("ur.jalandhry").catch(() => new Map<string, string>()),
    ]);

    const corpus: SearchAyah[] = [];
    for (const surah of arJson.data.surahs) {
      for (const ayah of surah.ayahs) {
        const key = `${surah.number}:${ayah.numberInSurah}`;
        corpus.push({
          s: surah.number,
          sn: surah.name,
          sen: surah.englishName,
          set: surah.englishNameTranslation,
          a: ayah.numberInSurah,
          ar: ayah.text || "",
          en: enMap.get(key) || "",
          ur: urMap.get(key) || "",
        });
      }
    }
    searchCorpus = corpus;
    return corpus;
  })();

  const pending = searchIndexPromise;
  pending.catch(() => {
    searchIndexPromise = null; // allow retry on next search
  });
  return pending;
}

export async function searchQuran(
  rawQuery: string,
  selectedTypes: SearchTypeKey[],
  limit = 60
): Promise<{ total: number; count: number; results: SearchResult[] }> {
  const raw = rawQuery.trim();
  const corpus = await buildSearchIndex();

  const nqAr = normalizeArabicForSearch(raw);
  const nqEn = normalizeLatinForSearch(raw);
  const arWords = nqAr.split(/\s+/).filter((w) => w.length > 1);
  const enWords = nqEn.split(/\s+/).filter((w) => w.length > 1);
  const maxResults = Math.min(Math.max(limit || 50, 1), 200);

  // Topic expansion: figure out which curated topics the query refers to.
  const topicMatches: { label: string; words: string[] }[] = [];
  if (selectedTypes.includes("topic")) {
    for (const t of SEARCH_TOPICS) {
      const hit =
        nqEn === t.id ||
        nqEn.includes(t.id) ||
        t.label.toLowerCase().includes(nqEn) ||
        t.keywords.some((k) => nqEn.includes(k));
      if (hit) topicMatches.push({ label: t.label, words: [t.id, ...t.keywords] });
    }
  }

  const searchArabic = selectedTypes.includes("arabic") || selectedTypes.includes("word");
  const wordOnly = selectedTypes.includes("word") && !selectedTypes.includes("arabic");

  const results: SearchResult[] = [];
  for (const item of corpus) {
    let score = 0;
    const matched: string[] = [];

    if (searchArabic) {
      const na = normalizeArabicForSearch(item.ar);
      const s = scoreField(na, nqAr, arWords, wordOnly);
      if (s > 0) {
        score = Math.max(score, s);
        matched.push("arabic");
      }
    }

    if (selectedTypes.includes("translation")) {
      const se = scoreField(normalizeLatinForSearch(item.en), nqEn, enWords, false);
      const su = scoreField(normalizeLatinForSearch(item.ur), nqEn, enWords, false);
      const s = Math.max(se, su);
      if (s > 0) {
        score = Math.max(score, s * 0.95);
        matched.push(se >= su ? "english" : "urdu");
      }
    }

    if (topicMatches.length) {
      const hay = `${normalizeLatinForSearch(item.en)} ${normalizeLatinForSearch(item.ur)}`;
      let best = 0;
      let bestTopic = "";
      for (const t of topicMatches) {
        const hits = t.words.reduce((n, k) => n + (hay.includes(k) ? 1 : 0), 0);
        if (hits > 0) {
          const s = Math.min(0.95, 0.55 + 0.1 * hits);
          if (s > best) {
            best = s;
            bestTopic = t.label;
          }
        }
      }
      if (best > 0) {
        score = Math.max(score, best);
        matched.push(`topic:${bestTopic}`);
      }
    }

    if (score > 0.2) {
      results.push({
        s: item.s,
        sn: item.sn,
        sen: item.sen,
        set: item.set,
        a: item.a,
        ar: item.ar,
        en: item.en,
        ur: item.ur,
        score: Math.round(score * 100) / 100,
        matched,
      });
    }
  }

  results.sort((a, b) => b.score - a.score);
  return { total: results.length, count: Math.min(results.length, maxResults), results: results.slice(0, maxResults) };
}
