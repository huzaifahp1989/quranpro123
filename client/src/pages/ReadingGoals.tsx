import { useMemo } from "react";
import { Link } from "wouter";
import { Award, BookOpen, CalendarDays, ChevronRight, Flame, Target, TrendingUp } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Progress } from "@/components/ui/progress";
import { useSettings } from "@/lib/settings";
import { useReadingLog, toDayKey } from "@/hooks/use-reading-log";

const TOTAL_QURAN_AYAHS = 6236;

export default function ReadingGoals() {
  const { settings, toggleTheme } = useSettings();
  const { log, todayCount, streak, totalAyahs } = useReadingLog();

  const completionPercent = Math.min(100, Math.round((totalAyahs / TOTAL_QURAN_AYAHS) * 100));
  const goalPercent =
    settings.dailyGoal > 0 ? Math.min(100, Math.round((todayCount / settings.dailyGoal) * 100)) : 0;

  const remainingAyahs = Math.max(0, TOTAL_QURAN_AYAHS - totalAyahs);

  const last14Days = useMemo(() => {
    const days: { key: string; label: string; count: number }[] = [];
    const today = new Date();
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = toDayKey(d);
      days.push({
        key,
        label: d.toLocaleDateString(undefined, { weekday: "narrow" }),
        count: log[key] ?? 0,
      });
    }
    return days;
  }, [log]);

  const maxDay = Math.max(1, ...last14Days.map((d) => d.count));
  const activeDays = last14Days.filter((d) => d.count > 0).length;
  const twoWeekTotal = last14Days.reduce((sum, d) => sum + d.count, 0);

  const stats = [
    { label: "Ayahs today", value: todayCount, icon: BookOpen, accent: "text-primary" },
    { label: "Current streak", value: `${streak}d`, icon: Flame, accent: "text-gold" },
    { label: "Total ayahs read", value: totalAyahs, icon: TrendingUp, accent: "text-primary" },
    { label: "Active days (14d)", value: activeDays, icon: CalendarDays, accent: "text-gold" },
  ];

  return (
    <div className="pb-8">
      <TopNav
        title="Reading Goals"
        subtitle="Track your progress through the Quran"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="goals"
      />

      <section className="page-shell py-10 sm:py-12">
        <div className="animate-fade-up text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-gradient shadow-card ring-1 ring-gold/40">
            <Target className="h-7 w-7 text-white" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Your Reading Goals
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Set a daily goal, build a steady habit and watch your journey through the Quran grow.
          </p>
        </div>

        {/* Daily goal */}
        <div className="mt-8 rounded-3xl border border-border bg-card p-5 shadow-card sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-gradient text-white">
                <Target className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display text-base font-semibold">Daily goal</p>
                <p className="text-xs text-muted-foreground">
                  {todayCount} of {settings.dailyGoal} ayahs today
                </p>
              </div>
            </div>
            <Link href="/settings">
              <span className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent">
                Adjust goal
                <ChevronRight className="h-4 w-4" />
              </span>
            </Link>
          </div>
          <Progress value={goalPercent} className="mt-5 h-2.5" />
          <p className="mt-2 text-right text-xs font-medium text-muted-foreground">
            {goalPercent}% complete
          </p>
        </div>

        {/* Stats */}
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <stat.icon className={`h-5 w-5 ${stat.accent}`} />
              <p className="mt-3 font-display text-2xl font-bold">{stat.value}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* 14 day activity */}
        <div className="mt-6 rounded-3xl border border-border bg-card p-5 shadow-card sm:p-7">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-display text-base font-semibold">Last 14 days</p>
              <p className="text-xs text-muted-foreground">{twoWeekTotal} ayahs in two weeks</p>
            </div>
            <CalendarDays className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="mt-5 flex h-32 items-end justify-between gap-1.5 sm:gap-2">
            {last14Days.map((day) => (
              <div key={day.key} className="flex flex-1 flex-col items-center gap-1.5">
                <div
                  className="w-full rounded-t-md bg-emerald-gradient transition-all duration-300"
                  style={{ height: `${Math.max(4, (day.count / maxDay) * 100)}%`, opacity: day.count ? 1 : 0.15 }}
                  title={`${day.count} ayahs`}
                />
                <span className="text-[10px] text-muted-foreground">{day.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Quran completion tracker */}
        <div className="mt-6 rounded-3xl border border-gold/25 bg-hero-gradient p-5 text-white shadow-lift sm:p-8 islamic-pattern">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/30">
              <Award className="h-6 w-6" />
            </span>
            <div>
              <p className="font-display text-lg font-semibold">Quran completion</p>
              <p className="text-xs text-white/70">Your lifetime progress through all 6,236 ayahs</p>
            </div>
          </div>
          <p className="mt-6 font-display text-4xl font-bold sm:text-5xl">{completionPercent}%</p>
          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-gold-gradient transition-all duration-500"
              style={{ width: `${Math.max(completionPercent, 1)}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-white/80">
            <span>{totalAyahs.toLocaleString()} ayahs read</span>
            <span>{remainingAyahs.toLocaleString()} remaining</span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/read">
            <span className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-emerald-gradient px-6 py-3 text-sm font-semibold text-white shadow-card transition-transform active:scale-[0.98]">
              <BookOpen className="h-4 w-4" /> Continue reading
            </span>
          </Link>
          <Link href="/hifz">
            <span className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold shadow-card transition-transform active:scale-[0.98]">
              Plan your hifz <ChevronRight className="h-4 w-4" />
            </span>
          </Link>
        </div>
      </section>
    </div>
  );
}
