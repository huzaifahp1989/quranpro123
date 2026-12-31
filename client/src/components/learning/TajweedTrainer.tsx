import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { TAJWEED_RULES, TAJWEED_COLORS, parseTajweed, type TajweedToken } from "@/lib/tajweed";
import { useSaveLearningResult } from "@/hooks/use-learning";
import { cn } from "@/lib/utils";

const QUESTIONS_PER_ROUND = 8;

// The subset of rules taught by this drill (clear, high-frequency rules).
const TAUGHT_CODES = ["q", "g", "f", "a", "i", "m", "o", "c", "w"];
const TAUGHT_RULES = TAJWEED_RULES.filter((r) => TAUGHT_CODES.includes(r.code));
const RULE_NAME: Record<string, string> = Object.fromEntries(
  TAJWEED_RULES.map((r) => [r.code, r.name])
);

const ALL_SURAHS = Array.from({ length: 114 }, (_, i) => i + 1);

interface ApiAyah {
  numberInSurah: number;
  text: string;
}

interface Question {
  surah: number;
  ayah: number;
  tokens: TajweedToken[];
  targetIndex: number;
  ruleCode: string;
  english: string;
  options: string[];
  correctIndex: number;
}

const shuffle = <T,>(items: T[]): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

async function fetchTajweedVerses(surah: number) {
  const res = await fetch(
    `https://api.alquran.cloud/v1/surah/${surah}/editions/quran-tajweed,en.sahih`
  );
  if (!res.ok) throw new Error("Failed to load verses");
  const json = await res.json();
  const arabic = json.data[0].ayahs as ApiAyah[];
  const english = json.data[1].ayahs as ApiAyah[];
  return arabic.map((a, i) => ({
    surah,
    ayah: a.numberInSurah,
    tajweed: a.text,
    english: english[i]?.text ?? "",
  }));
}

async function buildRound(): Promise<Question[]> {
  const surahs = shuffle(ALL_SURAHS).slice(0, 3);
  const verses = (await Promise.all(surahs.map(fetchTajweedVerses))).flat();

  const questions: Question[] = [];
  for (const verse of verses) {
    const tokens = parseTajweed(verse.tajweed);
    if (tokens.length > 40) continue;
    const targetIndex = tokens.findIndex((t) => t.rule && TAUGHT_CODES.includes(t.rule));
    if (targetIndex === -1) continue;

    const ruleCode = tokens[targetIndex].rule as string;
    const distractorNames = shuffle(
      TAUGHT_RULES.filter((r) => r.code !== ruleCode).map((r) => r.name)
    ).slice(0, 3);
    const options = shuffle([RULE_NAME[ruleCode], ...distractorNames]);

    questions.push({
      surah: verse.surah,
      ayah: verse.ayah,
      tokens,
      targetIndex,
      ruleCode,
      english: verse.english,
      options,
      correctIndex: options.indexOf(RULE_NAME[ruleCode]),
    });
  }

  return shuffle(questions).slice(0, QUESTIONS_PER_ROUND);
}

interface TajweedTrainerProps {
  userId?: number;
  onScored?: () => void;
}

export function TajweedTrainer({ userId, onScored }: TajweedTrainerProps) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  const saveResult = useSaveLearningResult();

  const loadRound = useCallback(async () => {
    setLoading(true);
    setError(null);
    setFinished(false);
    setIndex(0);
    setSelected(null);
    setCorrectCount(0);
    try {
      const round = await buildRound();
      if (!round.length) {
        setError("No tajweed examples found in this round. Please try again.");
      }
      setQuestions(round);
    } catch {
      setError("Could not load verses. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRound();
  }, [loadRound]);

  const current = questions[index];

  const handleSelect = (optionIndex: number) => {
    if (selected !== null || !current) return;
    setSelected(optionIndex);
    if (optionIndex === current.correctIndex) setCorrectCount((c) => c + 1);
  };

  const handleNext = () => {
    if (index + 1 >= questions.length) {
      setFinished(true);
      if (userId) {
        saveResult.mutate(
          { userId, quizTopic: "tajweed", score: correctCount, totalQuestions: questions.length },
          { onSuccess: () => onScored?.() }
        );
      }
      return;
    }
    setIndex((i) => i + 1);
    setSelected(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-[240px] items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Preparing a new drill…
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive/30">
        <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
          <p className="text-sm text-muted-foreground">{error}</p>
          <Button onClick={loadRound} data-testid="button-retry-tajweed">
            <RotateCcw className="mr-2 h-4 w-4" /> Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (finished) {
    const percent = Math.round((correctCount / Math.max(1, questions.length)) * 100);
    return (
      <Card className="border-gold/25 bg-hero-gradient text-white islamic-pattern">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="font-display text-lg font-semibold">Drill complete</p>
          <p className="font-display text-5xl font-bold">
            {correctCount}
            <span className="text-2xl text-white/70">/{questions.length}</span>
          </p>
          <p className="text-sm text-white/80">{percent}% correct — keep practising</p>
          <Button variant="secondary" onClick={loadRound} className="mt-2" data-testid="button-tajweed-again">
            <RotateCcw className="mr-2 h-4 w-4" /> New drill
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!current) return null;

  const progressPercent = Math.round((index / questions.length) * 100);
  const targetColor = TAJWEED_COLORS[current.ruleCode] ?? "#169777";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Question {index + 1} of {questions.length}
        </span>
        <span className="font-medium text-primary">Score: {correctCount}</span>
      </div>
      <Progress value={progressPercent} className="h-1.5" />

      <Card className="border-border">
        <CardContent className="space-y-4 py-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Which tajweed rule applies to the highlighted letters?
          </p>
          <p dir="rtl" className="font-arabic text-2xl leading-loose text-foreground sm:text-3xl">
            {current.tokens.map((token, tokenIndex) =>
              tokenIndex === current.targetIndex ? (
                <mark
                  key={tokenIndex}
                  className="rounded px-0.5"
                  style={{ backgroundColor: `${targetColor}33`, color: targetColor }}
                >
                  {token.text}
                </mark>
              ) : (
                <span key={tokenIndex}>{token.text}</span>
              )
            )}
          </p>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {current.options.map((option, optionIndex) => {
              const isCorrect = optionIndex === current.correctIndex;
              const isChosen = optionIndex === selected;
              const reveal = selected !== null;
              return (
                <button
                  key={`${option}-${optionIndex}`}
                  type="button"
                  onClick={() => handleSelect(optionIndex)}
                  disabled={reveal}
                  data-testid={`tajweed-option-${optionIndex}`}
                  className={cn(
                    "flex min-h-11 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors",
                    reveal && isCorrect && "border-emerald-500/60 bg-emerald-500/10",
                    reveal && isChosen && !isCorrect && "border-destructive/60 bg-destructive/10",
                    !reveal && "border-border hover:bg-accent/60 active:bg-accent"
                  )}
                >
                  <span className="flex-1">{option}</span>
                  {reveal && isCorrect && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />}
                  {reveal && isChosen && !isCorrect && (
                    <XCircle className="h-5 w-5 shrink-0 text-destructive" />
                  )}
                </button>
              );
            })}
          </div>

          {selected !== null && (
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Sahih International
              </p>
              <p className="mt-1 text-sm leading-relaxed text-foreground">{current.english}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Surah {current.surah}, ayah {current.ayah}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {selected !== null && (
        <Button className="w-full" onClick={handleNext} data-testid="button-tajweed-next">
          {index + 1 >= questions.length ? "See results" : "Next question"}
        </Button>
      )}
    </div>
  );
}
