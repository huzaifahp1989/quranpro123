import { useMemo, useState } from "react";
import { ListMusic, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { type Surah } from "@shared/schema";
import { cn } from "@/lib/utils";

/** Searchable surah chooser (right-side drawer) shared by the listening pages. */
export function SurahPicker({
  surahs,
  selected,
  onSelect,
}: {
  surahs?: Surah[];
  selected: number;
  onSelect: (n: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const list = surahs ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.englishName.toLowerCase().includes(q) ||
        s.englishNameTranslation.toLowerCase().includes(q) ||
        String(s.number) === q ||
        s.name.includes(query.trim())
    );
  }, [surahs, query]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Choose a surah"
          className="flex h-11 w-full items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium transition-colors hover:bg-accent"
        >
          <ListMusic className="h-4 w-4 shrink-0 text-primary" />
          <span className="truncate">Choose a surah</span>
        </button>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-display">Select a Surah</SheetTitle>
        </SheetHeader>
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or number"
            aria-label="Search surahs"
            className="h-11 rounded-full pl-9"
          />
        </div>
        <div className="scrollbar-thin mt-3 -mx-2 flex-1 overflow-y-auto px-2">
          {filtered.map((surah) => (
            <button
              key={surah.number}
              type="button"
              onClick={() => {
                onSelect(surah.number);
                setOpen(false);
                setQuery("");
              }}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-accent",
                surah.number === selected && "bg-primary/10"
              )}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 font-display text-xs font-bold text-primary">
                {surah.number}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">
                  {surah.englishName}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {surah.englishNameTranslation} · {surah.numberOfAyahs} ayahs
                </span>
              </span>
              <span className="arabic-display shrink-0 text-base text-muted-foreground" dir="rtl">
                {surah.name.replace(/^سُورَةُ\s*/, "")}
              </span>
            </button>
          ))}
          {surahs && filtered.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              No surahs match “{query}”.
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
