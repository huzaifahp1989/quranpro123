import {
  Award,
  BadgeCheck,
  BookMarked,
  CheckCircle2,
  Circle,
  Compass,
  Flame,
  Sparkles,
  Trophy,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { LearningSummary } from "@/hooks/use-learning";

export type LearningTab = "ayah" | "vocab" | "tajweed" | "challenge";

const BADGES: { id: string; label: string; description: string; icon: typeof Award }[] = [
  { id: "first-step", label: "First Step", description: "Finish your first learning round", icon: Sparkles },
  { id: "ayah-explorer", label: "Ayah Explorer", description: "Complete 10 quiz rounds", icon: Compass },
  { id: "word-collector", label: "Word Collector", description: "Review 25 vocabulary words", icon: BookMarked },
  { id: "tajweed-master", label: "Tajweed Master", description: "Score 100% on a tajweed drill", icon: BadgeCheck },
  { id: "week-warrior", label: "Week Warrior", description: "Keep a 7-day learning streak", icon: Flame },
  { id: "point-master", label: "Point Master", description: "Earn 500 learning points", icon: Trophy },
];

const TASKS: { key: "completeAyah" | "vocab" | "tajweed"; label: string; tab: LearningTab }[] = [
  { key: "completeAyah", label: "Play a Complete-the-Ayah round", tab: "ayah" },
  { key: "vocab", label: "Review vocabulary words", tab: "vocab" },
  { key: "tajweed", label: "Finish a tajweed drill", tab: "tajweed" },
];

interface LearningChallengeProps {
  summary?: LearningSummary;
  onGoTo: (tab: LearningTab) => void;
}

export function LearningChallenge({ summary, onGoTo }: LearningChallengeProps) {
  const today = summary?.today;
  const completedTasks = today
    ? [today.completeAyah, today.vocab, today.tajweed].filter(Boolean).length
    : 0;
  const earned = new Set(summary?.badges ?? []);

  return (
    <div className="space-y-5">
      <Card className="border-border">
        <CardContent className="space-y-4 py-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-display text-base font-semibold">Today's challenge</p>
              <p className="text-xs text-muted-foreground">
                {completedTasks} of {TASKS.length} tasks complete
              </p>
            </div>
            <Award className="h-5 w-5 text-gold" />
          </div>
          <Progress value={(completedTasks / TASKS.length) * 100} className="h-2" />

          <div className="grid gap-2.5">
            {TASKS.map((task) => {
              const done = today?.[task.key] ?? false;
              return (
                <button
                  key={task.key}
                  type="button"
                  onClick={() => onGoTo(task.tab)}
                  data-testid={`challenge-task-${task.key}`}
                  className="flex min-h-11 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left transition-colors hover:bg-accent/60 active:bg-accent"
                >
                  {done ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                  ) : (
                    <Circle className="h-5 w-5 shrink-0 text-muted-foreground" />
                  )}
                  <span className={`text-sm font-medium ${done ? "text-muted-foreground line-through" : ""}`}>
                    {task.label}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Points" value={summary?.totalPoints ?? 0} />
        <Stat label="Streak" value={`${summary?.streakDays ?? 0}d`} />
        <Stat label="Rounds" value={summary?.stats.rounds ?? 0} />
        <Stat label="Best score" value={`${summary?.stats.bestScore ?? 0}%`} />
      </div>

      <Card className="border-border">
        <CardContent className="space-y-4 py-6">
          <div className="flex items-center justify-between">
            <p className="font-display text-base font-semibold">Achievements</p>
            <span className="text-xs text-muted-foreground">
              {earned.size}/{BADGES.length} earned
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {BADGES.map((badge) => {
              const isEarned = earned.has(badge.id);
              const Icon = badge.icon;
              return (
                <div
                  key={badge.id}
                  data-testid={`badge-${badge.id}`}
                  className={`flex flex-col items-center gap-2 rounded-2xl border p-4 text-center transition-colors ${
                    isEarned
                      ? "border-gold/40 bg-gold/10"
                      : "border-border bg-card opacity-60"
                  }`}
                >
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-full ${
                      isEarned ? "bg-gold-gradient text-white" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <p className="text-sm font-semibold">{badge.label}</p>
                  <p className="text-[11px] leading-tight text-muted-foreground">{badge.description}</p>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 text-center shadow-card">
      <p className="font-display text-xl font-bold">{value}</p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}
