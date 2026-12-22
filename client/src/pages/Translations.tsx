import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ChevronRight, Languages, Search } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettings } from "@/lib/settings";
import { fetchQuranEncTranslations, type QuranEncTranslation } from "@/lib/islamic-content";

const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";

interface Edition {
  identifier: string;
  language: string;
  name: string;
  englishName: string;
  type: string;
  format: string;
}

const LANGUAGE_LABELS: Record<string, string> = {
  ar: "Arabic",
  en: "English",
  ur: "Urdu",
  fr: "French",
  es: "Spanish",
  id: "Indonesian",
  ru: "Russian",
  tr: "Turkish",
  bn: "Bengali",
  fa: "Persian",
  de: "German",
  zh: "Chinese",
  hi: "Hindi",
  ms: "Malay",
  ta: "Tamil",
  sq: "Albanian",
  az: "Azeri",
  bs: "Bosnian",
  bg: "Bulgarian",
  nl: "Dutch",
  ja: "Japanese",
  ko: "Korean",
  ku: "Kurdish",
  ml: "Malayalam",
  no: "Norwegian",
  pt: "Portuguese",
  ro: "Romanian",
  sd: "Sindhi",
  sv: "Swedish",
  sw: "Swahili",
  th: "Thai",
  tt: "Tatar",
  ug: "Uyghur",
  uz: "Uzbek",
};

function languageLabel(code: string) {
  return LANGUAGE_LABELS[code] ?? code.toUpperCase();
}

export default function Translations() {
  const { settings, toggleTheme } = useSettings();
  const [query, setQuery] = useState("");

  // Real translation editions served by the Quran API — no placeholder data.
  const { data: editions, isLoading } = useQuery<Edition[]>({
    queryKey: ["translation-editions"],
    staleTime: 1000 * 60 * 60 * 24,
    queryFn: async () => {
      const res = await fetch(`${ALQURAN_CLOUD_API}/edition?format=text&type=translation`);
      const json = await res.json();
      if (json.code !== 200 || !Array.isArray(json.data)) {
        throw new Error("Failed to load translation editions");
      }
      return json.data as Edition[];
    },
  });

  const languages = useMemo(() => {
    const set = new Map<string, number>();
    (editions ?? []).forEach((edition) => {
      set.set(edition.language, (set.get(edition.language) ?? 0) + 1);
    });
    return Array.from(set.entries()).sort((a, b) => b[1] - a[1]);
  }, [editions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = editions ?? [];
    if (!q) return list;
    return list.filter(
      (edition) =>
        edition.englishName.toLowerCase().includes(q) ||
        edition.name.toLowerCase().includes(q) ||
        edition.identifier.toLowerCase().includes(q) ||
        languageLabel(edition.language).toLowerCase().includes(q)
    );
  }, [editions, query]);

  // QuranEnc editions (Islamic Content Service) — richer set of languages, some
  // with per-ayah translated recitation audio.
  const { data: quranEnc, isLoading: isEncLoading } = useQuery<QuranEncTranslation[]>({
    queryKey: ["quranenc-translations"],
    staleTime: 1000 * 60 * 60 * 24,
    queryFn: () => fetchQuranEncTranslations(),
  });

  const encFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = quranEnc ?? [];
    if (!q) return list;
    return list.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.key.toLowerCase().includes(q) ||
        t.language_iso_code.toLowerCase().includes(q)
    );
  }, [quranEnc, query]);

  return (
    <div className="pb-8">
      <TopNav
        title="Translations"
        subtitle="Read the Quran in your language"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="translations"
      />

      <section className="page-shell py-10 sm:py-12">
        <div className="animate-fade-up text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient shadow-card ring-1 ring-gold/40">
            <Languages className="h-7 w-7 text-white" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Quran Translations
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Explore authentic translations of the Noble Quran in dozens of languages. Open any
            edition to begin reading.
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Editions</p>
            <p className="mt-1 font-display text-3xl font-bold text-gradient-brand">
              {editions ? editions.length : "—"}
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Languages</p>
            <p className="mt-1 font-display text-3xl font-bold text-gradient-gold">
              {editions ? languages.length : "—"}
            </p>
          </div>
          <Link href="/read">
            <div className="group flex h-full cursor-pointer items-center gap-4 rounded-2xl border border-border bg-card p-5 shadow-card transition-all duration-200 hover:-translate-y-1 hover:shadow-lift">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <BookOpen className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-semibold">Open the reader</p>
                <p className="text-xs text-muted-foreground">Arabic with translation &amp; audio</p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>
        </div>
      </section>

      <section className="page-shell pt-2">
        <div className="relative mb-6 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search translations or languages…"
            aria-label="Search translations"
            className="h-11 rounded-full pl-9"
          />
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-border bg-card p-5 shadow-card">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="mt-2.5 h-3 w-1/3" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
            <p className="text-sm text-muted-foreground">No translations match your search.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((edition) => (
              <Link key={edition.identifier} href="/read">
                <div className="group flex h-full cursor-pointer items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-gold/10 font-display text-sm font-bold text-foreground/80">
                    {edition.language.toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{edition.englishName}</p>
                    <p className="truncate text-xs text-muted-foreground" dir="auto">
                      {edition.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {languageLabel(edition.language)}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="page-shell pt-10">
        <div className="mb-6">
          <h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">QuranEnc editions</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Translations from the Islamic Content Service. Open one to read it in the reader — some include
            per-ayah audio.
          </p>
        </div>

        {isEncLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-border bg-card p-5 shadow-card">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="mt-2.5 h-3 w-1/3" />
              </div>
            ))}
          </div>
        ) : encFiltered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
            <p className="text-sm text-muted-foreground">No QuranEnc translations match your search.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {encFiltered.map((t) => (
              <Link key={t.key} href={`/read?surah=1&quranenc=${encodeURIComponent(t.key)}`}>
                <div className="group flex h-full cursor-pointer items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-gold/10 font-display text-sm font-bold text-foreground/80">
                    {t.language_iso_code.toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{t.title}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground" dir="auto">
                      {t.description}
                    </p>
                    {t.audio_path && (
                      <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-primary/80">
                        Ayah audio
                      </p>
                    )}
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
