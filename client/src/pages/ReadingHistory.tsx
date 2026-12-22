import { useMemo } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ChevronRight, Clock, Headphones, History } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettings } from "@/lib/settings";
import { useReadingLog, toDayKey } from "@/hooks/use-reading-log";
import { readRecentlyPlayed } from "@/lib/audio-prefs";
import { type Surah } from "@shared/schema";
import { useReciterCatalog, findReciter } from "@/lib/reciters";

const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";

export default function ReadingHistory() {
  const { settings, toggleTheme } = useSettings();
  const { log, lastRead, streak, totalAyahs } = useReadingLog();
  const { catalog } = useReciterCatalog();

  // Shares the ["surahs"] cache with the rest of the app.
  const { data: surahs, isLoading } = useQuery<Surah[]>({
    queryKey: ["surahs"],
    staleTime: 1000 * 60 * 60,
    queryFn: async () => {
      const res = await fetch(`${ALQURAN_CLOUD_API}/surah`);
      const json = await res.json();
      if (json.code !== 200 || !json.data) throw new Error("Failed to fetch surahs");
      return json.data.map((s: any) => ({
        number: s.number,
        name: s.name,
        englishName: s.englishName,
        englishNameTranslation: s.englishNameTranslation,
        numberOfAyahs: s.numberOfAyahs,
        revelationType: s.revelationType,
      })) as Surah[];
    },
  });

  const surahMap = useMemo(() => {
    const map = new Map<number, Surah>();
    (surahs ?? []).forEach((surah) => map.set(surah.number, surah));
    return map;
  }, [surahs]);

  const recentDays = useMemo(() => {
    return Object.entries(log)
      .filter(([, count]) => count > 0)
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .slice(0, 14)
      .map(([key, count]) => {
        const date = new Date(`${key}T00:00:00`);
        return {
          key,
          count,
          label: date.toLocaleDateString(undefined, {
            weekday: "short",
            day: "numeric",
            month: "short",
          }),
        };
      });
  }, [log]);

  const recentRecitations = useMemo(() => readRecentlyPlayed().slice(0, 8), []);

  const maxDay = Math.max(1, ...recentDays.map((d) => d.count));

  return (
    <div className="pb-8">
      <TopNav
        title="Reading History"
        subtitle="Your recent activity in the Quran"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="history"
      />

      <section className="page-shell py-10 sm:py-12">
        <div className="animate-fade-up text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-gradient shadow-card ring-1 ring-gold/40">
            <History className="h-7 w-7 text-white" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Reading History
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Pick up where you left off and see how your recitation habit is growing.
          </p>
        </div>

        {/* Summary */}
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Total ayahs read</p>
            <p className="mt-1 font-display text-3xl font-bold text-gradient-emerald">
              {totalAyahs.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Current streak</p>
            <p className="mt-1 font-display text-3xl font-bold text-gradient-gold">{streak} days</p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Days active</p>
            <p className="mt-1 font-display text-3xl font-bold">{recentDays.length}</p>
          </div>
        </div>

        {/* Continue reading */}
        {lastRead && (
          <div className="mt-6 rounded-3xl border border-gold/25 bg-emerald-gradient p-5 text-white shadow-lift islamic-pattern sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/30">
                  <BookOpen className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-xs uppercase tracking-wide text-white/70">Continue reading</p>
                  <p className="font-display text-lg font-semibold">
                    {surahMap.get(lastRead.surah)?.englishName ?? `Surah ${lastRead.surah}`} · Ayah{" "}
                    {lastRead.ayah}
                  </p>
                </div>
              </div>
              <Link href={`/read?surah=${lastRead.surah}&ayah=${lastRead.ayah}`}>
                <span className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-emerald-900 shadow-card transition-transform active:scale-[0.98]">
                  Resume <ChevronRight className="h-4 w-4" />
                </span>
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Daily activity */}
      <section className="page-shell pt-2">
        <h2 className="font-display text-lg font-semibold tracking-tight sm:text-xl">
          Recent reading activity
        </h2>
        {recentDays.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-border bg-card p-10 text-center">
            <Clock className="mx-auto h-6 w-6 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              No reading recorded yet. Open the reader and the ayahs you read will appear here.
            </p>
            <Link href="/read">
              <span className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-emerald-gradient px-6 py-2.5 text-sm font-medium text-white shadow-card">
                Start reading
              </span>
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {recentDays.map((day) => (
              <div
                key={day.key}
                className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-card"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-xs font-semibold text-primary">
                  {day.label.split(" ")[0]}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{day.label}</p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-emerald-gradient"
                      style={{ width: `${Math.max(6, (day.count / maxDay) * 100)}%` }}
                    />
                  </div>
                </div>
                <span className="shrink-0 text-sm font-semibold text-muted-foreground">
                  {day.count} ayahs
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recently played */}
      <section className="page-shell pt-10">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight sm:text-xl">
          <Headphones className="h-5 w-5 text-primary" /> Recently played
        </h2>
        {isLoading ? (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-border bg-card p-4 shadow-card">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="mt-2.5 h-3 w-1/2" />
              </div>
            ))}
          </div>
        ) : recentRecitations.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-border bg-card p-10 text-center">
            <p className="text-sm text-muted-foreground">
              Nothing played yet. Listen to a surah and it will show up here.
            </p>
            <Link href="/listen">
              <span className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-emerald-gradient px-6 py-2.5 text-sm font-medium text-white shadow-card">
                Open the audio library
              </span>
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recentRecitations.map((item) => (
              <Link key={`${item.surah}-${item.reciter}`} href={`/listen?surah=${item.surah}`}>
                <div className="group flex h-full cursor-pointer items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-gradient font-display text-sm font-bold text-white">
                    {item.surah}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {surahMap.get(item.surah)?.englishName ?? `Surah ${item.surah}`}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {findReciter(catalog, item.reciter)?.name ?? item.reciter}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
