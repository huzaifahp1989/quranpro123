import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Quote, Sparkles } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettings } from "@/lib/settings";

const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";

interface Reminder {
  ref: string;
  label: string;
  surah: number;
  ayah: number;
  arabic: string;
  english: string;
}

// Real ayah references used for daily reminders — text is fetched live from the Quran API.
const reminderRefs = [
  { ref: "2:152", label: "Al-Baqarah 2:152", surah: 2, ayah: 152 },
  { ref: "94:6", label: "Ash-Sharh 94:6", surah: 94, ayah: 6 },
  { ref: "13:28", label: "Ar-Ra'd 13:28", surah: 13, ayah: 28 },
  { ref: "3:139", label: "Al-Imran 3:139", surah: 3, ayah: 139 },
  { ref: "65:3", label: "At-Talaq 65:3", surah: 65, ayah: 3 },
  { ref: "39:53", label: "Az-Zumar 39:53", surah: 39, ayah: 53 },
  { ref: "2:286", label: "Al-Baqarah 2:286", surah: 2, ayah: 286 },
  { ref: "17:82", label: "Al-Isra 17:82", surah: 17, ayah: 82 },
];

async function fetchReminder(
  entry: (typeof reminderRefs)[number]
): Promise<Reminder> {
  const res = await fetch(`${ALQURAN_CLOUD_API}/ayah/${entry.ref}/editions/quran-uthmani,en.sahih`);
  const json = await res.json();
  if (json.code !== 200 || !Array.isArray(json.data)) {
    throw new Error("Failed to load reminder");
  }
  const [arabicEdition, englishEdition] = json.data;
  return {
    ...entry,
    arabic: arabicEdition.text as string,
    english: englishEdition.text as string,
  };
}

export default function Reminders() {
  const { settings, toggleTheme } = useSettings();

  const { data: reminders, isLoading } = useQuery<Reminder[]>({
    queryKey: ["islamic-reminders"],
    staleTime: 1000 * 60 * 60,
    queryFn: () => Promise.all(reminderRefs.map(fetchReminder)),
  });

  return (
    <div className="pb-8">
      <TopNav
        title="Reminders"
        subtitle="Quranic reminders for the heart"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="reminders"
      />

      <section className="page-shell py-10 sm:py-12">
        <div className="animate-fade-up text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-gradient shadow-card ring-1 ring-gold/40">
            <Sparkles className="h-7 w-7 text-white" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Islamic Reminders
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Let the words of Allah guide your day. Pause on a verse, reflect and open it in the
            reader.
          </p>
        </div>

        {isLoading ? (
          <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-3xl border border-border bg-card p-6 shadow-card">
                <Skeleton className="h-8 w-3/4" />
                <Skeleton className="mt-4 h-4 w-full" />
                <Skeleton className="mt-2 h-4 w-2/3" />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {(reminders ?? []).map((reminder) => (
              <article
                key={reminder.ref}
                className="group relative flex flex-col overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift sm:p-8"
              >
                <span className="pointer-events-none absolute -right-6 -top-6 opacity-[0.06]">
                  <Quote className="h-32 w-32" />
                </span>
                <p
                  className="arabic-display relative text-right text-[1.6rem] leading-[2.2] text-foreground sm:text-[1.9rem]"
                  lang="ar"
                  dir="rtl"
                >
                  {reminder.arabic}
                </p>
                <p className="relative mt-4 border-l-2 border-gold/50 pl-4 text-sm italic text-muted-foreground sm:text-base">
                  “{reminder.english}”
                </p>
                <div className="relative mt-5 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-foreground/80">
                    {reminder.label}
                  </span>
                  <Link href={`/read?surah=${reminder.surah}&ayah=${reminder.ayah}`}>
                    <span className="inline-flex cursor-pointer items-center gap-1 text-sm font-semibold text-primary transition-colors hover:text-primary/80">
                      Open in reader
                      <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
