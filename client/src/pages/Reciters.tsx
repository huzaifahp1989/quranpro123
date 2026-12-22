import { useMemo, useState } from "react";
import { Link } from "wouter";
import { Heart, Loader2, Search } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useSettings } from "@/lib/settings";
import { useReciterCatalog, type CatalogReciter } from "@/lib/reciters";
import {
  readFavouriteReciters,
  toggleFavouriteReciter,
  type FavouriteReciter,
} from "@/lib/audio-prefs";
import { cn } from "@/lib/utils";

// "Mishary Rashid Alafasy" -> "MR"; drops "(...)" qualifiers before taking initials.
function initialsFor(name: string): string {
  return name
    .split(" ")
    .filter((part) => part && !part.startsWith("("))
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

type SourceFilter = "all" | "ayah" | "surah";

const SOURCE_FILTERS: { id: SourceFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "ayah", label: "Ayah-by-ayah" },
  { id: "surah", label: "Full surah" },
];

interface ReciterCardProps {
  reciter: CatalogReciter;
  isFavourite: boolean;
  onToggle: (identifier: string) => void;
}

function ReciterCard({ reciter, isFavourite, onToggle }: ReciterCardProps) {
  return (
    // Note: the favourite button is a sibling of the Link (not nested) so a real
    // <button> never renders inside an <a>.
    <div className="group relative rounded-2xl border border-border bg-card shadow-card transition-all duration-200 hover:-translate-y-1 hover:shadow-lift">
      <button
        type="button"
        onClick={() => onToggle(reciter.identifier)}
        aria-pressed={isFavourite}
        aria-label={
          isFavourite
            ? `Remove ${reciter.name} from favourites`
            : `Add ${reciter.name} to favourites`
        }
        className={cn(
          "absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background/80 backdrop-blur transition-colors hover:bg-accent",
          isFavourite ? "text-destructive" : "text-muted-foreground"
        )}
      >
        <Heart className={cn("h-4 w-4", isFavourite && "fill-current")} />
      </button>

      <Link href={`/listen?reciter=${reciter.identifier}`}>
        <div className="flex cursor-pointer items-center gap-3 p-4 pr-14">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-gradient font-display font-bold text-white">
            {initialsFor(reciter.name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{reciter.name}</p>
            {reciter.style && (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{reciter.style}</p>
            )}
            {reciter.source === "surah" && (
              <span className="mt-1.5 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                Full surah
              </span>
            )}
          </div>
        </div>
      </Link>
    </div>
  );
}

export default function Reciters() {
  const { settings, toggleTheme } = useSettings();
  const { catalog, isLoading } = useReciterCatalog();
  const [query, setQuery] = useState("");
  const [activeSource, setActiveSource] = useState<SourceFilter>("all");
  const [favourites, setFavourites] = useState<FavouriteReciter[]>(() =>
    readFavouriteReciters()
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((reciter) => {
      const matchesSource = activeSource === "all" || reciter.source === activeSource;
      const matchesQuery =
        !q ||
        reciter.name.toLowerCase().includes(q) ||
        (reciter.style ?? "").toLowerCase().includes(q);
      return matchesSource && matchesQuery;
    });
  }, [catalog, query, activeSource]);

  const favouriteIds = useMemo(
    () => new Set(favourites.map((favourite) => favourite.identifier)),
    [favourites]
  );

  const favouriteReciters = useMemo(
    () => catalog.filter((reciter) => favouriteIds.has(reciter.identifier)),
    [catalog, favouriteIds]
  );

  const handleToggleFavourite = (identifier: string) => {
    toggleFavouriteReciter(identifier);
    setFavourites(readFavouriteReciters());
  };

  const clearFilters = () => {
    setQuery("");
    setActiveSource("all");
  };

  return (
    <div className="pb-8">
      <TopNav
        title="Reciters"
        subtitle="Listen to the Quran recited by world-class qaris"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="quran"
      />

      <section className="page-shell py-10 sm:py-12">
        <div className="animate-fade-up">
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Quran Reciters
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Browse {catalog.length} qaris and choose the recitation that helps you connect
            with the Quran. Search by name or rewaya, or filter by how they are recited.
          </p>

          <div className="relative mt-6 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search reciters by name or rewaya"
              aria-label="Search reciters"
              className="h-11 rounded-full pl-9"
            />
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {SOURCE_FILTERS.map((filter) => {
              const active = activeSource === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setActiveSource(filter.id)}
                  aria-pressed={active}
                  className={cn(
                    "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "border-transparent bg-emerald-gradient text-white"
                      : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {favouriteReciters.length > 0 && (
        <section className="page-shell pb-4">
          <h2 className="font-display text-lg font-semibold">Favourites</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {favouriteReciters.map((reciter) => (
              <ReciterCard
                key={reciter.identifier}
                reciter={reciter}
                isFavourite
                onToggle={handleToggleFavourite}
              />
            ))}
          </div>
        </section>
      )}

      <section className="page-shell pt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">All reciters</h2>
          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isLoading
              ? `Loading more… ${catalog.length} so far`
              : `${filtered.length} of ${catalog.length}`}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-border bg-card p-10 text-center shadow-card animate-scale-in">
            <p className="font-display text-lg font-semibold">No reciters found</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try a different name or clear the filters to see everyone.
            </p>
            <Button className="mt-4" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((reciter) => (
              <ReciterCard
                key={reciter.identifier}
                reciter={reciter}
                isFavourite={favouriteIds.has(reciter.identifier)}
                onToggle={handleToggleFavourite}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
