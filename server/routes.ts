import type { Express } from "express";
import { createServer, type Server } from "http";
import axios from "axios";
import { storage } from "./storage.js";
import { registerAssistantRoutes } from "./assistant.js";
import { 
  insertBookmarkSchema,
  insertRecitationAttemptSchema,
  insertUserProgressSchema,
  insertQuizResultSchema,
  insertDailyChallengeSchema,
  insertVocabProgressSchema,
  allJuz
} from "../shared/schema.js";
import { randomUUID } from "crypto";

const ALQURAN_CLOUD_API = "http://api.alquran.cloud/v1";

// Simple in-memory cache
const cache = new Map<string, { data: any; timestamp: number }>();
const CACHE_DURATION = 1000 * 60 * 60; // 1 hour

function getFromCache(key: string) {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.data;
  }
  return null;
}

function setCache(key: string, data: any) {
  cache.set(key, { data, timestamp: Date.now() });
}

// Runs async work over a list with a bounded number of in-flight tasks, so a
// Juz overview (which spans up to 37 surahs) doesn't fire them all at once.
async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = new Array(Math.min(limit, items.length || 1)).fill(0).map(async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

// ---------- Full-Quran search index (Arabic + English + Urdu) ----------
interface SearchAyah {
  s: number;      // surah number
  sn: string;     // surah Arabic name
  sen: string;    // surah English name
  set?: string;   // surah English name translation
  a: number;      // ayah number within surah
  ar: string;     // Arabic (Uthmani) text
  en: string;     // English translation
  ur: string;     // Urdu translation
}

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

// Curated topics → keyword expansions used by topic search.
const SEARCH_TOPICS: { id: string; label: string; keywords: string[] }[] = [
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

let searchCorpus: SearchAyah[] | null = null;
let searchIndexPromise: Promise<SearchAyah[]> | null = null;

async function fetchEdition(edition: string): Promise<Map<string, string>> {
  const response = await axios.get(`${ALQURAN_CLOUD_API}/quran/${edition}`, { timeout: 30000 });
  const map = new Map<string, string>();
  if (response.data?.code !== 200 || !response.data?.data?.surahs) {
    throw new Error(`Failed to fetch edition ${edition}`);
  }
  for (const surah of response.data.data.surahs) {
    for (const ayah of surah.ayahs) {
      map.set(`${surah.number}:${ayah.numberInSurah}`, ayah.text || "");
    }
  }
  return map;
}

// Build the search index once (single-flight) from bulk edition downloads.
async function buildSearchIndex(): Promise<SearchAyah[]> {
  if (searchCorpus) return searchCorpus;
  if (searchIndexPromise) return searchIndexPromise;

  searchIndexPromise = (async () => {
    const startTime = Date.now();
    // Arabic is required; translations degrade gracefully if unavailable.
    const arResp = await axios.get(`${ALQURAN_CLOUD_API}/quran/quran-uthmani`, { timeout: 30000 });
    if (arResp.data?.code !== 200 || !arResp.data?.data?.surahs) {
      throw new Error("Failed to fetch Arabic Quran for search index");
    }
    const [enMap, urMap] = await Promise.all([
      fetchEdition("en.sahih").catch(() => new Map<string, string>()),
      fetchEdition("ur.jalandhry").catch(() => new Map<string, string>()),
    ]);

    const corpus: SearchAyah[] = [];
    for (const surah of arResp.data.data.surahs) {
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
    console.log(`🔎 Search index ready: ${corpus.length} ayahs in ${((Date.now() - startTime) / 1000).toFixed(1)}s`);
    return corpus;
  })();

  try {
    return await searchIndexPromise;
  } catch (err) {
    searchIndexPromise = null; // allow retry on next request
    throw err;
  }
}

// Pre-load entire Quran into cache for instant voice search
async function preloadQuranData() {
  console.log("🕋 Pre-loading Quran data for voice search...");
  const startTime = Date.now();
  let successCount = 0;
  let retryQueue: number[] = [];
  
  try {
    // First pass: Load all Surahs with rate limiting
    for (let surahNumber = 1; surahNumber <= 114; surahNumber++) {
      try {
        const cacheKey = `surah-${surahNumber}-text`;
        
        // Skip if already cached
        if (getFromCache(cacheKey)) {
          successCount++;
          continue;
        }

        // Delay between requests to respect rate limit (12/second = ~100ms per request)
        await new Promise(resolve => setTimeout(resolve, 150));

        // Fetch just Arabic text (fastest endpoint)
        const response = await axios.get(
          `${ALQURAN_CLOUD_API}/surah/${surahNumber}/editions/quran-uthmani`,
          { timeout: 10000 }
        );
        
        if (response.data.code === 200 && response.data.data && response.data.data[0]) {
          const surahData = response.data.data[0];
          setCache(cacheKey, {
            number: surahData.number,
            name: surahData.name,
            englishName: surahData.englishName,
            ayahs: surahData.ayahs.map((a: any) => ({
              number: a.number,
              numberInSurah: a.numberInSurah,
              text: a.text
            }))
          });
          successCount++;
        }
      } catch (err: any) {
        if (err.response?.status === 429) {
          // Rate limited - add to retry queue
          retryQueue.push(surahNumber);
        } else {
          console.error(`Failed to load Surah ${surahNumber}:`, err.message);
        }
      }
    }
    
    // Retry failed Surahs with longer delays
    if (retryQueue.length > 0) {
      console.log(`⏳ Retrying ${retryQueue.length} rate-limited Surahs...`);
      await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds
      
      for (const surahNumber of retryQueue) {
        try {
          const cacheKey = `surah-${surahNumber}-text`;
          
          if (getFromCache(cacheKey)) {
            successCount++;
            continue;
          }

          // Longer delay for retries
          await new Promise(resolve => setTimeout(resolve, 500));

          const response = await axios.get(
            `${ALQURAN_CLOUD_API}/surah/${surahNumber}/editions/quran-uthmani`,
            { timeout: 10000 }
          );
          
          if (response.data.code === 200 && response.data.data && response.data.data[0]) {
            const surahData = response.data.data[0];
            setCache(cacheKey, {
              number: surahData.number,
              name: surahData.name,
              englishName: surahData.englishName,
              ayahs: surahData.ayahs.map((a: any) => ({
                number: a.number,
                numberInSurah: a.numberInSurah,
                text: a.text
              }))
            });
            successCount++;
          }
        } catch (err: any) {
          console.error(`Retry failed for Surah ${surahNumber}:`, err.message);
        }
      }
    }
    
    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    const percentage = ((successCount / 114) * 100).toFixed(0);
    console.log(`✅ Pre-loaded ${successCount}/114 Surahs (${percentage}%) in ${duration}s`);
  } catch (error) {
    console.error("Error during Quran pre-loading:", error);
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Proxy for Quran audio to handle CORS and mixed content issues
  app.get("/quran-audio/*", async (req, res) => {
    try {
      const path = (req.params as Record<string, string>)[0];
      const targetUrl = `https://cdn.islamic.network/quran/audio/${path}`;
      
      const response = await axios({
        method: 'get',
        url: targetUrl,
        responseType: 'stream'
      });

      // Forward headers
      if (response.headers['content-type']) {
        res.setHeader('content-type', response.headers['content-type']);
      }
      if (response.headers['content-length']) {
        res.setHeader('content-length', response.headers['content-length']);
      }

      response.data.pipe(res);
    } catch (error) {
      // console.error('Audio proxy error:', error);
      res.status(500).send('Audio fetch failed');
    }
  });

  // Proxy QuranEnc per-ayah translation audio. Its host (d.quranenc.com) sends
  // no CORS headers, so the browser cannot fetch it directly.
  app.get("/api/quranenc-audio/:key/:file", async (req, res) => {
    try {
      const { key, file } = req.params;
      // key is a translation slug, file is a 6-digit sura+ayah mp3 (e.g. 001001.mp3).
      if (!/^[a-z0-9_]+$/i.test(key) || !/^\d{6}\.mp3$/.test(file)) {
        return res.status(400).send("Invalid audio path");
      }
      const targetUrl = `https://d.quranenc.com/data/audio/${key}/${file}`;
      const response = await axios({
        method: 'get',
        url: targetUrl,
        responseType: 'stream'
      });

      if (response.headers['content-type']) {
        res.setHeader('content-type', response.headers['content-type']);
      } else {
        res.setHeader('content-type', 'audio/mpeg');
      }
      if (response.headers['content-length']) {
        res.setHeader('content-length', response.headers['content-length']);
      }

      response.data.pipe(res);
    } catch (error) {
      res.status(502).send('Audio fetch failed');
    }
  });

  app.get("/api/juz/:juzNumber/:reciterEdition", async (req, res) => {
    try {
      const { juzNumber, reciterEdition } = req.params;
      const n = parseInt(juzNumber);
      if (isNaN(n) || n < 1 || n > 30) {
        return res.status(400).json({ error: "Invalid juz number. Must be between 1 and 30" });
      }

      const ar = await axios.get(`${ALQURAN_CLOUD_API}/juz/${n}/quran-uthmani`);
      const en = await axios.get(`${ALQURAN_CLOUD_API}/juz/${n}/en.sahih`);
      const ur = await axios.get(`${ALQURAN_CLOUD_API}/juz/${n}/ur.jalandhry`);

      if (ar.data.code !== 200 || en.data.code !== 200 || ur.data.code !== 200) {
        return res.status(500).json({ error: "Failed to fetch juz data" });
      }

      const arAyahs: any[] = ar.data.data.ayahs || [];
      const enMap = new Map<number, any>();
      const urMap = new Map<number, any>();
      for (const e of en.data.data.ayahs || []) enMap.set(e.number, e);
      for (const u of ur.data.data.ayahs || []) urMap.set(u.number, u);

      let audioMap = new Map<number, string>();
      try {
        const audio = await axios.get(`${ALQURAN_CLOUD_API}/juz/${n}/${reciterEdition}`);
        if (audio.data.code === 200) {
          for (const a of audio.data.data.ayahs || []) {
            const url = (a.audio || "").replace(/^http:\/\//, "https://");
            audioMap.set(a.number, url);
          }
        }
      } catch {}

      if (audioMap.size === 0) {
        const groups = new Map<number, number[]>();
        for (const a of arAyahs) {
          const s = a.surah.number;
          const arr = groups.get(s) || [];
          arr.push(a.numberInSurah);
          groups.set(s, arr);
        }
        await Promise.all(Array.from(groups.keys()).map(async (s) => {
          try {
            const surahAudio = await axios.get(`${ALQURAN_CLOUD_API}/surah/${s}/editions/${reciterEdition}`);
            if (surahAudio.data.code === 200 && surahAudio.data.data?.[1]?.ayahs) {
              for (const a of surahAudio.data.data[1].ayahs) {
                const url = (a.audio || "").replace(/^http:\/\//, "https://");
                audioMap.set(a.number, url);
              }
            }
          } catch {}
        }));
      }

      const verses = arAyahs.map((a) => {
        const enT = enMap.get(a.number);
        const urT = urMap.get(a.number);
        return {
          ayah: {
            number: a.number,
            numberInSurah: a.numberInSurah,
            text: a.text,
            audio: audioMap.get(a.number) || "",
            surah: {
              number: a.surah.number,
              name: a.surah.name,
              englishName: a.surah.englishName,
            },
          },
          urduTranslation: urT ? { text: urT.text || "", language: "Urdu", translator: "Fateh Muhammad Jalandhry" } : undefined,
          englishTranslation: enT ? { text: enT.text || "", language: "English", translator: "Sahih International" } : undefined,
        };
      });

      res.json(verses);
    } catch (error: any) {
      const status = error.response?.status || 500;
      res.status(status).json({ error: "Failed to load Juz" });
    }
  });
  
  // Get all Surahs (chapters)
  app.get("/api/surahs", async (req, res) => {
    try {
      const cacheKey = "surahs";
      const cached = getFromCache(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const response = await axios.get(`${ALQURAN_CLOUD_API}/surah`);
      
      if (response.data.code === 200 && response.data.data) {
        const surahs = response.data.data.map((surah: any) => ({
          number: surah.number,
          name: surah.name,
          englishName: surah.englishName,
          englishNameTranslation: surah.englishNameTranslation,
          numberOfAyahs: surah.numberOfAyahs,
          revelationType: surah.revelationType,
        }));
        
        setCache(cacheKey, surahs);
        res.json(surahs);
      } else {
        res.status(500).json({ error: "Failed to fetch surahs" });
      }
    } catch (error) {
      console.error("Error fetching surahs:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Get Surah with verses, translations, and audio
  app.get("/api/surah/:surahNumber/:reciterEdition", async (req, res) => {
    try {
      const { surahNumber, reciterEdition } = req.params;
      
      // Validate surah number
      const surahNum = parseInt(surahNumber);
      if (isNaN(surahNum) || surahNum < 1 || surahNum > 114) {
        return res.status(400).json({ error: "Invalid surah number. Must be between 1 and 114" });
      }

      const cacheKey = `surah-${surahNumber}-${reciterEdition}`;
      const cached = getFromCache(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      // Fetch Arabic text, audio, and translations in one request
      const editions = `quran-uthmani,${reciterEdition},ur.jalandhry,en.sahih`;
      const response = await axios.get(
        `${ALQURAN_CLOUD_API}/surah/${surahNumber}/editions/${editions}`,
        { timeout: 15000 }
      );

      if (response.data.code === 200 && response.data.data) {
        const [arabicData, audioData, urduData, englishData] = response.data.data;

        const verses = arabicData.ayahs.map((ayah: any, index: number) => ({
          ayah: {
            number: ayah.number,
            numberInSurah: ayah.numberInSurah,
            text: ayah.text,
            audio: audioData.ayahs[index]?.audio || "",
            surah: {
              number: arabicData.number,
              name: arabicData.name,
              englishName: arabicData.englishName,
            },
          },
          urduTranslation: {
            text: urduData.ayahs[index]?.text || "",
            language: "Urdu",
            translator: "Fateh Muhammad Jalandhry",
          },
          englishTranslation: {
            text: englishData.ayahs[index]?.text || "",
            language: "English",
            translator: "Sahih International",
          },
        }));

        setCache(cacheKey, verses);
        res.json(verses);
      } else {
        res.status(500).json({ error: "Failed to fetch surah data" });
      }
    } catch (error: any) {
      console.error("Error fetching surah:", error.message);
      if (error.response?.status === 404) {
        res.status(404).json({ error: "Surah not found" });
      } else if (error.code === 'ECONNABORTED') {
        res.status(504).json({ error: "Request timeout - please try again" });
      } else {
        res.status(500).json({ error: "Failed to load surah. Please try again." });
      }
    }
  });

  // Get Tafseer for a specific verse (English - Multiple Editions with Fallback)
  app.get("/api/tafseer/:surahNumber/:ayahNumber", async (req, res) => {
    try {
      const { surahNumber, ayahNumber } = req.params;
      const requestedEdition = (req.query.edition as string) || "en-tafisr-ibn-kathir";
      
      // Validate input
      const surahNum = parseInt(surahNumber);
      const ayahNum = parseInt(ayahNumber);
      
      if (isNaN(surahNum) || isNaN(ayahNum) || surahNum < 1 || surahNum > 114 || ayahNum < 1) {
        return res.status(400).json({ error: "Invalid surah or ayah number" });
      }

      // Use spa5k/tafsir_api - free CDN-hosted English tafsirs
      const TAFSIR_CDN = "https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir";

      // Tafsir name mapping
      const TAFSIR_NAMES: Record<string, string> = {
        "en-tafisr-ibn-kathir": "Tafsir Ibn Kathir",
        "en-tafsir-maarif-ul-quran": "Maariful Quran",
        "en-tafsir-al-mukhtasar": "Easy Explanation (Al-Mukhtasar)",
        "en-al-jalalayn": "Tafsir Al-Jalalayn",
        "en-tafsir-ibn-abbas": "Tafsir Ibn Abbas",
      };

      // Define fallback order: try requested first, then fall back to most complete editions
      const editionsToTry = [
        requestedEdition,
        "en-tafisr-ibn-kathir",
        "en-tafsir-maarif-ul-quran",
        "en-tafsir-al-mukhtasar",
        "en-al-jalalayn",
        "en-tafsir-ibn-abbas",
      ];

      // Remove duplicates while preserving order
      const uniqueEditions = editionsToTry.filter((v, i, a) => a.indexOf(v) === i);

      // Try each edition in order
      for (const edition of uniqueEditions) {
        const cacheKey = `tafseer-${edition}-${surahNumber}-${ayahNumber}`;
        
        // Check cache first
        const cached = getFromCache(cacheKey);
        if (cached) {
          return res.json(cached);
        }

        try {
          const response = await axios.get(
            `${TAFSIR_CDN}/${edition}/${surahNum}.json`,
            { timeout: 10000 }
          );

          // Editions in this dataset ship in two shapes: a bare array of
          // {ayah, surah, text} (Ibn Kathir, Maariful Quran, Al-Mukhtasar) or an
          // object wrapping the same array under `ayahs` (Al-Jalalayn, Ibn Abbas).
          // Accept both, otherwise the requested edition is never matched and the
          // route silently falls through to whichever edition still parses.
          const rawData = response.data;
          const ayahList: any[] | null = Array.isArray(rawData)
            ? rawData
            : Array.isArray(rawData?.ayahs)
              ? rawData.ayahs
              : null;

          if (ayahList) {
            const ayahTafsir = ayahList.find((t: any) => t.ayah === ayahNum);
            
            if (ayahTafsir && ayahTafsir.text) {
              const tafseer = {
                ayahNumber: ayahNum,
                text: ayahTafsir.text,
                tafseerName: TAFSIR_NAMES[edition] || edition,
                language: "English",
              };
              
              setCache(cacheKey, tafseer);
              return res.json(tafseer);
            }
          }
        } catch (err) {
          // Continue to next edition
          continue;
        }
      }

      // If no edition has tafseer available
      res.status(404).json({ 
        error: `Tafseer not available for this verse in any edition` 
      });
    } catch (error: any) {
      console.error("Error fetching tafseer:", error.message);
      res.status(500).json({ error: "Failed to fetch tafseer" });
    }
  });

  // Easy explanation — a plain-language overview of a whole surah (its name,
  // place and period of revelation and its theme) so readers get an accessible
  // introduction, not just per-ayah commentary.
  app.get("/api/surah-info/:surahNumber", async (req, res) => {
    try {
      const surahNum = parseInt(req.params.surahNumber);
      if (isNaN(surahNum) || surahNum < 1 || surahNum > 114) {
        return res.status(400).json({ error: "Invalid surah number" });
      }

      const cacheKey = `surah-info-${surahNum}`;
      const cached = getFromCache(cacheKey);
      if (cached) return res.json(cached);

      const response = await axios.get(
        `https://api.quran.com/api/v4/chapters/${surahNum}/info?language=en`,
        { timeout: 10000 }
      );
      const info = response.data?.chapter_info;
      if (!info) {
        return res.status(404).json({ error: "Surah overview not available" });
      }

      const payload = {
        surah: surahNum,
        shortText: info.short_text || "",
        text: info.text || "",
        source: info.source || "api.quran.com",
      };
      setCache(cacheKey, payload);
      res.json(payload);
    } catch (error: any) {
      console.error("Error fetching surah info:", error.message);
      res.status(500).json({ error: "Failed to fetch surah overview" });
    }
  });

  // Easy explanation — an overview of a Juz: the surahs it spans, each with the
  // one-line description used on the surah cards. Built from the shared Juz
  // ranges so we don't depend on a separate per-juz dataset.
  app.get("/api/juz-info/:juzNumber", async (req, res) => {
    try {
      const juzNum = parseInt(req.params.juzNumber);
      if (isNaN(juzNum) || juzNum < 1 || juzNum > 30) {
        return res.status(400).json({ error: "Invalid juz number" });
      }
      const juz = allJuz[juzNum - 1];
      if (!juz) return res.status(404).json({ error: "Juz not found" });

      const cacheKey = `juz-info-${juzNum}`;
      const cached = getFromCache(cacheKey);
      if (cached) return res.json(cached);

      const surahNumbers: number[] = [];
      for (let n = juz.startSurah; n <= juz.endSurah; n++) surahNumbers.push(n);

      const surahs = await mapWithConcurrency(surahNumbers, 6, async (n) => {
        try {
          const response = await axios.get(
            `https://api.quran.com/api/v4/chapters/${n}/info?language=en`,
            { timeout: 10000 }
          );
          return { number: n, shortText: response.data?.chapter_info?.short_text || "" };
        } catch {
          return { number: n, shortText: "" };
        }
      });

      const payload = {
        juz: juzNum,
        name: juz.name,
        arabicName: juz.arabicName || "",
        startSurah: juz.startSurah,
        startAyah: juz.startAyah,
        endSurah: juz.endSurah,
        endAyah: juz.endAyah,
        surahs,
      };
      setCache(cacheKey, payload);
      res.json(payload);
    } catch (error: any) {
      console.error("Error fetching juz info:", error.message);
      res.status(500).json({ error: "Failed to fetch juz overview" });
    }
  });

  // Search for an Ayah across all Surahs by Arabic text
  app.post("/api/search-ayah", async (req, res) => {
    try {
      const { searchText } = req.body;
      
      if (!searchText || typeof searchText !== 'string' || searchText.trim().length < 2) {
        return res.status(400).json({ error: "Search text must be at least 2 characters" });
      }

      // Normalize Arabic function - enhanced for speech recognition
      const normalizeArabic = (text: string) => {
        return text
          .replace(/[\u064B-\u0652]/g, '') // Remove diacritics (tashkeel)
          .replace(/[\u0640\u061C\u200E\u200F]/g, '') // Remove tatweel, directional marks
          .replace(/[ًٌٍَُِّْ]/g, '') // Remove all harakat
          .replace(/أ/g, 'ا') // Normalize hamza variations
          .replace(/إ/g, 'ا')
          .replace(/آ/g, 'ا')
          .replace(/ٱ/g, 'ا') // Alef wasla
          .replace(/ة/g, 'ه') // Teh marbuta to heh
          .replace(/ى/g, 'ي') // Alef maksura to yeh
          .replace(/ئ/g, 'ي') // Hamza on yeh
          .replace(/ؤ/g, 'و') // Hamza on waw
          .replace(/ء/g, '') // Remove standalone hamza
          .replace(/\s+/g, ' ') // Normalize spaces
          .trim();
      };

      const normalizedSearch = normalizeArabic(searchText);
      const searchWords = normalizedSearch.split(/\s+/).filter((w: string) => w.length > 1);
      
      let bestMatch: any = null;
      let bestScore = 0;

      // Search through pre-loaded Surahs (instant!)
      for (let surahNumber = 1; surahNumber <= 114; surahNumber++) {
        const cacheKey = `surah-${surahNumber}-text`;
        const surahData = getFromCache(cacheKey);

        // Use pre-loaded data if available
        if (surahData && surahData.ayahs && Array.isArray(surahData.ayahs)) {
          for (const ayah of surahData.ayahs) {
            const normalizedAyah = normalizeArabic(ayah.text);
            let score = 0;

            // 1. Exact match
            if (normalizedAyah === normalizedSearch) {
              score = 1.0;
            }
            // 2. Contains full search text
            else if (normalizedAyah.includes(normalizedSearch)) {
              score = 0.95;
            }
            // 3. Starts with search text
            else if (normalizedAyah.startsWith(normalizedSearch)) {
              score = 0.9;
            }
            // 4. Word-by-word fuzzy matching (handles speech recognition errors)
            else if (searchWords.length > 0) {
              const ayahWords = normalizedAyah.split(/\s+/);
              let matchedWords = 0;
              let partialMatches = 0;
              
              for (const searchWord of searchWords) {
                // Exact word match
                if (ayahWords.includes(searchWord)) {
                  matchedWords++;
                }
                // Partial match (word starts with or contains)
                else if (ayahWords.some((aw: string) => 
                  aw.startsWith(searchWord) || 
                  searchWord.startsWith(aw) ||
                  aw.includes(searchWord)
                )) {
                  partialMatches++;
                }
              }
              
              const exactRatio = matchedWords / searchWords.length;
              const partialRatio = partialMatches / searchWords.length;
              score = (exactRatio * 0.8) + (partialRatio * 0.4);
            }

            // Update best match if this score is higher
            if (score > 0.4 && score > bestScore) {
              bestScore = score;
              bestMatch = {
                surahNumber: surahData.number,
                ayahNumber: ayah.numberInSurah,
                text: ayah.text,
                surahName: surahData.name,
                surahEnglishName: surahData.englishName,
                score: score
              };
            }
          }
        }
      }

      if (bestMatch) {
        console.log(`✅ Voice Search Match: Surah ${bestMatch.surahNumber}:${bestMatch.ayahNumber} (score: ${bestMatch.score.toFixed(2)})`);
        res.json(bestMatch);
      } else {
        console.log(`❌ Voice Search: No match for "${searchText}"`);
        res.status(404).json({ error: "No matching Ayah found" });
      }
    } catch (error: any) {
      console.error("Error searching Ayah:", error.message);
      res.status(500).json({ error: "Failed to search Ayah" });
    }
  });

  // List curated topics available for topic search
  app.get("/api/search/topics", (_req, res) => {
    res.json({
      topics: SEARCH_TOPICS.map((t) => ({ id: t.id, label: t.label })),
    });
  });

  // Full-Quran search across Arabic text, English/Urdu translations, words and topics.
  // Returns ALL ranked matches (not just the best one).
  app.post("/api/search", async (req, res) => {
    try {
      const { query, types, limit } = req.body || {};

      if (!query || typeof query !== "string" || query.trim().length < 2) {
        return res.status(400).json({ error: "Search query must be at least 2 characters" });
      }

      const selected: string[] = Array.isArray(types) && types.length
        ? types
        : ["arabic", "translation", "word", "topic"];
      const maxResults = Math.min(Math.max(parseInt(limit) || 50, 1), 200);

      const corpus = await buildSearchIndex();

      const rawQuery = query.trim();
      const nqAr = normalizeArabicForSearch(rawQuery);
      const nqEn = normalizeLatinForSearch(rawQuery);
      const arWords = nqAr.split(/\s+/).filter((w) => w.length > 1);
      const enWords = nqEn.split(/\s+/).filter((w) => w.length > 1);

      // Topic expansion: figure out which curated topics the query refers to.
      const topicMatches: { label: string; words: string[] }[] = [];
      if (selected.includes("topic")) {
        for (const t of SEARCH_TOPICS) {
          const hit =
            nqEn === t.id ||
            nqEn.includes(t.id) ||
            t.label.toLowerCase().includes(nqEn) ||
            t.keywords.some((k) => nqEn.includes(k));
          if (hit) topicMatches.push({ label: t.label, words: [t.id, ...t.keywords] });
        }
      }

      const searchArabic = selected.includes("arabic") || selected.includes("word");
      const wordOnly = selected.includes("word") && !selected.includes("arabic");

      const results: any[] = [];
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

        if (selected.includes("translation")) {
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
      const sliced = results.slice(0, maxResults);

      res.json({
        query: rawQuery,
        total: results.length,
        count: sliced.length,
        results: sliced,
      });
    } catch (error: any) {
      console.error("Error searching Quran:", error?.message || error);
      res.status(500).json({ error: "Search failed" });
    }
  });

  // Get Hadiths from a collection
  app.get("/api/hadiths/:collection", async (req, res) => {
    try {
      const { collection } = req.params;
      const { search, page = 1 } = req.query;

      // Validate collection
      const validCollections = ['bukhari', 'muslim', 'abudawud', 'tirmidhi', 'ibnmajah', 'nasai', 'malik'];
      if (!validCollections.includes(collection)) {
        return res.status(400).json({ 
          error: "Invalid collection. Must be one of: bukhari, muslim, abudawud, tirmidhi, ibnmajah, nasai, malik" 
        });
      }

      const pageNum = parseInt(page as string) || 1;
      const pageSize = 20;
      
      const cacheKey = `hadiths-v2-${collection}-${pageNum}-${search || ''}`;
      const cached = getFromCache(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      // Use fawazahmed0 Hadith API (CDN-hosted, no auth required)
      // https://github.com/fawazahmed0/hadith-api
      const HADITH_CDN = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1';
      const editionName = `eng-${collection}`; // English editions
      const url = `${HADITH_CDN}/editions/${editionName}.json`;
      
      const response = await axios.get(url, { timeout: 15000 });

      if (response.data && response.data.hadiths) {
        let allHadiths = response.data.hadiths;
        
        // Apply search filter if provided
        if (search && typeof search === 'string') {
          const searchLower = search.toLowerCase();
          allHadiths = allHadiths.filter((h: any) => 
            h.text?.toLowerCase().includes(searchLower) ||
            h.arabicnumber?.toString().includes(search) ||
            h.hadithnumber?.toString().includes(search)
          );
        }

        // Paginate results
        const start = (pageNum - 1) * pageSize;
        const end = start + pageSize;
        const paginatedHadiths = allHadiths.slice(start, end);

        const result = {
          collection: collection,
          hadiths: paginatedHadiths.map((h: any) => ({
            number: h.hadithnumber || h.arabicnumber,
            arabicText: '', // API doesn't provide Arabic in English edition
            englishText: h.text || '',
            hadithNumber: (h.hadithnumber || h.arabicnumber || '').toString(),
            narrator: '',
            book: collection,
            collection: collection,
            urduText: '', // Not available in English edition
            reference: `${collection.charAt(0).toUpperCase() + collection.slice(1)} ${h.hadithnumber || h.arabicnumber || ''}`,
            // Serialize grades: if array has objects, map to readable strings; if empty, undefined
            grade: h.grades && h.grades.length > 0 
              ? h.grades.map((g: any) => typeof g === 'object' ? `${g.name || ''}: ${g.grade || ''}`.trim() : String(g)).join(', ')
              : undefined
          })),
          page: pageNum,
          pageSize: pageSize,
          hasMore: end < allHadiths.length,
          total: allHadiths.length
        };

        // Cache for longer (data is static on CDN)
        setCache(cacheKey, result);
        res.json(result);
      } else {
        res.status(500).json({ error: "Failed to fetch hadiths" });
      }
    } catch (error: any) {
      console.error("Error fetching hadiths:", error.message);
      if (error.response?.status === 404) {
        res.status(404).json({ error: "Hadith collection not found. Try: bukhari, muslim, abudawud, tirmidhi, ibnmajah" });
      } else if (error.code === 'ECONNABORTED') {
        res.status(504).json({ error: "Request timeout - please try again" });
      } else {
        res.status(500).json({ error: "Failed to load hadiths. Please try again." });
      }
    }
  });

  // ============================================================================
  // User Session & Bookmarks API
  // ============================================================================

  // Get or create user by session ID
  app.post("/api/user/session", async (req, res) => {
    try {
      const { sessionId } = req.body;

      if (!sessionId || typeof sessionId !== 'string' || sessionId.length === 0) {
        return res.status(400).json({ error: "Session ID is required" });
      }

      // Try to find existing user
      let user = await storage.getUserBySessionId(sessionId);

      // Create new user if doesn't exist
      if (!user) {
        user = await storage.createUser({ sessionId });
      }

      res.json(user);
    } catch (error: any) {
      console.error("Error managing user session:", error.message);
      res.status(500).json({ error: "Failed to manage user session" });
    }
  });

  // Get all bookmarks for a user
  app.get("/api/bookmarks/:userId", async (req, res) => {
    try {
      const userId = parseInt(req.params.userId);
      
      if (isNaN(userId)) {
        return res.status(400).json({ error: "Invalid user ID" });
      }

      const bookmarks = await storage.getBookmarks(userId);
      res.json(bookmarks);
    } catch (error: any) {
      console.error("Error fetching bookmarks:", error.message);
      res.status(500).json({ error: "Failed to fetch bookmarks" });
    }
  });

  // Create a new bookmark
  app.post("/api/bookmarks", async (req, res) => {
    try {
      const parsed = insertBookmarkSchema.safeParse(req.body);
      
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid bookmark data", details: parsed.error.errors });
      }

      const { userId, surahNumber, ayahNumber } = parsed.data;

      // Check if bookmark already exists
      const exists = await storage.checkBookmarkExists(userId, surahNumber, ayahNumber);
      if (exists) {
        return res.status(409).json({ error: "Bookmark already exists" });
      }

      const bookmark = await storage.createBookmark(parsed.data);
      res.status(201).json(bookmark);
    } catch (error: any) {
      console.error("Error creating bookmark:", error.message);
      res.status(500).json({ error: "Failed to create bookmark" });
    }
  });

  // Delete a bookmark
  app.delete("/api/bookmarks/:bookmarkId/:userId", async (req, res) => {
    try {
      const bookmarkId = parseInt(req.params.bookmarkId);
      const userId = parseInt(req.params.userId);

      if (isNaN(bookmarkId) || isNaN(userId)) {
        return res.status(400).json({ error: "Invalid bookmark ID or user ID" });
      }

      await storage.deleteBookmark(bookmarkId, userId);
      res.status(204).send();
    } catch (error: any) {
      console.error("Error deleting bookmark:", error.message);
      res.status(500).json({ error: "Failed to delete bookmark" });
    }
  });

  // Get all books
  app.get("/api/books", async (req, res) => {
    try {
      const books = await storage.getAllBooks();
      res.json(books);
    } catch (error: any) {
      console.error("Error fetching books:", error.message);
      res.status(500).json({ error: "Failed to fetch books" });
    }
  });

  // Stream remote PDFs via proxy to enable inline viewing
  app.get("/api/pdf-view", async (req, res) => {
    try {
      const u = (req.query.u as string) || "";
      if (!u || typeof u !== "string") {
        return res.status(400).json({ error: "Missing PDF url" });
      }
      const url = decodeURIComponent(u);
      if (!/^https?:\/\//i.test(url)) {
        return res.status(400).json({ error: "Invalid PDF url" });
      }

      const response = await axios.get(url, {
        responseType: "arraybuffer",
        timeout: 15000,
        // Some servers require headers; keep minimal
        headers: {
          Accept: "application/pdf,application/octet-stream;q=0.9,*/*;q=0.8",
          "User-Agent": "QuranReaderPro/1.0",
        },
      });

      const contentType = response.headers["content-type"] || "application/pdf";
      const filename = (url.split("/").pop() || "document.pdf").split("?")[0];
      res.setHeader("Content-Type", contentType);
      res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(Buffer.from(response.data));
    } catch (error: any) {
      console.error("Error proxying PDF:", error.message);
      if (error.code === "ECONNABORTED") {
        return res.status(504).json({ error: "PDF fetch timeout" });
      }
      const status = error.response?.status || 500;
      return res.status(status).json({ error: "Failed to load PDF" });
    }
  });

  const httpServer = createServer(app);

  // ============================================================================
  // Lectures & Live Q&A (In-memory stub)
  // ============================================================================
  const lectures: Array<{ id: string; title: string; description: string; speaker: string; videoUrl: string; tags?: string[]; }> = [
    {
      id: "lec-1",
      title: "Introduction to Tafseer",
      description: "Foundations of Quranic exegesis and methodology.",
      speaker: "Dr. Ahmad",
      videoUrl: "https://www.youtube.com/embed/yiCkJ6V1uS0",
      tags: ["Quran", "Tafseer"],
    },
    {
      id: "lec-2",
      title: "Seerah: Early Years",
      description: "Key events from the early life of the Prophet ﷺ.",
      speaker: "Ustadha Maryam",
      videoUrl: "https://www.youtube.com/embed/1KJ9mVQhQqE",
      tags: ["Seerah", "History"],
    },
    {
      id: "lec-3",
      title: "Fiqh of Worship",
      description: "Understanding Salah, Zakat, and fasting.",
      speaker: "Shaykh Ali",
      videoUrl: "https://www.youtube.com/embed/2L2lnxIcNmo",
      tags: ["Fiqh", "Worship"],
    },
  ];

  app.get("/api/lectures", async (_req, res) => {
    try {
      res.json(lectures);
    } catch (error: any) {
      res.status(500).json({ error: "Failed to fetch lectures" });
    }
  });

  app.get("/api/qna/sessions", async (_req, res) => {
    try {
      const sessions = await storage.getQnaSessions();
      if (sessions.length === 0) {
        const now = Date.now();
        const fallback = [
          { id: 1, topic: "Quranic Studies Q&A", startsAt: new Date(now + 3600_000), endsAt: new Date(now + 7200_000), status: "upcoming" },
          { id: 2, topic: "Hadith Authentication", startsAt: new Date(now - 1800_000), endsAt: new Date(now + 1800_000), status: "live" },
        ];
        return res.json(fallback.map(s => ({ ...s, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString() })));
      }
      res.json(sessions);
    } catch (error: any) {
      res.status(500).json({ error: "Failed to fetch Q&A sessions" });
    }
  });

  app.get("/api/qna/questions/:sessionId", async (req, res) => {
    try {
      const { sessionId } = req.params;
      const sid = parseInt(sessionId);
      if (isNaN(sid)) return res.status(400).json({ error: "Invalid sessionId" });
      const list = await storage.listQnaQuestions(sid);
      res.json(list);
    } catch (error: any) {
      res.status(500).json({ error: "Failed to fetch questions" });
    }
  });

  app.post("/api/qna/questions", async (req, res) => {
    try {
      const { sessionId, name, question } = req.body || {};
      const sid = parseInt(sessionId);
      if (isNaN(sid)) return res.status(400).json({ error: "Invalid sessionId" });
      if (!question || typeof question !== "string" || question.trim().length < 3) {
        return res.status(400).json({ error: "question too short" });
      }
      const row = await storage.createQnaQuestion({ sessionId: sid, name: typeof name === "string" && name ? name : "Guest", question: question.trim() });
      res.status(201).json(row);
    } catch (error: any) {
      res.status(500).json({ error: "Failed to submit question" });
    }
  });

  app.post("/api/qna/moderate/:questionId", async (req, res) => {
    try {
      const id = parseInt(req.params.questionId);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid questionId" });
      const { answered, hidden, answer } = req.body || {};
      const fields: any = {};
      if (typeof answered === "boolean") fields.answered = answered;
      if (typeof hidden === "boolean") fields.hidden = hidden;
      if (typeof answer === "string") fields.answer = answer;
      const row = await storage.moderateQnaQuestion(id, fields);
      if (!row) return res.status(404).json({ error: "Question not found" });
      res.json(row);
    } catch (error: any) {
      res.status(500).json({ error: "Failed to moderate question" });
    }
  });
  
  // ============================================================================
  // Kids Learning API
  // ============================================================================

  // Recitation Attempts
  app.post("/api/kids/recitation", async (req, res) => {
    try {
      const data = insertRecitationAttemptSchema.parse(req.body);
      const attempt = await storage.createRecitationAttempt(data);

      // Update Daily Challenge if score is good
      if (data.score >= 70) {
        try {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          let challenge = await storage.getDailyChallenge(data.userId, today);
          
          if (!challenge) {
             challenge = await storage.updateDailyChallenge({
              userId: data.userId,
              date: today,
              tasks: JSON.stringify({ learnDua: false, readAyah: false, answerQuestion: false }),
              completed: false
            });
          }

          if (challenge && challenge.tasks) {
            const tasks = typeof challenge.tasks === 'string' ? JSON.parse(challenge.tasks) : challenge.tasks;
            if (!tasks.readAyah) {
              tasks.readAyah = true;
              await storage.updateDailyChallenge({
                userId: data.userId,
                date: today,
                tasks: JSON.stringify(tasks),
                completed: tasks.learnDua && tasks.readAyah && tasks.answerQuestion
              });
            }
          }
        } catch (err) {
          console.error("Failed to update daily challenge from recitation:", err);
        }
      }

      res.status(201).json(attempt);
    } catch (error: any) {
      console.error("Error creating recitation attempt:", error);
      res.status(400).json({ error: error.message || "Invalid input" });
    }
  });

  app.get("/api/kids/recitation/:userId/:surahNumber?", async (req, res) => {
    try {
      const userId = parseInt(req.params.userId);
      if (isNaN(userId)) return res.status(400).json({ error: "Invalid user ID" });
      const surahNumber = req.params.surahNumber ? parseInt(req.params.surahNumber) : undefined;
      const attempts = await storage.getRecitationAttempts(userId, surahNumber);
      res.json(attempts);
    } catch (error: any) {
      res.status(500).json({ error: "Failed to fetch recitation attempts" });
    }
  });

  // User Progress
  app.get("/api/kids/progress/:userId", async (req, res) => {
    try {
      const userId = parseInt(req.params.userId);
      if (isNaN(userId)) return res.status(400).json({ error: "Invalid user ID" });
      const progress = await storage.getUserProgress(userId);
      if (!progress) {
        // Return default empty progress
        return res.json({
          userId,
          totalPoints: 0,
          stars: 0,
          streakDays: 0,
          badges: [],
          surahsCompleted: [],
          lastPracticeDate: null
        });
      }
      res.json(progress);
    } catch (error: any) {
      res.status(500).json({ error: "Failed to fetch user progress" });
    }
  });

  app.post("/api/kids/progress", async (req, res) => {
    try {
      const data = insertUserProgressSchema.parse(req.body);
      const progress = await storage.updateUserProgress(data);
      res.json(progress);
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Invalid input" });
    }
  });

  // Quiz Results
  app.post("/api/kids/quiz", async (req, res) => {
    try {
      const data = insertQuizResultSchema.parse(req.body);
      const result = await storage.createQuizResult(data);

      // Update Daily Challenge if score is good
      if (data.score >= 50) {
        try {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          let challenge = await storage.getDailyChallenge(data.userId, today);
          
          if (!challenge) {
             challenge = await storage.updateDailyChallenge({
              userId: data.userId,
              date: today,
              tasks: JSON.stringify({ learnDua: false, readAyah: false, answerQuestion: false }),
              completed: false
            });
          }

          if (challenge && challenge.tasks) {
            const tasks = typeof challenge.tasks === 'string' ? JSON.parse(challenge.tasks) : challenge.tasks;
            if (!tasks.answerQuestion) {
              tasks.answerQuestion = true;
              await storage.updateDailyChallenge({
                userId: data.userId,
                date: today,
                tasks: JSON.stringify(tasks),
                completed: tasks.learnDua && tasks.readAyah && tasks.answerQuestion
              });
            }
          }
        } catch (err) {
          console.error("Failed to update daily challenge from quiz:", err);
        }
      }

      res.status(201).json(result);
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Invalid input" });
    }
  });

  app.get("/api/kids/quiz/:userId", async (req, res) => {
    try {
      const userId = parseInt(req.params.userId);
      if (isNaN(userId)) return res.status(400).json({ error: "Invalid user ID" });
      const results = await storage.getQuizResults(userId);
      res.json(results);
    } catch (error: any) {
      res.status(500).json({ error: "Failed to fetch quiz results" });
    }
  });

  // Daily Challenges
  app.get("/api/kids/daily-challenge/:userId", async (req, res) => {
    try {
      const userId = parseInt(req.params.userId);
      if (isNaN(userId)) return res.status(400).json({ error: "Invalid user ID" });
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const challenge = await storage.getDailyChallenge(userId, today);
      if (!challenge) {
        // Create new daily challenge
        const newChallenge = await storage.updateDailyChallenge({
          userId,
          date: today,
          tasks: JSON.stringify({ learnDua: false, readAyah: false, answerQuestion: false }),
          completed: false
        });
        return res.json(newChallenge);
      }
      res.json(challenge);
    } catch (error: any) {
      res.status(500).json({ error: "Failed to fetch daily challenge" });
    }
  });

  app.post("/api/kids/daily-challenge", async (req, res) => {
    try {
      const data = insertDailyChallengeSchema.parse(req.body);
      // Ensure date is properly formatted as date object from JSON string if needed, 
      // but zod should handle it if passed correctly.
      // Override date to ensure it's recorded for the sent date or today
      const challenge = await storage.updateDailyChallenge(data);
      res.json(challenge);
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Invalid input" });
    }
  });
  
  // Leaderboard
  app.get("/api/kids/leaderboard", async (req, res) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 10;
      const data = await storage.getLeaderboard(limit);
      
      // Transform for frontend
      const leaderboard = data.map((entry, index) => ({
        id: entry.user.id,
        name: entry.user.displayName || `Student ${entry.user.id}`,
        points: entry.progress.totalPoints,
        avatar: (entry.user.displayName || `S${entry.user.id}`).substring(0, 2).toUpperCase(),
        rank: index + 1
      }));
      
      res.json(leaderboard);
    } catch (error: any) {
      console.error("Error fetching leaderboard:", error);
      res.status(500).json({ error: "Failed to fetch leaderboard" });
    }
  });

  // User Profile (Update Name)
  app.patch("/api/user/:userId", async (req, res) => {
    try {
      const userId = parseInt(req.params.userId);
      if (isNaN(userId)) return res.status(400).json({ error: "Invalid user ID" });
      
      const { displayName } = req.body;
      if (!displayName || typeof displayName !== 'string') {
        return res.status(400).json({ error: "Display name is required" });
      }

      const user = await storage.updateUser(userId, { displayName });
      res.json(user);
    } catch (error: any) {
      console.error("Error updating user:", error);
      res.status(500).json({ error: "Failed to update user" });
    }
  });

  // ============================================================================
  // Adult Learning Center API
  // ============================================================================

  type LearningTaskKey = "completeAyah" | "vocab" | "tajweed";

  const learningDayKey = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const shiftDay = (d: Date, delta: number) => {
    const copy = new Date(d);
    copy.setDate(copy.getDate() + delta);
    return copy;
  };

  const parseJsonStringArray = (value: string | null | undefined): string[] => {
    if (!value) return [];
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  };

  const computeBadges = (stats: {
    rounds: number;
    wordsReviewed: number;
    tajweedPerfect: number;
    streakDays: number;
    totalPoints: number;
  }): string[] => {
    const badges: string[] = [];
    if (stats.rounds >= 1) badges.push("first-step");
    if (stats.rounds >= 10) badges.push("ayah-explorer");
    if (stats.wordsReviewed >= 25) badges.push("word-collector");
    if (stats.tajweedPerfect >= 1) badges.push("tajweed-master");
    if (stats.streakDays >= 7) badges.push("week-warrior");
    if (stats.totalPoints >= 500) badges.push("point-master");
    return badges;
  };

  // Records a learning action: bumps points, advances the daily streak, ticks the
  // matching daily-challenge task and re-evaluates achievements.
  const recordLearningActivity = async (
    userId: number,
    opts: { points?: number; task?: LearningTaskKey }
  ) => {
    const now = new Date();
    const today = learningDayKey(now);
    const existing = await storage.getLearningProgress(userId);

    let streakDays = existing?.streakDays ?? 0;
    if (existing?.lastActiveDay !== today) {
      const yesterday = learningDayKey(shiftDay(now, -1));
      streakDays = existing?.lastActiveDay === yesterday ? streakDays + 1 : 1;
    }

    let tasks: Record<string, boolean> = {};
    if (existing?.taskDay === today && existing.tasks) {
      try {
        tasks = JSON.parse(existing.tasks) || {};
      } catch {
        tasks = {};
      }
    }
    if (opts.task) tasks[opts.task] = true;

    const totalPoints = (existing?.totalPoints ?? 0) + (opts.points ?? 0);
    const previousBadges = parseJsonStringArray(existing?.badges);

    const base = {
      userId,
      totalPoints,
      streakDays,
      lastActiveDay: today,
      taskDay: today,
      tasks: JSON.stringify(tasks),
    };
    await storage.upsertLearningProgress({ ...base, badges: JSON.stringify(previousBadges) });

    const [results, vocab] = await Promise.all([
      storage.getQuizResults(userId),
      storage.getVocabProgress(userId),
    ]);
    const wordsReviewed = vocab.reduce((sum, v) => sum + (v.reviewedCount || 0), 0);
    const tajweedPerfect = results.filter(
      (r) => r.quizTopic === "tajweed" && r.totalQuestions > 0 && r.score >= r.totalQuestions
    ).length;
    const badges = computeBadges({
      rounds: results.length,
      wordsReviewed,
      tajweedPerfect,
      streakDays,
      totalPoints,
    });

    await storage.upsertLearningProgress({ ...base, badges: JSON.stringify(badges) });

    return {
      totalPoints,
      streakDays,
      tasks,
      badges,
      newBadges: badges.filter((b) => !previousBadges.includes(b)),
    };
  };

  const buildLearningSummary = async (userId: number) => {
    const [progress, results, vocab] = await Promise.all([
      storage.getLearningProgress(userId),
      storage.getQuizResults(userId),
      storage.getVocabProgress(userId),
    ]);

    const today = learningDayKey(new Date());
    let storedTasks: Record<string, boolean> = {};
    if (progress?.taskDay === today && progress.tasks) {
      try {
        storedTasks = JSON.parse(progress.tasks) || {};
      } catch {
        storedTasks = {};
      }
    }

    const wordsReviewed = vocab.reduce((sum, v) => sum + (v.reviewedCount || 0), 0);
    const now = Date.now();
    const wordsDue = vocab.filter((v) => !v.dueAt || new Date(v.dueAt).getTime() <= now).length;
    const tajweedPerfect = results.filter(
      (r) => r.quizTopic === "tajweed" && r.totalQuestions > 0 && r.score >= r.totalQuestions
    ).length;

    const totalPoints = progress?.totalPoints ?? 0;
    const streakDays = progress?.streakDays ?? 0;
    const badges = computeBadges({
      rounds: results.length,
      wordsReviewed,
      tajweedPerfect,
      streakDays,
      totalPoints,
    });

    return {
      userId,
      totalPoints,
      streakDays,
      badges,
      today: {
        day: today,
        completeAyah: !!storedTasks.completeAyah,
        vocab: !!storedTasks.vocab,
        tajweed: !!storedTasks.tajweed,
      },
      stats: {
        rounds: results.length,
        wordsReviewed,
        wordsTracked: vocab.length,
        wordsDue,
        bestScore: results.reduce(
          (best, r) =>
            Math.max(best, r.totalQuestions > 0 ? Math.round((r.score / r.totalQuestions) * 100) : 0),
          0
        ),
      },
      vocab,
      recent: results.slice(0, 5).map((r) => ({
        id: r.id,
        quizTopic: r.quizTopic,
        score: r.score,
        totalQuestions: r.totalQuestions,
        date: r.date,
      })),
    };
  };

  app.get("/api/learning/summary/:userId", async (req, res) => {
    try {
      const userId = parseInt(req.params.userId);
      if (isNaN(userId)) return res.status(400).json({ error: "Invalid user ID" });
      res.json(await buildLearningSummary(userId));
    } catch (error: any) {
      console.error("Error building learning summary:", error.message);
      res.status(500).json({ error: "Failed to load learning summary" });
    }
  });

  // Save a quiz/drill result (Complete-the-Ayah or Tajweed trainer).
  app.post("/api/learning/result", async (req, res) => {
    try {
      const parsed = insertQuizResultSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid result data", details: parsed.error.errors });
      }
      const data = parsed.data;
      const result = await storage.createQuizResult(data);
      const activity = await recordLearningActivity(data.userId, {
        points: Math.max(0, data.score),
        task: data.quizTopic === "tajweed" ? "tajweed" : "completeAyah",
      });
      const summary = await buildLearningSummary(data.userId);
      res.status(201).json({ result, activity, summary });
    } catch (error: any) {
      console.error("Error saving learning result:", error.message);
      res.status(400).json({ error: error.message || "Invalid input" });
    }
  });

  app.get("/api/learning/results/:userId", async (req, res) => {
    try {
      const userId = parseInt(req.params.userId);
      if (isNaN(userId)) return res.status(400).json({ error: "Invalid user ID" });
      res.json(await storage.getQuizResults(userId));
    } catch (error: any) {
      res.status(500).json({ error: "Failed to fetch learning results" });
    }
  });

  app.get("/api/learning/vocab/:userId", async (req, res) => {
    try {
      const userId = parseInt(req.params.userId);
      if (isNaN(userId)) return res.status(400).json({ error: "Invalid user ID" });
      res.json(await storage.getVocabProgress(userId));
    } catch (error: any) {
      res.status(500).json({ error: "Failed to fetch vocabulary progress" });
    }
  });

  // Record a spaced-repetition review for one vocabulary word.
  app.post("/api/learning/vocab", async (req, res) => {
    try {
      const grade = req.body?.grade as string | undefined;
      if (!grade || !["again", "hard", "good", "easy"].includes(grade)) {
        return res.status(400).json({ error: "grade must be one of again|hard|good|easy" });
      }

      const parsed = insertVocabProgressSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid vocabulary data", details: parsed.error.errors });
      }
      const data = parsed.data;

      const existingRows = await storage.getVocabProgress(data.userId);
      const existing = existingRows.find((v) => v.wordId === data.wordId);

      let repetitions = existing?.repetitions ?? 0;
      let intervalDays = existing?.intervalDays ?? 0;
      let lapses = existing?.lapses ?? 0;
      const reviewedCount = (existing?.reviewedCount ?? 0) + 1;

      const now = new Date();
      const DAY_MS = 86_400_000;
      let dueAt = now;
      switch (grade) {
        case "again":
          lapses += 1;
          repetitions = 0;
          intervalDays = 0;
          dueAt = new Date(now.getTime() + 60_000);
          break;
        case "hard":
          repetitions += 1;
          intervalDays = Math.max(1, Math.round((intervalDays || 1) * 1.5));
          dueAt = new Date(now.getTime() + intervalDays * DAY_MS);
          break;
        case "good":
          repetitions += 1;
          intervalDays = intervalDays <= 0 ? 1 : intervalDays === 1 ? 3 : Math.round(intervalDays * 2);
          dueAt = new Date(now.getTime() + intervalDays * DAY_MS);
          break;
        case "easy":
          repetitions += 1;
          intervalDays = intervalDays <= 0 ? 2 : Math.max(intervalDays + 1, Math.round(intervalDays * 2.5));
          dueAt = new Date(now.getTime() + intervalDays * DAY_MS);
          break;
      }

      const row = await storage.upsertVocabProgress({
        userId: data.userId,
        wordId: data.wordId,
        arabic: data.arabic,
        transliteration: data.transliteration,
        meaning: data.meaning,
        repetitions,
        intervalDays,
        lapses,
        reviewedCount,
        dueAt,
      });

      const activity = await recordLearningActivity(data.userId, { points: 2, task: "vocab" });
      const summary = await buildLearningSummary(data.userId);
      res.json({ vocab: row, activity, summary });
    } catch (error: any) {
      console.error("Error saving vocabulary review:", error.message);
      res.status(400).json({ error: error.message || "Invalid input" });
    }
  });

  // AI Q&A assistant backed by the public Quran/Hadith content APIs.
  registerAssistantRoutes(app);

  // Pre-load Quran data in background for instant voice search.
  // Skipped on Vercel: serverless instances are short-lived, so pre-loading
  // all 114 surahs on every cold start only slows requests down.
  if (!process.env.VERCEL) {
    preloadQuranData().catch(err => {
      console.error("Failed to pre-load Quran data:", err);
    });
  }
  
  return httpServer;
}
