import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Baby,
  BookKey,
  BookOpen,
  Bookmark,
  Brain,
  Flame,
  GraduationCap,
  Headphones,
  Play,
  Quote,
  Scroll,
  Search,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettings } from "@/lib/settings";
import { useReadingLog } from "@/hooks/use-reading-log";
import { readRecentlyPlayed } from "@/lib/audio-prefs";
import { type Surah } from "@shared/schema";
import { useReciterCatalog, findReciter } from "@/lib/reciters";
import { cn } from "@/lib/utils";

const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";
const TOTAL_AYAHS = 6236;

interface AyahCard {
  arabic: string;
  english: string;
  surahName: string;
  surahArabic: string;
  surahNumber: number;
  numberInSurah: number;
}

async function fetchAyah(ref: string | number): Promise<AyahCard> {
  const res = await fetch(`${ALQURAN_CLOUD_API}/ayah/${ref}/editions/quran-uthmani,en.sahih`);
  const json = await res.json();
  if (json.code !== 200 || !Array.isArray(json.data)) {
    throw new Error("Failed to load ayah");
  }
  const [arabicEdition, englishEdition] = json.data;
  return {
    arabic: arabicEdition.text as string,
    english: englishEdition.text as string,
    surahName: englishEdition.surah.englishName,
    surahArabic: englishEdition.surah.name,
    surahNumber: englishEdition.surah.number,
    numberInSurah: englishEdition.numberInSurah,
  };
}

function LinkButton({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href}>
      <span
        className={cn(
          "inline-flex cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold transition-all duration-200 active:scale-[0.98]",
          className
        )}
      >
        {children}
      </span>
    </Link>
  );
}

function Section({
  title,
  subtitle,
  action,
  children,
  tinted,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  tinted?: boolean;
}) {
  return (
    <section className={cn("py-8 sm:py-12", tinted && "bg-muted/40")}>
      <div className="page-shell">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>
            {subtitle && (
              <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground sm:text-base">
                {subtitle}
              </p>
            )}
          </div>
          {action}
        </div>
        {children}
      </div>
    </section>
  );
}

const popularSurahNumbers = [1, 2, 18, 36, 55, 56, 67, 112];

const reminders = [
  {
    text: "So remember Me; I will remember you.",
    reference: "Al-Baqarah 2:152",
  },
  {
    text: "Indeed, with hardship comes ease.",
    reference: "Ash-Sharh 94:6",
  },
  {
    text: "Verily, in the remembrance of Allah do hearts find rest.",
    reference: "Ar-Ra'd 13:28",
  },
];

const learningResources = [
  { name: "Learning Center", href: "/learn", icon: Sparkles, description: "Games, vocabulary, tajweed & daily challenges" },
  { name: "Memorize", href: "/memorize", icon: Brain, description: "Build and strengthen your hifz" },
  { name: "Hifz Planner", href: "/hifz", icon: Target, description: "Set a schedule that fits your day" },
  { name: "Learning Paths", href: "/paths", icon: GraduationCap, description: "Structured study journeys" },
  { name: "Quran Dictionary", href: "/dictionary", icon: Search, description: "Understand every word" },
  { name: "Kids Learning", href: "/kids", icon: Baby, description: "Gentle lessons for young readers" },
  { name: "Hadith", href: "/hadith", icon: BookOpen, description: "Authentic collections to explore" },
  { name: "Fiqh & Laws", href: "/fiqh", icon: BookKey, description: "Practical Islamic guidance" },
  { name: "Quranic Stories", href: "/stories", icon: Scroll, description: "Lessons from the prophets" },
];

export default function Home() {
  const { settings, toggleTheme } = useSettings();
  const { lastRead, todayCount, streak, totalAyahs } = useReadingLog();
  const { catalog } = useReciterCatalog();
  const [recent, setRecent] = useState(() => readRecentlyPlayed());

  useEffect(() => {
    setRecent(readRecentlyPlayed());
  }, []);

  const dailyRef = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86400000);
    return ((dayOfYear * 137) % TOTAL_AYAHS) + 1;
  }, []);

  const { data: surahs } = useQuery<Surah[]>({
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

  const { data: heroAyah, isLoading: heroAyahLoading } = useQuery<AyahCard>({
    queryKey: ["ayah", "1:1"],
    staleTime: Infinity,
    queryFn: () => fetchAyah("1:1"),
  });

  const { data: dailyAyah, isLoading: dailyAyahLoading } = useQuery<AyahCard>({
    queryKey: ["ayah", dailyRef],
    staleTime: 1000 * 60 * 60,
    queryFn: () => fetchAyah(dailyRef),
  });

  const popularSurahs = useMemo(
    () => (surahs ?? []).filter((s) => popularSurahNumbers.includes(s.number)),
    [surahs]
  );

  // Keeps the loading skeleton and the real cards in a single list type.
  const popularList: (Surah | undefined)[] = popularSurahs.length
    ? popularSurahs
    : Array.from({ length: 8 });

  const goal = settings.dailyGoal || 10;
  const goalPercent = Math.min(100, Math.round((todayCount / goal) * 100));
  const completionPercent = Math.min(100, (totalAyahs / TOTAL_AYAHS) * 100);
  const favouriteReciters = catalog.slice(0, 8);

  const surahLabel = (n: number) => surahs?.find((s) => s.number === n)?.englishName ?? `Surah ${n}`;

  return (
    <div className="pb-8">
      <TopNav
        title="Home"
        subtitle="Your journey with the Holy Quran"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="quran"
      />

      {/* ---------------- Hero ---------------- */}
      <section className="relative isolate overflow-hidden bg-hero-gradient text-white">
        <div className="islamic-pattern absolute inset-0 opacity-70" aria-hidden="true" />
        <div
          className="absolute -left-24 -top-28 h-72 w-72 rounded-full bg-gold/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-32 right-0 h-80 w-80 rounded-full bg-blue-400/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="page-shell relative py-8 sm:py-16 lg:py-24">
          <div className="grid items-center gap-7 sm:gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
            <div className="animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium backdrop-blur">
                <Sparkles className="h-3.5 w-3.5 text-gold" />
                114 Surahs · 30 Juz · 17 Reciters
              </span>

              <h1 className="mt-4 font-display text-[1.9rem] font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
                Your Journey With The <span className="text-gradient-gold">Holy Quran</span>
              </h1>

              <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/80 sm:mt-5 sm:text-lg">
                Read, listen, learn and connect with the words of Allah.
              </p>

              <div className="mt-6 flex flex-wrap gap-3 sm:mt-8">
                <LinkButton
                  href="/read"
                  className="h-12 bg-white px-6 text-forest shadow-lift hover:bg-white/90"
                >
                  <BookOpen className="h-4 w-4" />
                  Read Quran
                </LinkButton>
                <LinkButton
                  href="/listen"
                  className="h-12 border border-white/25 bg-white/10 px-6 text-white backdrop-blur hover:bg-white/20"
                >
                  <Headphones className="h-4 w-4" />
                  Listen to Quran
                </LinkButton>
                <LinkButton
                  href="/listen-sync"
                  className="h-12 border border-white/25 bg-white/10 px-6 text-white backdrop-blur hover:bg-white/20"
                >
                  <Sparkles className="h-4 w-4" />
                  Follow Along
                </LinkButton>
              </div>

              <dl className="mt-7 grid max-w-lg grid-cols-3 gap-3 border-t border-white/15 pt-5 sm:mt-10 sm:gap-4 sm:pt-6">
                {[
                  { value: "6,236", label: "Ayahs" },
                  { value: "30", label: "Juz" },
                  { value: "17", label: "Reciters" },
                ].map((stat) => (
                  <div key={stat.label}>
                    <dt className="text-[11px] uppercase tracking-wider text-white/60">
                      {stat.label}
                    </dt>
                    <dd className="font-display text-xl font-bold sm:text-2xl">{stat.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Featured verse */}
            <div className="animate-fade-up anim-delay-200">
              <div className="relative rounded-3xl border border-white/15 bg-white/10 p-5 shadow-lift backdrop-blur-xl sm:p-8">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gold">
                    <Quote className="h-3.5 w-3.5" />
                    Featured Verse
                  </span>
                  {heroAyah && (
                    <span className="rounded-full border border-white/20 px-2.5 py-0.5 text-[11px] text-white/80">
                      {heroAyah.surahName} {heroAyah.surahNumber}:{heroAyah.numberInSurah}
                    </span>
                  )}
                </div>

                {heroAyahLoading || !heroAyah ? (
                  <div className="mt-5 space-y-4">
                    <Skeleton className="h-10 w-full bg-white/20" />
                    <Skeleton className="h-4 w-4/5 bg-white/15" />
                    <Skeleton className="h-4 w-3/5 bg-white/15" />
                  </div>
                ) : (
                  <>
                    <p
                      className="arabic-display mt-4 text-right text-xl leading-[2.1] text-white sm:mt-5 sm:text-3xl"
                      dir="rtl"
                      lang="ar"
                    >
                      {heroAyah.arabic}
                    </p>
                    <p className="mt-4 text-sm leading-relaxed text-white/85 sm:mt-5 sm:text-base">
                      “{heroAyah.english}”
                    </p>
                    <div className="mt-5 flex flex-wrap items-center gap-3 sm:mt-6">
                      <LinkButton
                        href={`/read?surah=${heroAyah.surahNumber}&ayah=${heroAyah.numberInSurah}`}
                        className="h-10 bg-white/95 px-4 text-forest hover:bg-white"
                      >
                        Read this surah
                        <ArrowRight className="h-4 w-4" />
                      </LinkButton>
                      <LinkButton
                        href="/listen"
                        className="h-10 border border-white/25 bg-white/10 px-4 text-white hover:bg-white/20"
                      >
                        <Play className="h-4 w-4" />
                        Listen
                      </LinkButton>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Continue reading + progress ---------------- */}
      <section className="page-shell -mt-6 sm:-mt-8">
        <div className="grid gap-4 sm:gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          {/* Continue reading */}
          <div className="animate-scale-in rounded-3xl border border-border bg-card p-4 shadow-card sm:p-6">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
              <BookOpen className="h-4 w-4" />
              Continue Reading
            </div>

            {lastRead ? (
              <>
                <h3 className="mt-3 font-display text-xl font-bold tracking-tight sm:text-2xl">
                  {surahLabel(lastRead.surah)}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Ayah {lastRead.ayah} · pick up exactly where you left off
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <LinkButton
                    href={`/read?surah=${lastRead.surah}&ayah=${lastRead.ayah}`}
                    className="h-11 bg-brand-gradient px-5 text-white shadow-card hover:opacity-95"
                  >
                    Resume reading
                    <ArrowRight className="h-4 w-4" />
                  </LinkButton>
                  <LinkButton
                    href="/bookmarks"
                    className="h-11 border border-border bg-background px-5 text-foreground hover:bg-accent"
                  >
                    <Bookmark className="h-4 w-4" />
                    Bookmarks
                  </LinkButton>
                </div>
              </>
            ) : (
              <>
                <h3 className="mt-3 font-display text-xl font-bold tracking-tight sm:text-2xl">
                  Start your journey
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Begin with Al-Fatihah and your progress will appear here automatically.
                </p>
                <div className="mt-5">
                  <LinkButton
                    href="/read?surah=1&ayah=1"
                    className="h-11 bg-brand-gradient px-5 text-white shadow-card hover:opacity-95"
                  >
                    Start reading
                    <ArrowRight className="h-4 w-4" />
                  </LinkButton>
                </div>
              </>
            )}
          </div>

          {/* Daily progress */}
          <div className="animate-scale-in anim-delay-100 rounded-3xl border border-border bg-card p-4 shadow-card sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                <TrendingUp className="h-4 w-4" />
                Today’s Progress
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2.5 py-1 text-xs font-semibold text-gold-foreground dark:text-gold">
                <Flame className="h-3.5 w-3.5" />
                {streak} day streak
              </span>
            </div>

            <div className="mt-5 flex items-baseline gap-2">
              <span className="font-display text-4xl font-bold tracking-tight">{todayCount}</span>
              <span className="text-sm text-muted-foreground">/ {goal} ayahs today</span>
            </div>
            <Progress value={goalPercent} className="mt-4 h-2" />

            <div className="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-5">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Total ayahs read
                </p>
                <p className="font-display text-lg font-bold">{totalAyahs.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Quran completion
                </p>
                <p className="font-display text-lg font-bold">{completionPercent.toFixed(1)}%</p>
              </div>
            </div>
            <Link href="/settings">
              <span className="mt-4 inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline">
                Adjust daily goal
                <ArrowRight className="h-3 w-3" />
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* ---------------- Daily verse ---------------- */}
      <Section
        title="Daily Quran Verse"
        subtitle="A new ayah to reflect on every day."
        tinted
      >
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-card sm:p-8">
          <div className="islamic-pattern pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
          <div className="relative">
            {dailyAyahLoading || !dailyAyah ? (
              <div className="space-y-4">
                <Skeleton className="ml-auto h-10 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : (
              <>
                <p
                  className="arabic-display text-right text-2xl leading-[2.1] sm:text-3xl"
                  dir="rtl"
                  lang="ar"
                >
                  {dailyAyah.arabic}
                </p>
                <p className="mt-5 max-w-3xl text-base leading-relaxed text-foreground/90 sm:text-lg">
                  “{dailyAyah.english}”
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                    {dailyAyah.surahName} · {dailyAyah.surahNumber}:{dailyAyah.numberInSurah}
                  </span>
                  <LinkButton
                    href={`/read?surah=${dailyAyah.surahNumber}&ayah=${dailyAyah.numberInSurah}`}
                    className="h-10 border border-border bg-background px-4 text-foreground hover:bg-accent"
                  >
                    Read in context
                    <ArrowRight className="h-4 w-4" />
                  </LinkButton>
                </div>
              </>
            )}
          </div>
        </div>
      </Section>

      {/* ---------------- Popular surahs ---------------- */}
      <Section
        title="Popular Surahs"
        subtitle="The chapters readers return to most often."
        action={
          <LinkButton
            href="/surahs"
            className="h-10 border border-border bg-background px-4 text-foreground hover:bg-accent"
          >
            All 114 Surahs
            <ArrowRight className="h-4 w-4" />
          </LinkButton>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(popularList).map((surah, i) =>
            surah ? (
              <Link key={surah.number} href={`/read?surah=${surah.number}`}>
                <div className="group flex h-full cursor-pointer flex-col rounded-2xl border border-border bg-card p-5 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift">
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 font-display text-sm font-bold text-primary">
                      {surah.number}
                    </span>
                    <span className="arabic-display text-xl text-muted-foreground" dir="rtl">
                      {surah.name.replace(/^سُورَةُ\s*/, "")}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold tracking-tight">
                    {surah.englishName}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {surah.englishNameTranslation}
                  </p>
                  <div className="mt-auto flex items-center gap-3 pt-4 text-[11px] text-muted-foreground">
                    <span>{surah.numberOfAyahs} ayahs</span>
                    <span className="h-1 w-1 rounded-full bg-border" />
                    <span>{surah.revelationType}</span>
                  </div>
                </div>
              </Link>
            ) : (
              <Skeleton key={i} className="h-40 rounded-2xl" />
            )
          )}
        </div>
      </Section>

      {/* ---------------- Reciters ---------------- */}
      <Section
        title="Featured Reciters"
        subtitle="Listen to the Quran recited by world-renowned qaris."
        tinted
        action={
          <LinkButton
            href="/reciters"
            className="h-10 border border-border bg-background px-4 text-foreground hover:bg-accent"
          >
            All reciters
            <ArrowRight className="h-4 w-4" />
          </LinkButton>
        }
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {favouriteReciters.map((reciter) => (
            <Link key={reciter.identifier} href={`/listen?reciter=${reciter.identifier}`}>
              <div className="group flex h-full cursor-pointer items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-gradient font-display text-sm font-bold text-white">
                  {reciter.name
                    .split(" ")
                    .filter((p) => !p.startsWith("("))
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join("")}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{reciter.name}</span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    {reciter.style}
                  </span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      </Section>

      {/* ---------------- Audio listening ---------------- */}
      <Section
        title="Quran Audio"
        subtitle="Continuous recitation with a full-featured player."
      >
        <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="relative overflow-hidden rounded-3xl bg-brand-gradient p-6 text-white shadow-lift sm:p-8">
            <div className="islamic-pattern absolute inset-0 opacity-50" aria-hidden="true" />
            <div className="relative">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium">
                <Headphones className="h-3.5 w-3.5 text-gold" />
                Listen
              </span>
              <h3 className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                Let the Quran fill your day
              </h3>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/80">
                Choose a surah and a reciter, then listen verse by verse with continuous playback,
                repeat, and speed controls — on desktop and mobile.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <LinkButton
                  href="/listen"
                  className="h-11 bg-white px-5 text-forest hover:bg-white/90"
                >
                  <Play className="h-4 w-4" />
                  Open the player
                </LinkButton>
                <LinkButton
                  href="/reciters"
                  className="h-11 border border-white/25 bg-white/10 px-5 text-white hover:bg-white/20"
                >
                  Browse reciters
                </LinkButton>
              </div>
            </div>
          </div>

          {/* Recently played */}
          <div className="rounded-3xl border border-border bg-card p-6 shadow-card">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
              <Headphones className="h-4 w-4" />
              Recently Played
            </div>
            {recent.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                Nothing yet. Start listening and your recent recitations will show up here.
              </p>
            ) : (
              <ul className="mt-4 space-y-1">
                {recent.slice(0, 4).map((item) => (
                  <li key={`${item.surah}-${item.reciter}`}>
                    <Link href={`/listen?surah=${item.surah}&reciter=${item.reciter}`}>
                      <div className="flex cursor-pointer items-center gap-3 rounded-xl p-2.5 transition-colors hover:bg-accent">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 font-display text-xs font-bold text-primary">
                          {item.surah}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">
                            {surahLabel(item.surah)}
                          </span>
                          <span className="block truncate text-[11px] text-muted-foreground">
                            {findReciter(catalog, item.reciter)?.name ?? item.reciter}
                          </span>
                        </span>
                        <Play className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Section>

      {/* ---------------- Learning resources ---------------- */}
      <Section
        title="Quran Learning Resources"
        subtitle="Everything you need to study, memorise and understand."
        tinted
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {learningResources.map((resource) => (
            <Link key={resource.href} href={resource.href}>
              <div className="group flex h-full cursor-pointer flex-col rounded-2xl border border-border bg-card p-5 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <resource.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-display text-base font-bold tracking-tight">
                  {resource.name}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {resource.description}
                </p>
                <span className="mt-auto inline-flex items-center gap-1 pt-4 text-xs font-semibold text-primary">
                  Explore
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </Section>

      {/* ---------------- Reminders ---------------- */}
      <Section
        title="Islamic Reminders"
        subtitle="Words to carry with you through the day."
      >
        <div className="grid gap-4 md:grid-cols-3">
          {reminders.map((reminder) => (
            <div
              key={reminder.reference}
              className="relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-card"
            >
              <Quote className="h-6 w-6 text-gold" />
              <p className="mt-4 text-base font-medium leading-relaxed">{reminder.text}</p>
              <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {reminder.reference}
              </p>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
