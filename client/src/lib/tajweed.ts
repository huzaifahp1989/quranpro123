// Tajweed annotation support for the alquran.cloud `quran-tajweed` edition.
//
// That edition inlines rule markers into the Arabic text in the form
//   [<code>[:<number>][<letters>]
// e.g. `[h:8078[ٱ]` (hamzat al-wasl) or `[q[د]` (qalqalah). Markers are flat
// (they never nest); anything outside a marker is ordinary text.
//
// Colour legend source: https://alquran.cloud/tajweed-guide

export interface TajweedRule {
  code: string;
  name: string;
  color: string;
}

export const TAJWEED_RULES: TajweedRule[] = [
  { code: "h", name: "Hamzat al-Wasl", color: "#AAAAAA" },
  { code: "s", name: "Silent", color: "#AAAAAA" },
  { code: "l", name: "Lam Shamsiyyah", color: "#AAAAAA" },
  { code: "n", name: "Maddah — Normal", color: "#537FFF" },
  { code: "p", name: "Maddah — Permissible", color: "#4050FF" },
  { code: "m", name: "Maddah — Necessary", color: "#000EBC" },
  { code: "o", name: "Maddah — Obligatory", color: "#2144C1" },
  { code: "q", name: "Qalqalah", color: "#DD0008" },
  { code: "c", name: "Ikhafa Shafawi", color: "#D500B7" },
  { code: "f", name: "Ikhafa", color: "#9400A8" },
  { code: "w", name: "Idgham Shafawi", color: "#58B800" },
  { code: "i", name: "Iqlab", color: "#26BFFD" },
  { code: "a", name: "Idgham with Ghunnah", color: "#169777" },
  { code: "u", name: "Idgham without Ghunnah", color: "#169200" },
  { code: "d", name: "Idgham Mutajanisayn", color: "#A1A1A1" },
  { code: "b", name: "Idgham Mutaqaribayn", color: "#A1A1A1" },
  { code: "g", name: "Ghunnah", color: "#FF7E1E" },
];

export const TAJWEED_COLORS: Record<string, string> = Object.fromEntries(
  TAJWEED_RULES.map((r) => [r.code, r.color])
);

export interface TajweedToken {
  text: string;
  /** Rule code (`h`, `q`, `g`, …) when this token is a marked letter. */
  rule?: string;
}

const MARKER_RE = /\[([a-z]+)(?::(\d+))?\[([^\]]*)\]/g;

/** Splits annotated Arabic into ordered plain/marked tokens. */
export function parseTajweed(marked: string): TajweedToken[] {
  const tokens: TajweedToken[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  MARKER_RE.lastIndex = 0;
  while ((match = MARKER_RE.exec(marked)) !== null) {
    if (match.index > last) tokens.push({ text: marked.slice(last, match.index) });
    tokens.push({ text: match[3], rule: match[1] });
    last = MARKER_RE.lastIndex;
  }
  if (last < marked.length) tokens.push({ text: marked.slice(last) });
  return tokens;
}

/** Annotated text without its markers (for plain-text fallbacks). */
export function stripTajweed(marked: string): string {
  return parseTajweed(marked)
    .map((t) => t.text)
    .join("");
}
