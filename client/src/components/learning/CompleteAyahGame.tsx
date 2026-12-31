import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useSaveLearningResult } from "@/hooks/use-learning";
import { cn } from "@/lib/utils";

const QUESTIONS_PER_ROUND = 8;

// Every surah of the Quran is fair game so rounds draw from the whole Book.
const ALL_SURAHS = Array.from({ length: 114 }, (_, i) => i + 1);

interface ApiAyah {
  numberInSurah: number;
  text: string;
}

interface PoolItem {
  prompt: string;
  answer: string;
  surah: number;
  ayah: number;
  english: string;
}

interface Question extends PoolItem {
  options: string[];
  correctIndex: number;
}

async function fetchSurahVerses(surah: number) {
  const res = await fetch(
    `https://api.alquran.cloud/v1/surah/${surah}/editions/quran-uthmani,en.sahih`
  );
  if (!res.ok) throw new Error("Failed to load verses");
  const json = await res.json();
  const arabic = json.data[0].ayahs as ApiAyah[];
  const english = json.data[1].ayahs as ApiAyah[];
  return arabic.map((a, i) => ({
    surah,
    ayah: a.numberInSurah,
    arabic: a.text,
    english: english[i]?.text ?? "",
  }));
}

function splitAyah(text: string): { prompt: string; answer: string } | null {
  const words = text.trim().split(/\s+/);
  if (words.length < 6) return null;
  const cut = Math.max(3, Math.ceil(words.length / 2));
  return { prompt: words.slice(0, cut).join(" "), answer: words.slice(cut).join(" ") };
}

const shuffle = <T,>(items: T[]): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

async function buildRound(): Promise<Question[]> {
  const surahs = shuffle(ALL_SURAHS).slice(0, 3);
  const verses = (await Promise.all(surahs.map(fetchSurahVerses))).flat();

  const pool: PoolItem[] = [];
  for (const verse of verses) {
    const split = splitAyah(verse.arabic);
    if (!split) continue;
    pool.push({
      prompt: split.prompt,
      answer: split.answer,
      surah: verse.surah,
      ayah: verse.ayah,
      english: verse.english,
    });
  }

  const chosen = shuffle(pool).slice(0, QUESTIONS_PER_ROUND);
  return chosen.map((item) => {
    const distractors = shuffle(
      pool.filter((p) => p.answer !== item.answer).map((p) => p.answer)
    ).slice(0, 3);
    const options = shuffle([item.answer, ...distractors]);
    return { ...item, options, correctIndex: options.indexOf(item.answer) };
  });
}

interface CompleteAyahGameProps {
  userId?: number;
  onScored?: () => void;
}

export function CompleteAyahGame({ userId, onScored }: CompleteAyahGameProps) {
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
      setQuestions(await buildRound());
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
    if (optionIndex === current.correctIndex) {
      setCorrectCount((c) => c + 1);
    }
  };

  const handleNext = () => {
    if (index + 1 >= questions.length) {
      setFinished(true);
      if (userId) {
        saveResult.mutate(
          {
            userId,
            quizTopic: "complete-ayah",
            score: correctCount,
            totalQuestions: questions.length,
          },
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
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Preparing a new round…
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive/30">
        <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
          <p className="text-sm text-muted-foreground">{error}</p>
          <Button onClick={loadRound} data-testid="button-retry-ayah-game">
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
          <p className="font-display text-lg font-semibold">Round complete</p>
          <p className="font-display text-5xl font-bold">
            {correctCount}
            <span className="text-2xl text-white/70">/{questions.length}</span>
          </p>
          <p className="text-sm text-white/80">{percent}% correct — barakallahu feek</p>
          <Button
            variant="secondary"
            onClick={loadRound}
            className="mt-2"
            data-testid="button-play-again"
          >
            <RotateCcw className="mr-2 h-4 w-4" /> Play again
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!current) return null;

  const progressPercent = Math.round((index / questions.length) * 100);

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
            Complete the ayah
          </p>
          <p
            dir="rtl"
            className="font-arabic text-2xl leading-loose text-foreground sm:text-3xl"
          >
            {current.prompt} <span className="text-primary">…</span>
          </p>

          <div className="grid gap-2.5">
            {current.options.map((option, optionIndex) => {
              const isCorrect = optionIndex === current.correctIndex;
              const isChosen = optionIndex === selected;
              const reveal = selected !== null;
              return (
                <button
                  key={`${option}-${optionIndex}`}
                  type="button"
                  dir="rtl"
                  onClick={() => handleSelect(optionIndex)}
                  disabled={reveal}
                  data-testid={`ayah-option-${optionIndex}`}
                  className={cn(
                    "flex min-h-11 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-right font-arabic text-lg leading-relaxed transition-colors",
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
        <Button className="w-full" onClick={handleNext} data-testid="button-next-question">
          {index + 1 >= questions.length ? "See results" : "Next question"}
        </Button>
      )}
    </div>
  );
}
