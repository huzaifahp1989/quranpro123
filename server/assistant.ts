import type { Express } from "express";
import OpenAI from "openai";
import type { ChatCompletionMessageParam, ChatCompletionTool } from "openai/resources/chat/completions";
import axios from "axios";
import { IslamicContentSdk } from "islamic-content-sdk";

// AI Q&A assistant for the Quran reader.
//
// Content tools are backed by the official Islamic Content SDK
// (islamic-content-sdk), which wraps HadeethEnc (hadith) and QuranEnc
// (translations + per-ayah audio) as a plain library — no MCP subprocess, so it
// runs on Vercel serverless. Quran keyword search has no SDK equivalent, so
// `search_quran` / `get_ayah` use the same alquran.cloud API the reader uses
// (Arabic + English + Urdu, per ayah).
//
// The model is only ever asked to answer from tool output, so replies cite real
// verse and hadith references instead of inventing them.

const sdk = new IslamicContentSdk();

const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";
const HADITH_LANGUAGE = "en";
const ARTICLE_LANGUAGE = "en";

// Bayan al-Islam (byenah.com) and Risalat al-Haramain (risala.prh.gov.sa) are
// Arabic-first sites. Their APIs take the *site* language in the path but do not
// filter content by language, so results are filtered to English in code, and
// these tools honestly return nothing when no English content matches.
const BAYAN_SITE_URL = "https://byenah.com";
const RISALA_SITE_URL = "https://risala.prh.gov.sa";

const DEFAULT_MODEL = "gpt-4o-mini";
const MAX_HISTORY = 12;
const MAX_MESSAGE_CHARS = 4000;
const MAX_TOOL_ROUNDS = 5;
const MAX_TOOL_CALLS = 10;

let client: OpenAI | null = null;

function getClient(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  if (!client) client = new OpenAI({ apiKey });
  return client;
}

function resolveModel(): string {
  return process.env.OPENAI_MODEL || DEFAULT_MODEL;
}

// ---------------------------------------------------------------------------
// Tool result shapes
// ---------------------------------------------------------------------------

interface Citation {
  type: "quran" | "hadith" | "article";
  label: string;
  href: string;
}

interface ToolOutcome {
  content: unknown;
  citations: Citation[];
}

function quranCitation(surah: number, ayah: number, surahName?: string): Citation {
  const name = surahName ? `${surahName} ` : "";
  return { type: "quran", label: `${name}${surah}:${ayah}`, href: `/read?surah=${surah}&ayah=${ayah}` };
}

// ---------------------------------------------------------------------------
// Tool implementations
// ---------------------------------------------------------------------------

async function searchQuran(query: string, limit = 8): Promise<ToolOutcome> {
  const isArabic = /[\u0600-\u06FF]/.test(query);
  const edition = isArabic ? "quran-uthmani" : "en.sahih";
  const { data } = await axios.get(
    `${ALQURAN_CLOUD_API}/search/${encodeURIComponent(query)}/all/${edition}`,
    { timeout: 15000 }
  );
  const matches: any[] = data?.data?.matches ?? [];
  const results = matches.slice(0, limit).map((m) => {
    const surah = m.surah?.number;
    const ayah = m.numberInSurah;
    return {
      surah,
      surahName: m.surah?.englishName,
      ayah,
      reference: `${m.surah?.englishName} ${surah}:${ayah}`,
      text: m.text,
    };
  });
  const citations = results
    .filter((r) => typeof r.surah === "number" && typeof r.ayah === "number")
    .map((r) => quranCitation(r.surah, r.ayah, r.surahName));
  return { content: { query, results }, citations };
}

async function getAyah(surah: number, ayah: number): Promise<ToolOutcome> {
  const { data } = await axios.get(
    `${ALQURAN_CLOUD_API}/ayah/${surah}:${ayah}/editions/quran-uthmani,en.sahih,ur.jalandhry`,
    { timeout: 15000 }
  );
  const list: any[] = data?.data ?? [];
  const byEdition = (id: string) => list.find((d) => d.edition?.identifier === id)?.text ?? "";
  const surahName = list[0]?.surah?.englishName;
  return {
    content: {
      surah,
      ayah,
      surahName,
      arabic: byEdition("quran-uthmani"),
      english: byEdition("en.sahih"),
      urdu: byEdition("ur.jalandhry"),
    },
    citations: [quranCitation(surah, ayah, surahName)],
  };
}

async function listQuranTranslations(language?: string): Promise<ToolOutcome> {
  const raw: any = await sdk.quranenc.translationList(language ? { language } : {});
  const list: any[] = Array.isArray(raw) ? raw : raw?.translations ?? [];
  const translations = list.map((t) => ({
    key: t.key,
    language: t.language_iso_code,
    title: t.title,
    hasAudio: Boolean(t.audio_path),
  }));
  return { content: { translations }, citations: [] };
}

async function getAyahTranslation(translationKey: string, surah: number, ayah: number): Promise<ToolOutcome> {
  const raw: any = await sdk.quranenc.translationAya(translationKey, surah, ayah);
  const row = Array.isArray(raw?.result) ? raw.result[0] : raw?.result ?? raw;
  return {
    content: {
      translationKey,
      surah,
      ayah,
      arabic: row?.arabic_text,
      translation: row?.translation,
      footnotes: row?.footnotes,
    },
    citations: [quranCitation(surah, ayah)],
  };
}

async function listHadithTopics(): Promise<ToolOutcome> {
  const raw: any = await sdk.hadeethenc.rootCategories(HADITH_LANGUAGE);
  const roots: any[] = Array.isArray(raw) ? raw : raw?.data ?? [];
  const topics = roots.map((c) => ({
    id: String(c.id),
    title: c.title,
    count: Number(c.hadeeths_count) || 0,
  }));
  return { content: { topics }, citations: [] };
}

async function searchHadith(query: string, limit = 6): Promise<ToolOutcome> {
  const rawCategories: any = await sdk.hadeethenc.categories(HADITH_LANGUAGE);
  const categories: any[] = Array.isArray(rawCategories) ? rawCategories : rawCategories?.data ?? [];
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);

  const scored = categories
    .map((c) => {
      const title = String(c.title).toLowerCase();
      const score = terms.reduce((n, w) => n + (title.includes(w) ? 1 : 0), 0);
      return { c, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const results: { id: string; title: string; category: string }[] = [];
  const citations: Citation[] = [];
  for (const { c } of scored.slice(0, 3)) {
    try {
      const rawList: any = await sdk.hadeethenc.hadithsList({
        language: HADITH_LANGUAGE,
        categoryId: Number(c.id),
        page: 1,
        perPage: 5,
      });
      const items: any[] = Array.isArray(rawList) ? rawList : rawList?.data ?? [];
      for (const h of items) {
        results.push({ id: String(h.id), title: h.title, category: String(c.title) });
        citations.push({ type: "hadith", label: `Hadith #${h.id}`, href: "/hadith" });
        if (results.length >= limit) break;
      }
    } catch {
      // Skip a category that fails to load and continue with the others.
    }
    if (results.length >= limit) break;
  }
  return { content: { query, results }, citations };
}

async function getHadith(id: string): Promise<ToolOutcome> {
  const data: any = await sdk.hadeethenc.hadithDetails({ id: Number(id), language: HADITH_LANGUAGE });
  return {
    content: {
      id: String(data?.id ?? id),
      title: data?.title,
      arabic: data?.hadeeth_ar,
      translation: data?.hadeeth,
      grade: data?.grade,
      attribution: data?.attribution,
      explanation: data?.explanation,
      hints: data?.hints ?? [],
      categories: data?.categories ?? [],
    },
    citations: [{ type: "hadith", label: `Hadith #${data?.id ?? id}`, href: "/hadith" }],
  };
}

// ---------------------------------------------------------------------------
// Articles (Bayan al-Islam / Risalat al-Haramain)
// ---------------------------------------------------------------------------

function contentKind(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  const name = (value as any)?.name;
  return typeof name === "string" ? name : undefined;
}

function articleTerms(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);
}

function toArticle(source: string, x: any) {
  return {
    id: String(x?.id ?? ""),
    title: String(x?.name ?? "").trim(),
    type: contentKind(x?.content_type),
    description: String(x?.description ?? "").trim(),
    source,
  };
}

async function searchBayanArticles(query: string, limit = 6): Promise<ToolOutcome> {
  const [searchRaw, recentRaw] = await Promise.all([
    sdk.bayanAlIslam.nameSearch(query, ARTICLE_LANGUAGE).catch(() => null),
    sdk.bayanAlIslam
      .recentContents({ lang: ARTICLE_LANGUAGE, init: true, language: ARTICLE_LANGUAGE })
      .catch(() => null),
  ]);
  const collect = (raw: any): any[] => (Array.isArray(raw) ? raw : raw?.data ?? []);
  const english = [...collect(searchRaw), ...collect(recentRaw)].filter(
    (x) => x?.language_abr === ARTICLE_LANGUAGE
  );

  const byId = new Map<string, any>();
  for (const x of english) {
    const id = String(x?.id ?? "");
    if (id && !byId.has(id)) byId.set(id, x);
  }

  const terms = articleTerms(query);
  const scored = Array.from(byId.values())
    .map((x) => {
      const hay = `${x.name ?? ""} ${x.description ?? ""}`.toLowerCase();
      const score = terms.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0);
      return { x, score };
    })
    .sort((a, b) => b.score - a.score);

  const matched = scored.filter((s) => s.score > 0);
  const results = (matched.length ? matched : scored)
    .slice(0, limit)
    .map(({ x }) => toArticle("Bayan al-Islam", x));

  return {
    content: { query, results },
    citations: results.map((r) => ({ type: "article", label: `Bayan al-Islam: ${r.title}`, href: BAYAN_SITE_URL })),
  };
}

async function searchRisalaArticles(query: string, limit = 6): Promise<ToolOutcome> {
  const raw: any = await sdk.risalatAlHaramain.contents.getContents({
    language: ARTICLE_LANGUAGE,
    lang: ARTICLE_LANGUAGE,
  });
  const items: any[] = Array.isArray(raw) ? raw : raw?.data ?? [];
  const english = items.filter((x) => x?.language_abr === ARTICLE_LANGUAGE);

  const terms = articleTerms(query);
  const scored = english
    .map((x) => {
      const hay = `${x.name ?? ""} ${x.description ?? ""}`.toLowerCase();
      const score = terms.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0);
      return { x, score };
    })
    .sort((a, b) => b.score - a.score);

  const matched = scored.filter((s) => s.score > 0);
  const results = (matched.length ? matched : scored)
    .slice(0, limit)
    .map(({ x }) => toArticle("Risalat al-Haramain", x));

  return {
    content: { query, results },
    citations: results.map((r) => ({
      type: "article",
      label: `Risalat al-Haramain: ${r.title}`,
      href: RISALA_SITE_URL,
    })),
  };
}

// ---------------------------------------------------------------------------
// Tool schemas exposed to the model
// ---------------------------------------------------------------------------

const TOOLS: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "search_quran",
      description:
        "Search the Quran by keyword. Use English keywords for translation search or Arabic text for original-text search. Returns matching ayahs with surah/ayah references.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Keyword or phrase to search for." },
          limit: { type: "integer", description: "Maximum number of matches (default 8)." },
        },
        required: ["query"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_ayah",
      description:
        "Fetch one specific ayah by surah and ayah number, returning the Arabic text plus English and Urdu translations.",
      parameters: {
        type: "object",
        properties: {
          surah: { type: "integer", description: "Surah number (1-114)." },
          ayah: { type: "integer", description: "Ayah number within the surah." },
        },
        required: ["surah", "ayah"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_quran_translations",
      description:
        "List the available Quran translation editions (QuranEnc) and their keys/languages. Use a key with get_ayah_translation.",
      parameters: {
        type: "object",
        properties: {
          language: { type: "string", description: "Optional language code to filter by, e.g. 'en', 'fr', 'ur'." },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_ayah_translation",
      description:
        "Fetch a single ayah in a specific QuranEnc translation edition (other than the default English/Urdu). Call list_quran_translations first to get a valid translationKey.",
      parameters: {
        type: "object",
        properties: {
          translationKey: { type: "string", description: "QuranEnc translation key, e.g. 'english_rwwad'." },
          surah: { type: "integer", description: "Surah number (1-114)." },
          ayah: { type: "integer", description: "Ayah number within the surah." },
        },
        required: ["translationKey", "surah", "ayah"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_hadith_topics",
      description: "List the top-level hadith topics available in the hadith library.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "search_hadith",
      description:
        "Find hadiths related to a topic or keyword. Returns hadith ids and titles; call get_hadith with an id to read the full text.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Topic or keyword, e.g. 'patience', 'intention', 'charity'." },
          limit: { type: "integer", description: "Maximum number of hadiths (default 6)." },
        },
        required: ["query"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_hadith",
      description: "Fetch a hadith by id: Arabic text, translation, grading, attribution, explanation and hints.",
      parameters: {
        type: "object",
        properties: { id: { type: "string", description: "Hadith id from search_hadith or list results." } },
        required: ["id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_bayan_articles",
      description:
        "Search Bayan al-Islam (byenah.com) for English articles, books and materials that explain Islam, for further reading on a topic. Returns titles and short descriptions only.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Topic or keyword, e.g. 'prayer', 'patience', 'monotheism'." },
          limit: { type: "integer", description: "Maximum number of results (default 6)." },
        },
        required: ["query"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_risala_articles",
      description:
        "Search Risalat al-Haramain (risala.prh.gov.sa) for English publications such as books and articles on a topic. Returns titles and short descriptions only.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Topic or keyword, e.g. 'fasting', 'creed', 'manners'." },
          limit: { type: "integer", description: "Maximum number of results (default 6)." },
        },
        required: ["query"],
        additionalProperties: false,
      },
    },
  },
];

async function runTool(name: string, args: Record<string, any>): Promise<ToolOutcome> {
  switch (name) {
    case "search_quran":
      return searchQuran(String(args.query ?? ""), Number(args.limit) || 8);
    case "get_ayah":
      return getAyah(Number(args.surah), Number(args.ayah));
    case "list_quran_translations":
      return listQuranTranslations(args.language ? String(args.language) : undefined);
    case "get_ayah_translation":
      return getAyahTranslation(String(args.translationKey ?? ""), Number(args.surah), Number(args.ayah));
    case "list_hadith_topics":
      return listHadithTopics();
    case "search_hadith":
      return searchHadith(String(args.query ?? ""), Number(args.limit) || 6);
    case "get_hadith":
      return getHadith(String(args.id ?? ""));
    case "search_bayan_articles":
      return searchBayanArticles(String(args.query ?? ""), Number(args.limit) || 6);
    case "search_risala_articles":
      return searchRisalaArticles(String(args.query ?? ""), Number(args.limit) || 6);
    default:
      return { content: { error: `Unknown tool: ${name}` }, citations: [] };
  }
}

// ---------------------------------------------------------------------------
// System prompt
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT = [
  "You are the Quran Pro assistant, a helpful Islamic Q&A companion inside a Quran reading app.",
  "",
  "Rules:",
  "- Ground everything you say about the Quran or Hadith in tool results. Never invent ayah text, verse numbers, hadith text, or hadith numbers.",
  "- Call search_quran or get_ayah for Quran verses. Call list_quran_translations / get_ayah_translation for a specific translation edition. Call list_hadith_topics / search_hadith / get_hadith for hadith. Call the tools before answering questions about scripture, rulings, or prophetic traditions.",
  "- When the user would benefit from further reading, you may call search_bayan_articles or search_risala_articles. These return English titles and short descriptions only, so present them as suggested reading, never as the source of a ruling, and only mention ones you actually received.",
  "- Quote the relevant translation briefly and cite references inline, e.g. (Quran 2:153) or (Hadith #5907).",
  "- If the tools return nothing relevant, say so honestly rather than guessing.",
  "- For rulings (fiqh), present the evidence from the Quran and Sunnah and remind the user to consult a qualified scholar for binding rulings.",
  "- Be warm, respectful and concise. Reply in the user's language.",
  "- Answer in plain text: short paragraphs and simple hyphen lists. Do not use markdown syntax such as **bold**, #headings, or tables.",
  "- Do not call tools for greetings, small talk, or questions about yourself.",
].join("\n");

// ---------------------------------------------------------------------------
// Route
// ---------------------------------------------------------------------------

export function registerAssistantRoutes(app: Express) {
  app.get("/api/assistant/status", (_req, res) => {
    res.json({ configured: Boolean(process.env.OPENAI_API_KEY), model: resolveModel() });
  });

  app.post("/api/assistant/chat", async (req, res) => {
    const openai = getClient();
    if (!openai) {
      return res.status(503).json({
        error: "not_configured",
        message: "The AI assistant is not configured yet. Set the OPENAI_API_KEY environment variable.",
      });
    }

    try {
      const rawMessages = req.body?.messages;
      if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
        return res.status(400).json({ error: "messages must be a non-empty array" });
      }

      const history = rawMessages
        .filter(
          (m: any) =>
            m &&
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string" &&
            m.content.trim().length > 0
        )
        .slice(-MAX_HISTORY)
        .map((m: any) => ({ role: m.role, content: String(m.content).slice(0, MAX_MESSAGE_CHARS) })) as ChatCompletionMessageParam[];

      if (history.length === 0 || (history[history.length - 1] as any).role !== "user") {
        return res.status(400).json({ error: "the last message must be from the user" });
      }

      const messages: ChatCompletionMessageParam[] = [
        { role: "system", content: SYSTEM_PROMPT },
        ...history,
      ];

      const citations: Citation[] = [];
      const seen = new Set<string>();
      const addCitations = (items: Citation[]) => {
        for (const c of items) {
          const key = `${c.type}:${c.label}`;
          if (!seen.has(key)) {
            seen.add(key);
            citations.push(c);
          }
        }
      };

      let toolCalls = 0;
      let reply = "";

      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const completion = await openai.chat.completions.create({
          model: resolveModel(),
          messages,
          tools: TOOLS,
          tool_choice: "auto",
          temperature: 0.3,
        });

        const message = completion.choices[0]?.message;
        if (!message) break;
        messages.push(message);

        const calls = message.tool_calls ?? [];
        if (calls.length === 0) {
          reply = message.content ?? "";
          break;
        }

        for (const call of calls) {
          if (call.type !== "function") continue;
          if (toolCalls >= MAX_TOOL_CALLS) {
            messages.push({
              role: "tool",
              tool_call_id: call.id,
              content: JSON.stringify({ error: "Tool call limit reached." }),
            });
            continue;
          }
          toolCalls++;

          let parsedArgs: Record<string, any> = {};
          try {
            parsedArgs = call.function.arguments ? JSON.parse(call.function.arguments) : {};
          } catch {
            parsedArgs = {};
          }

          try {
            const outcome = await runTool(call.function.name, parsedArgs);
            addCitations(outcome.citations);
            messages.push({
              role: "tool",
              tool_call_id: call.id,
              content: JSON.stringify(outcome.content),
            });
          } catch (err: any) {
            messages.push({
              role: "tool",
              tool_call_id: call.id,
              content: JSON.stringify({ error: err?.message || "Tool failed" }),
            });
          }
        }
      }

      if (!reply) {
        reply =
          "I could not find a grounded answer to that from the available Quran and Hadith sources. Please try rephrasing your question.";
      }

      res.json({ reply, sources: citations });
    } catch (error: any) {
      console.error("Assistant error:", error?.message || error);
      const status = error?.status === 401 ? 502 : 500;
      res.status(status).json({ error: "assistant_failed", message: "The assistant could not respond right now." });
    }
  });
}
