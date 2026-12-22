import { Link } from "wouter";
import { Layers, ChevronRight } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { useSettings } from "@/lib/settings";
import { allJuz } from "@shared/schema";

export default function JuzIndex() {
  const { settings, toggleTheme } = useSettings();

  return (
    <div className="pb-8">
      <TopNav
        title="30 Juz"
        subtitle="The Quran in thirty parts"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="juz"
      />

      <section className="page-shell py-10 sm:py-12">
        <div className="animate-fade-up text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-gradient shadow-card ring-1 ring-gold/40">
            <Layers className="h-7 w-7 text-white" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            The Thirty Juz
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            The Quran is divided into thirty equal parts (Juz) so it can be read comfortably over a
            month. Choose a Juz to begin reading.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {allJuz.map((juz) => (
            <Link key={juz.number} href={`/read?juz=${juz.number}`}>
              <div className="group flex h-full cursor-pointer items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-gradient font-display text-lg font-bold text-white shadow-card">
                  {juz.number}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="arabic-display text-xl text-foreground" lang="ar" dir="rtl">
                    {juz.arabicName}
                  </p>
                  <p className="truncate text-sm font-semibold">{juz.name}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    Surah {juz.startSurah}:{juz.startAyah} → {juz.endSurah}:{juz.endAyah}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
