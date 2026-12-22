import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Mic, X, Volume2, Search, ListFilter } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useVoiceRecognition } from "@/hooks/use-voice-recognition";
import { VerseWithTranslations, Surah } from "@shared/schema";
import {
  searchQuran,
  SEARCH_TOPICS,
  type SearchResult,
  type SearchTypeKey,
} from "@/lib/quran-search";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer";

interface VoiceRecognitionButtonProps {
  verses: VerseWithTranslations[] | undefined;
  surahs: Surah[] | undefined;
  currentSurah: number;
  onNavigate: (surah: number, ayah: number) => void;
  onOpenTafseer?: (surah: number, ayah: number) => void;
  mode?: "quran" | "hadith";
  onHadithSearch?: (query: string) => void;
}

const VOICE_LANGS: { id: string; label: string }[] = [
  { id: "ar-SA", label: "Arabic" },
  { id: "en-US", label: "English" },
  { id: "ur-PK", label: "Urdu" },
];

const SEARCH_TYPE_LABELS: { id: SearchTypeKey; label: string }[] = [
  { id: "arabic", label: "Arabic text" },
  { id: "translation", label: "Translation" },
  { id: "word", label: "Word" },
  { id: "topic", label: "Topic" },
];

function matchLabel(m: string): string {
  if (m.startsWith("topic:")) return `Topic: ${m.slice(6)}`;
  if (m === "arabic") return "Arabic";
  if (m === "english") return "English";
  if (m === "urdu") return "Urdu";
  return m;
}

function extractNumbers(text: string): number[] {
  const numberMatches = text.match(/[\d٠-٩۰-۹]+/g) || [];

  return numberMatches.map(match => {
    return parseInt(
      match
        .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
        .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0))
    );
  });
}

function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[\u0640\u061C\u200E\u200F]/g, '')
    .replace(/[ًٌٍَُِّْ]/g, '')
    .replace(/أ/g, 'ا')
    .replace(/إ/g, 'ا')
    .replace(/آ/g, 'ا')
    .replace(/ٱ/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ئ/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ء/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function arabicWordToNumber(word: string): number | null {
  const map: Record<string, number> = {
    'واحد': 1, 'احد': 1, 'إحدى': 1, 'احدى': 1,
    'اثنان': 2, 'اثنين': 2, 'اثنتان': 2,
    'ثلاث': 3, 'ثلاثة': 3,
    'اربعة': 4, 'أربع': 4, 'أربعة': 4,
    'خمسة': 5, 'خمس': 5,
    'ستة': 6, 'ست': 6,
    'سبعة': 7, 'سبع': 7,
    'ثمانية': 8, 'ثمان': 8,
    'تسعة': 9, 'تسع': 9,
    'عشرة': 10, 'عشر': 10,
    'احد عشر': 11, 'إحدى عشر': 11, 'احدى عشر': 11,
    'اثنا عشر': 12, 'اثني عشر': 12,
    'ثلاثة عشر': 13,
    'اربعة عشر': 14, 'أربعة عشر': 14,
    'خمسة عشر': 15,
    'ستة عشر': 16,
    'سبعة عشر': 17,
    'ثمانية عشر': 18,
    'تسعة عشر': 19,
    'عشرون': 20, 'عشرين': 20,
    'ثلاثون': 30, 'ثلاثين': 30,
    'اربعون': 40, 'أربعون': 40, 'اربعين': 40, 'أربعين': 40,
    'خمسون': 50, 'خمسين': 50,
    'ستون': 60, 'ستين': 60,
    'سبعون': 70, 'سبعين': 70,
    'ثمانون': 80, 'ثمانين': 80,
    'تسعون': 90, 'تسعين': 90,
    'مئة': 100, 'مائه': 100, 'مائة': 100,
    'مئة واربعة عشر': 114, 'مائة واربعة عشر': 114,
  };
  return map[word] ?? null;
}

function extractNumbersFromWords(text: string): number[] {
  const n = normalizeArabic(text);
  const words = n.split(/\s+/);
  let results: number[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const val = arabicWordToNumber(w);
    if (val != null) {
      results.push(val);
      continue;
    }
    if (i + 2 < words.length) {
      const phrase = `${w} ${words[i + 1]} ${words[i + 2]}`;
      const v3 = arabicWordToNumber(phrase);
      if (v3 != null) { results.push(v3); i += 2; continue; }
    }
    if (i + 1 < words.length) {
      const phrase2 = `${w} ${words[i + 1]}`;
      const v2 = arabicWordToNumber(phrase2);
      if (v2 != null) { results.push(v2); i += 1; continue; }
    }
    // Handle compositions like "خمسة وعشرون"
    if (i + 2 < words.length && words[i + 1] === 'و') {
      const a = arabicWordToNumber(w);
      const b = arabicWordToNumber(words[i + 2]);
      if (a != null && b != null) { results.push(a + b); i += 2; continue; }
    }
  }
  return results;
}

function findSurahByNameInTranscript(surahs: Surah[] | undefined, text: string): number | null {
  if (!surahs) return null;
  const nt = normalizeArabic(text);
  if (!nt) return null;
  for (const s of surahs) {
    const ns = normalizeArabic(s.name || '');
    if (!ns) continue;
    // AlQuran Cloud prefixes every name with the word "Surah" (سورة), which
    // people rarely say aloud, so also compare against the core name.
    const core = ns.replace(/^سوره\s+/, '');
    if (ns.length >= 3 && nt.includes(ns)) return s.number;
    if (core.length >= 3 && nt.includes(core)) return s.number;
  }
  return null;
}

function normalizeLatinName(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(surah|sura|surat|chapter|the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findSurahByEnglishName(surahs: Surah[] | undefined, text: string): number | null {
  if (!surahs) return null;
  const nt = normalizeLatinName(text);
  if (nt.length < 3) return null;
  for (const s of surahs) {
    const candidates = [s.englishName, s.englishNameTranslation]
      .map((n) => normalizeLatinName(n || ''))
      .filter((n) => n.length >= 3);
    for (const c of candidates) {
      if (nt.includes(c)) return s.number;
      // Tolerate spelling differences like "Fatiha" vs "Fatihah".
      if (nt.length >= 4 && c.includes(nt)) return s.number;
    }
  }
  return null;
}

function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function transliterateBasic(input: string): string {
  const t = input.toLowerCase();
  const words = t.split(/\s+/).filter(Boolean);
  const map: Record<string, string> = {
    qul: 'قل',
    kul: 'قل',
    ya: 'يا',
    ayyuhal: 'أيها',
    ayuhal: 'أيها',
    ayyuha: 'أيها',
    ayyohal: 'أيها',
    kafirun: 'الكافرون',
    kafiroon: 'الكافرون',
    kafiron: 'الكافرون',
    huwallahu: 'هو الله',
    huwa: 'هو',
    allahu: 'الله',
    allah: 'الله',
    ahad: 'أحد',
  };
  const out: string[] = [];
  for (const w of words) {
    if (map[w]) {
      out.push(map[w]);
      continue;
    }
    out.push(w);
  }
  return out.join(' ');
}

export function VoiceRecognitionButton({
  surahs,
  currentSurah,
  onNavigate,
  onOpenTafseer,
  mode = "quran",
  onHadithSearch,
}: VoiceRecognitionButtonProps) {
  const [voiceLang, setVoiceLang] = useState(mode === "hadith" ? "en-US" : "ar-SA");
  const { isListening, transcript, finalTranscript, interimTranscript, error, startListening, stopListening, requestPermission } =
    useVoiceRecognition(voiceLang, { autoRestart: true });

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"voice" | "text">("voice");
  const [textSearchInput, setTextSearchInput] = useState("");
  const [lastProcessedTranscript, setLastProcessedTranscript] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [searchedFor, setSearchedFor] = useState("");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchTypes, setSearchTypes] = useState<Record<SearchTypeKey, boolean>>({
    arabic: true,
    translation: true,
    word: true,
    topic: true,
  });
  const [quickTopics, setQuickTopics] = useState<{ id: string; label: string }[]>([]);

  const selectedTypes = SEARCH_TYPE_LABELS.filter((t) => searchTypes[t.id]).map((t) => t.id);

  useEffect(() => {
    if (isOpen && !isListening && activeTab === "voice") {
      startListening();
    }
  }, [isOpen, isListening, startListening, activeTab]);

  // Quick-topic suggestions come from the local curated list (no backend needed).
  useEffect(() => {
    if (!isOpen || mode === "hadith" || quickTopics.length) return;
    setQuickTopics(SEARCH_TOPICS.slice(0, 8).map((t) => ({ id: t.id, label: t.label })));
  }, [isOpen, mode, quickTopics.length]);

  const runSearch = useCallback(
    async (raw: string) => {
      const q = raw.trim();
      if (q.length < 2) {
        setResults([]);
        setTotal(0);
        setSearchedFor("");
        return;
      }
      setIsSearching(true);
      setSearchError(null);
      try {
        // Client-side search: the site is deployed as a static frontend, so the
        // index is built and queried in the browser (no /api backend required).
        const { total: totalMatches, results: matches } = await searchQuran(q, selectedTypes, 60);
        setResults(matches);
        setTotal(totalMatches);
        setSearchedFor(q);
      } catch (err: any) {
        setSearchError(err?.message || "Search failed");
        setResults([]);
        setTotal(0);
      } finally {
        setIsSearching(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedTypes.join(",")]
  );

  const resetDialogState = () => {
    setLastProcessedTranscript("");
    setTextSearchInput("");
    setResults([]);
    setTotal(0);
    setSearchedFor("");
    setSearchError(null);
    setIsSearching(false);
  };

  // Process voice transcript: fast-path surah navigation, otherwise full-text search.
  useEffect(() => {
    if (mode === "hadith") return;
    const t = finalTranscript || transcript;
    if (!t || t === lastProcessedTranscript) return;
    setLastProcessedTranscript(t);

    // Fast path: explicit surah reference (number or name).
    let numbers = extractNumbers(t);
    if (numbers.length === 0) numbers = extractNumbersFromWords(t);
    const surahFromName =
      findSurahByNameInTranscript(surahs, containsArabic(t) ? t : transliterateBasic(t)) ??
      (containsArabic(t) ? null : findSurahByEnglishName(surahs, t));

    if (surahFromName || numbers.length > 0) {
      const firstNum = numbers[0];
      const targetSurah = surahFromName || firstNum;
      if (targetSurah && targetSurah >= 1 && targetSurah <= 114) {
        const secondNum = numbers.length > 1 ? numbers[1] : 1;
        const isMeaningQuery = /meaning|mean|tafseer|tafsir|translation|translate|explanation|explain/i.test(t);
        onNavigate(targetSurah, Math.max(1, secondNum));
        if (isMeaningQuery && onOpenTafseer) {
          setTimeout(() => onOpenTafseer(targetSurah, Math.max(1, secondNum)), 100);
        }
        try { stopListening(); } catch {}
        setTimeout(() => {
          setIsOpen(false);
          resetDialogState();
        }, 400);
        return;
      }
    }

    // Otherwise: search the whole Quran and show all matches.
    runSearch(t);
  }, [finalTranscript, transcript, lastProcessedTranscript, onNavigate, onOpenTafseer, mode, surahs, runSearch, stopListening]);

  // Hadith mode voice handling.
  useEffect(() => {
    if (mode !== "hadith") return;
    const t = finalTranscript || transcript;
    if (!t || t === lastProcessedTranscript) return;
    setLastProcessedTranscript(t);
    const q = t.trim();
    if (onHadithSearch && q.length > 0) {
      const nums = extractNumbers(q);
      onHadithSearch(nums.length > 0 ? String(nums[0]) : q);
      setIsOpen(false);
      resetDialogState();
    }
  }, [finalTranscript, transcript, lastProcessedTranscript, mode, onHadithSearch]);

  const handleSelectResult = (res: SearchResult) => {
    onNavigate(res.s, res.a);
    try { stopListening(); } catch {}
    setTimeout(() => {
      setIsOpen(false);
      resetDialogState();
    }, 400);
  };

  const handleDialogOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (open) {
      setActiveTab("voice");
      resetDialogState();
      try { requestPermission(); } catch {}
    } else {
      stopListening();
      resetDialogState();
    }
  };

  const toggleType = (key: SearchTypeKey) => {
    setSearchTypes((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <>
      <Button
        variant="outline"
        size="icon"
        onClick={() => { setActiveTab("voice"); setIsOpen(true); try { requestPermission(); } catch {} }}
        data-testid="button-voice-recognition"
        title="Voice & text search"
      >
        <Mic className={`w-4 h-4 ${isListening ? "animate-pulse" : ""}`} />
      </Button>

      <Drawer open={isOpen} onOpenChange={handleDialogOpenChange}>
        <DrawerContent
          className={`mx-auto mt-0 w-full max-w-[480px] rounded-t-2xl border-border p-0 ${
            mode === "hadith" ? "h-auto" : "h-[88vh]"
          }`}
        >
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-4">
          <DrawerHeader className="px-0 text-left">
            <DrawerTitle>{mode === "hadith" ? "Search Hadith" : "Search the Quran"}</DrawerTitle>
            <DrawerDescription>
              {mode === "hadith"
                ? "Speak the hadith text or number"
                : "Search Arabic text, translations, words and topics — all matching ayahs are listed"}
            </DrawerDescription>
          </DrawerHeader>

          {/* Input method switch */}
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={activeTab === "voice" ? "default" : "outline"}
              size="sm"
              onClick={() => { setActiveTab("voice"); try { requestPermission(); } catch {} startListening(); }}
            >
              <Mic className="w-4 h-4 mr-2" /> Voice
            </Button>
            <Button
              variant={activeTab === "text" ? "default" : "outline"}
              size="sm"
              onClick={() => { setActiveTab("text"); stopListening(); }}
            >
              <Search className="w-4 h-4 mr-2" /> Text
            </Button>
          </div>

          {/* Voice language selector */}
          {activeTab === "voice" && mode !== "hadith" && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Speak in:</span>
              {VOICE_LANGS.map((l) => (
                <Button
                  key={l.id}
                  size="sm"
                  variant={voiceLang === l.id ? "secondary" : "ghost"}
                  className="h-7 px-2 text-xs"
                  onClick={() => setVoiceLang(l.id)}
                >
                  {l.label}
                </Button>
              ))}
            </div>
          )}

          {activeTab === "voice" ? (
            <div className="space-y-3">
              <div
                className={`p-4 rounded-lg border-2 transition-all ${
                  isSearching || isListening ? "border-primary bg-primary/5" : "border-border bg-background"
                }`}
              >
                <div className="flex items-center gap-3 mb-2">
                  <Volume2 className={`w-5 h-5 ${isSearching || isListening ? "animate-pulse text-primary" : ""}`} />
                  <span className="font-medium">
                    {isSearching ? "Searching..." : isListening ? "Listening..." : "Ready"}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {mode === "hadith"
                    ? "Speak hadith text or number"
                    : isSearching
                    ? "Searching across all 114 Surahs..."
                    : "Say a surah number/name, or recite any ayah / say a keyword"}
                </p>
              </div>

              {(interimTranscript || transcript) && (
                <div className="p-3 rounded-lg bg-secondary/50 border border-border">
                  <p className="text-xs text-muted-foreground mb-1">Recognized:</p>
                  <p className="text-sm font-medium line-clamp-3 dir-rtl">{interimTranscript || transcript}</p>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30">
                  <p className="text-sm text-destructive">{error}</p>
                </div>
              )}

              <div className="flex gap-2">
                {isListening && (
                  <Button variant="destructive" onClick={stopListening} className="flex-1 gap-2">
                    <X className="w-4 h-4" /> Stop
                  </Button>
                )}
                {!isListening && !isSearching && (
                  <Button
                    onClick={() => { setLastProcessedTranscript(""); startListening(); }}
                    className="flex-1"
                  >
                    {transcript ? "Try Again" : "Start Listening"}
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="relative">
              <Search className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder={mode === "hadith" ? "Search hadith..." : "Type Arabic, English or Urdu..."}
                value={textSearchInput}
                onChange={(e) => {
                  setTextSearchInput(e.target.value);
                  if (mode === "hadith") {
                    if (e.target.value.trim().length >= 3 && onHadithSearch) onHadithSearch(e.target.value.trim());
                  } else {
                    runSearch(e.target.value);
                  }
                }}
                className="pl-10"
                autoFocus
              />
            </div>
          )}

          {/* Search-type toggles (Quran only) */}
          {mode !== "hadith" && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <ListFilter className="w-3.5 h-3.5" /> Search in
              </div>
              <div className="flex flex-wrap gap-2">
                {SEARCH_TYPE_LABELS.map((t) => (
                  <Button
                    key={t.id}
                    size="sm"
                    variant={searchTypes[t.id] ? "default" : "outline"}
                    className="h-7 px-2 text-xs"
                    onClick={() => toggleType(t.id)}
                  >
                    {t.label}
                  </Button>
                ))}
              </div>
              {selectedTypes.length === 0 && (
                <p className="text-xs text-amber-600">Select at least one search type.</p>
              )}
              {quickTopics.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {quickTopics.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => { setTextSearchInput(t.label); setActiveTab("text"); runSearch(t.label); }}
                      className="text-xs px-2 py-0.5 rounded-full border border-border hover:bg-accent transition-colors"
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Results (Quran only) */}
          {mode !== "hadith" && (
            <div className="space-y-2">
              {isSearching && (
                <p className="text-sm text-muted-foreground flex items-center gap-2">
                  <Volume2 className="w-4 h-4 animate-pulse" /> Searching…
                </p>
              )}

              {searchError && <p className="text-sm text-destructive">{searchError}</p>}

              {!isSearching && searchedFor && results.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {total} match{total === 1 ? "" : "es"} for “{searchedFor}” (showing top {results.length})
                </p>
              )}

              {!isSearching && searchedFor && results.length === 0 && !searchError && (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30">
                  <p className="text-sm text-amber-700 dark:text-amber-400">No verses found for “{searchedFor}”</p>
                </div>
              )}

              {results.length > 0 && (
                <div className="space-y-2">
                  {results.map((res, i) => (
                    <button
                      key={`${res.s}-${res.a}-${i}`}
                      onClick={() => handleSelectResult(res)}
                      className="w-full p-3 rounded-lg border border-border hover:bg-secondary/50 text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-semibold text-primary">
                          {res.s}. {res.sen} ({res.a})
                        </span>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {Math.round(res.score * 100)}%
                        </span>
                      </div>
                      <p className="text-sm font-medium dir-rtl mb-1 line-clamp-2">{res.ar}</p>
                      {res.en && (
                        <p className="text-xs text-muted-foreground line-clamp-2">{res.en}</p>
                      )}
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {res.matched.slice(0, 3).map((m, j) => (
                          <Badge key={j} variant="secondary" className="text-[10px] px-1.5 py-0">
                            {matchLabel(m)}
                          </Badge>
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end pt-1">
            <Button variant="outline" onClick={() => handleDialogOpenChange(false)}>
              Close
            </Button>
          </div>
          {mode !== "hadith" && currentSurah > 0 && activeTab === "voice" && !searchedFor && (
            <p className="text-[11px] text-muted-foreground text-center">
              Tip: say “Surah Al-Fatiha” to jump, or “mercy” to see every matching ayah.
            </p>
          )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
