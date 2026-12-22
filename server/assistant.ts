import type { Express } from "express";
import OpenAI from "openai";
import type { ChatCompletionMessageParam, ChatCompletionTool } from "openai/resources/chat/completions";
import axios from "axios";

// AI Q&A assistant for the Quran reader.
//
// The model is given a small set of read-only "tools" that fetch real content
// from the same public APIs the rest of the app uses (alquran.cloud, HadeethEnc,
// QuranEnc). Content is always grounded in tool output so the assistant can cite
// real verse and hadith references instead of inventing them.

const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";
const HADEETHENC_API = "https://hadeethenc.com/api/v1";
const HADITH_LANGUAGE = "en";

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
  type: "quran" | "hadith";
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

async function listHadithTopics(): Promise<ToolOutcome> {
  const { data } = await axios.get(`${HADEETHENC_API}/categories/roots/?language=${HADITH_LANGUAGE}`, {
    timeout: 15000,
  });
  const topics = (data ?? []).map((c: any) => ({
    id: String(c.id),
    title: c.title,
    count: Number(c.hadeeths_count) || 0,
  }));
  return { content: { topics }, citations: [] };
}

async function searchHadith(query: string, limit = 6): Promise<ToolOutcome> {
  const { data } = await axios.get(`${HADEETHENC_API}/categories/list/?language=${HADITH_LANGUAGE}`, {
    timeout: 15000,
  });
  const categories: any[] = data ?? [];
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
      const { data: listData } = await axios.get(
        `${HADEETHENC_API}/hadeeths/list/?language=${HADITH_LANGUAGE}&category_id=${c.id}&page=1&per_page=5`,
        { timeout: 15000 }
      );
      for (const h of listData?.data ?? []) {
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
  const { data } = await axios.get(
    `${HADEETHENC_API}/hadeeths/one/?id=${encodeURIComponent(id)}&language=${HADITH_LANGUAGE}`,
    { timeout: 15000 }
  );
  return {
    content: {
      id: String(data.id),
      title: data.title,
      arabic: data.hadeeth_ar,
      translation: data.hadeeth,
      grade: data.grade,
      attribution: data.attribution,
      explanation: data.explanation,
      hints: data.hints ?? [],
      categories: data.categories ?? [],
    },
    citations: [{ type: "hadith", label: `Hadith #${data.id}`, href: "/hadith" }],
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
];

async function runTool(name: string, args: Record<string, any>): Promise<ToolOutcome> {
  switch (name) {
    case "search_quran":
      return searchQuran(String(args.query ?? ""), Number(args.limit) || 8);
    case "get_ayah":
      return getAyah(Number(args.surah), Number(args.ayah));
    case "list_hadith_topics":
      return listHadithTopics();
    case "search_hadith":
      return searchHadith(String(args.query ?? ""), Number(args.limit) || 6);
    case "get_hadith":
      return getHadith(String(args.id ?? ""));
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
  "- Call search_quran or get_ayah for Quran verses. Call list_hadith_topics / search_hadith / get_hadith for hadith. Call the tools before answering questions about scripture, rulings, or prophetic traditions.",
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
