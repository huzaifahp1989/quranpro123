import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { QURAN_VOCAB, type VocabWord } from "@/lib/quran-vocab";
import { useLearningSummary, useSaveVocabReview, type VocabGrade } from "@/hooks/use-learning";

const SESSION_SIZE = 12;

const shuffle = <T,>(items: T[]): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const GRADES: { grade: VocabGrade; label: string; className: string }[] = [
  { grade: "again", label: "Again", className: "border-destructive/50 text-destructive hover:bg-destructive/10" },
  { grade: "hard", label: "Hard", className: "border-amber-500/50 text-amber-600 hover:bg-amber-500/10" },
  { grade: "good", label: "Good", className: "border-emerald-500/50 text-emerald-600 hover:bg-emerald-500/10" },
  { grade: "easy", label: "Easy", className: "border-primary/50 text-primary hover:bg-primary/10" },
];

interface VocabTrainerProps {
  userId?: number;
  onScored?: () => void;
}

export function VocabTrainer({ userId, onScored }: VocabTrainerProps) {
  const { data: summary, isLoading } = useLearningSummary(userId);
  const saveReview = useSaveVocabReview();

  const [queue, setQueue] = useState<VocabWord[]>([]);
  const [position, setPosition] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const bootedRef = useRef(false);

  const startSession = useCallback(() => {
    const now = Date.now();
    const tracked = new Map((summary?.vocab ?? []).map((v) => [v.wordId, v]));
    const due = QURAN_VOCAB.filter((w) => {
      const t = tracked.get(w.id);
      return t ? !t.dueAt || new Date(t.dueAt).getTime() <= now : false;
    });
    const fresh = QURAN_VOCAB.filter((w) => !tracked.has(w.id));
    setQueue([...shuffle(due), ...shuffle(fresh)].slice(0, SESSION_SIZE));
    setPosition(0);
    setRevealed(false);
  }, [summary]);

  useEffect(() => {
    if (!bootedRef.current && summary) {
      bootedRef.current = true;
      startSession();
    }
  }, [summary, startSession]);

  const grade = (value: VocabGrade) => {
    const word = queue[position];
    if (!word || !userId) return;
    saveReview.mutate(
      {
        userId,
        wordId: word.id,
        arabic: word.arabic,
        transliteration: word.transliteration,
        meaning: word.meaning,
        grade: value,
      },
      { onSuccess: () => onScored?.() }
    );
    setRevealed(false);
    setPosition((p) => p + 1);
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[240px] items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading your vocabulary…
      </div>
    );
  }

  const word = queue[position];

  if (!word) {
    return (
      <Card className="border-gold/25 bg-hero-gradient text-white islamic-pattern">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <Sparkles className="h-8 w-8 text-gold" />
          <p className="font-display text-lg font-semibold">
            {queue.length ? "Session complete" : "Nothing due right now"}
          </p>
          <p className="max-w-sm text-sm text-white/80">
            {queue.length
              ? "Great work — your words are scheduled for review at the right time."
              : "You have reviewed all your words for today. Come back when they are due."}
          </p>
          <Button variant="secondary" className="mt-2" onClick={startSession} data-testid="button-new-vocab-session">
            <RotateCcw className="mr-2 h-4 w-4" /> Start a session
          </Button>
        </CardContent>
      </Card>
    );
  }

  const progressPercent = Math.round((position / Math.max(1, queue.length)) * 100);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Word {position + 1} of {queue.length}
        </span>
        <span>{summary?.stats.wordsDue ?? 0} due today</span>
      </div>
      <Progress value={progressPercent} className="h-1.5" />

      <Card className="border-border">
        <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
          <p dir="rtl" className="font-arabic text-4xl leading-snug text-foreground sm:text-5xl">
            {word.arabic}
          </p>
          <p className="text-sm font-medium text-muted-foreground">{word.transliteration}</p>

          {revealed ? (
            <p className="mt-2 font-display text-lg font-semibold text-primary">{word.meaning}</p>
          ) : (
            <Button
              variant="outline"
              onClick={() => setRevealed(true)}
              data-testid="button-reveal-meaning"
              className="mt-2"
            >
              <Eye className="mr-2 h-4 w-4" /> Reveal meaning
            </Button>
          )}
        </CardContent>
      </Card>

      {revealed && (
        <div className="grid grid-cols-4 gap-2">
          {GRADES.map((g) => (
            <button
              key={g.grade}
              type="button"
              onClick={() => grade(g.grade)}
              disabled={saveReview.isPending}
              data-testid={`vocab-grade-${g.grade}`}
              className={`min-h-11 rounded-xl border bg-card px-2 py-3 text-sm font-semibold transition-colors disabled:opacity-60 ${g.className}`}
            >
              {g.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
