import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Bookmark, StickyNote, Trash2 } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettings } from "@/lib/settings";
import { readBookmarks, type BookmarkEntry } from "@/hooks/use-notes";
import type { Surah } from "@shared/schema";

const ALQURAN_CLOUD_API = "https://api.alquran.cloud/v1";
const BOOKMARKS_KEY = "bookmarkedVerses";

export default function Bookmarks() {
  const { settings, toggleTheme } = useSettings();
  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>(() => readBookmarks());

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

  const removeBookmark = (surah: number, ayah: number) => {
    setBookmarks((prev) => {
      const next = prev.filter((entry) => !(entry.surah === surah && entry.ayah === ayah));
      try {
        localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  return (
    <div className="pb-8">
      <TopNav
        title="Bookmarks"
        subtitle="Your saved ayahs"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="quran"
      />

      <section className="page-shell py-10 sm:py-12">
        <div className="animate-fade-up">
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Your Bookmarks
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Revisit the ayahs you saved while reading. Open one to jump straight back to the
            reader.
          </p>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Saved ayahs</p>
            <p className="mt-1 font-display text-3xl font-bold text-gradient-emerald">
              {bookmarks.length}
            </p>
          </div>

          <Link href="/notes">
            <div className="group flex cursor-pointer items-center gap-4 rounded-2xl border border-border bg-card p-5 shadow-card transition-all duration-200 hover:-translate-y-1 hover:shadow-lift">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <StickyNote className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-semibold">Notes &amp; reflections</p>
                <p className="text-xs text-muted-foreground">
                  Review the notes you wrote on ayahs
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>
        </div>
      </section>

      <section className="page-shell pt-2">
        {bookmarks.length === 0 ? (
          <div className="mx-auto max-w-md rounded-3xl border border-border bg-card p-10 text-center shadow-card animate-scale-in">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Bookmark className="h-8 w-8" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold">No bookmarks yet</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Save ayahs while reading the Quran and they will appear here for quick access.
            </p>
            <Link href="/read">
              <span className="mt-6 inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-gradient px-6 py-2.5 text-sm font-medium text-white shadow-card">
                Open the Quran reader
              </span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {bookmarks.map((bookmark) => {
              const surah = surahMap.get(bookmark.surah);
              return (
                <div
                  key={`${bookmark.surah}-${bookmark.ayah}`}
                  className="flex flex-col rounded-2xl border border-border bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-1 hover:shadow-lift"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-gradient font-display text-sm font-bold text-white">
                      {bookmark.surah}
                    </span>
                    <div className="min-w-0">
                      {isLoading ? (
                        <>
                          <Skeleton className="h-4 w-24" />
                          <Skeleton className="mt-1.5 h-3 w-16" />
                        </>
                      ) : (
                        <>
                          <p className="truncate text-sm font-semibold">
                            {surah?.englishName ?? `Surah ${bookmark.surah}`}
                          </p>
                          <p className="text-xs text-muted-foreground">Ayah {bookmark.ayah}</p>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <Link href={`/read?surah=${bookmark.surah}&ayah=${bookmark.ayah}`}>
                      <span className="inline-flex cursor-pointer items-center justify-center rounded-md bg-emerald-gradient px-4 py-2 text-sm font-medium text-white">
                        Open
                      </span>
                    </Link>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => removeBookmark(bookmark.surah, bookmark.ayah)}
                      aria-label={`Remove bookmark for Surah ${bookmark.surah}, Ayah ${bookmark.ayah}`}
                      className="gap-1.5"
                    >
                      <Trash2 className="h-4 w-4" /> Remove
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
