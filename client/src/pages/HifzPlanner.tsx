import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Brain, Plus, Trash2, CheckCircle2, Eye, EyeOff, CalendarClock, Flame, Loader2, RotateCcw } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSettings } from "@/lib/settings";
import { useHifz, REVIEW_INTERVALS } from "@/hooks/use-hifz";
import { useReadingLog, toDayKey } from "@/hooks/use-reading-log";
import { Surah } from "@shared/schema";

const API = "https://api.alquran.cloud/v1";

export default function HifzPlanner() {
  const { settings, toggleTheme } = useSettings();
  const hifz = useHifz();
  const { log, streak } = useReadingLog();

  const [surah, setSurah] = useState(1);
  const [startAyah, setStartAyah] = useState(1);
  const [endAyah, setEndAyah] = useState(7);

  const [practiceId, setPracticeId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());

  const { data: surahs } = useQuery<Surah[]>({
    queryKey: ["hifz-surahs"],
    staleTime: Infinity,
    queryFn: async () => {
      const res = await fetch(`${API}/surah`);
      const json = await res.json();
      return (json.data || []).map((s: any) => ({
        number: s.number,
        name: s.name,
        englishName: s.englishName,
        englishNameTranslation: s.englishNameTranslation,
        numberOfAyahs: s.numberOfAyahs,
        revelationType: s.revelationType,
      }));
    },
  });

  const currentSurah = surahs?.find((s) => s.number === surah);
  const maxAyah = currentSurah?.numberOfAyahs || 7;

  useEffect(() => {
    if (endAyah > maxAyah) setEndAyah(maxAyah);
  }, [maxAyah]);

  const practicePortion = hifz.portions.find((p) => p.id === practiceId) || null;

  const { data: practiceVerses, isLoading: practiceLoading } = useQuery({
    queryKey: ["hifz-practice", practicePortion?.surah],
    enabled: Boolean(practicePortion),
    queryFn: async () => {
      const res = await fetch(`${API}/surah/${practicePortion!.surah}/editions/quran-uthmani,en.sahih`);
      const json = await res.json();
      const [arabic, english] = json.data;
      return arabic.ayahs.map((a: any, i: number) => ({
        numberInSurah: a.numberInSurah,
        text: a.text,
        english: english?.ayahs?.[i]?.text || "",
      }));
    },
  });

  const practiceRange = useMemo(() => {
    if (!practicePortion || !practiceVerses) return [];
    return practiceVerses.filter(
      (v: any) =>
        v.numberInSurah >= practicePortion.startAyah && v.numberInSurah <= practicePortion.endAyah
    );
  }, [practicePortion, practiceVerses]);

  // Reset reveal state when switching practice portion
  useEffect(() => {
    setRevealed(new Set());
  }, [practiceId]);

  const handleAdd = () => {
    if (!currentSurah) return;
    const start = Math.max(1, Math.min(startAyah, maxAyah));
    const end = Math.max(start, Math.min(endAyah, maxAyah));
    hifz.addPortion({
      surah,
      surahName: currentSurah.englishName,
      startAyah: start,
      endAyah: end,
    });
  };

  // Heatmap: last 70 days
  const heatmap = useMemo(() => {
    const days: { key: string; count: number }[] = [];
    for (let i = 69; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = toDayKey(d);
      days.push({ key, count: log[key] || 0 });
    }
    const columns: { key: string; count: number }[][] = [];
    for (let i = 0; i < days.length; i += 7) columns.push(days.slice(i, i + 7));
    return columns;
  }, [log]);

  const intensity = (count: number) => {
    if (count <= 0) return "bg-muted";
    if (count <= 5) return "bg-primary/30";
    if (count <= 15) return "bg-primary/60";
    return "bg-primary";
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <TopNav title="Hifz Planner" subtitle="Plan, revise & test your memorization" theme={settings.theme} onThemeToggle={toggleTheme} pageIcon="memorize" />

      <main className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-full bg-primary/10 text-primary"><Brain className="w-6 h-6" /></div>
          <div>
            <h1 className="text-2xl font-bold">Hifz Planner</h1>
            <p className="text-sm text-muted-foreground">Create memorization portions, follow the spaced-repetition schedule, and test yourself.</p>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <Card><CardContent className="p-4">
            <p className="text-2xl font-bold text-primary">{hifz.memorizedCount}</p>
            <p className="text-xs text-muted-foreground">Portions memorized</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-2xl font-bold text-primary">{hifz.dueReviews.length}</p>
            <p className="text-xs text-muted-foreground">Due for review</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-2xl font-bold text-primary flex items-center justify-center gap-1"><Flame className="w-5 h-5" />{streak}</p>
            <p className="text-xs text-muted-foreground">Reading streak</p>
          </CardContent></Card>
        </div>

        {/* Add portion */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Plus className="w-5 h-5 text-primary" /> New memorization portion</CardTitle>
            <CardDescription>Choose a surah and an ayah range</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="mb-1 block">Surah</Label>
              <Select value={surah.toString()} onValueChange={(v) => setSurah(parseInt(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {surahs?.map((s) => (
                    <SelectItem key={s.number} value={s.number.toString()}>
                      {s.number}. {s.englishName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1 block">From ayah</Label>
                <Input type="number" min={1} max={maxAyah} value={startAyah} onChange={(e) => setStartAyah(parseInt(e.target.value) || 1)} />
              </div>
              <div>
                <Label className="mb-1 block">To ayah</Label>
                <Input type="number" min={1} max={maxAyah} value={endAyah} onChange={(e) => setEndAyah(parseInt(e.target.value) || 1)} />
              </div>
            </div>
            <Button onClick={handleAdd} className="gap-2" disabled={!currentSurah}>
              <Plus className="w-4 h-4" /> Add portion
            </Button>
          </CardContent>
        </Card>

        {/* Due reviews */}
        {hifz.dueReviews.length > 0 && (
          <Card className="border-primary/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><CalendarClock className="w-5 h-5 text-primary" /> Reviews due</CardTitle>
              <CardDescription>Spaced repetition — revise these today to strengthen your memory</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {hifz.dueReviews.map(({ portion, review }) => (
                <div key={portion.id} className="flex items-center justify-between rounded-lg border border-border p-3">
                  <div>
                    <p className="font-medium">{portion.surahName} • {portion.startAyah}–{portion.endAyah}</p>
                    <p className="text-xs text-muted-foreground">
                      Interval {REVIEW_INTERVALS[review.intervalIndex]}d • reviewed {review.reviewCount}×
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setPracticeId(portion.id)}>Practice</Button>
                    <Button size="sm" className="gap-1" onClick={() => hifz.markReviewed(portion.id)}>
                      <CheckCircle2 className="w-4 h-4" /> Done
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Portions */}
        <Card>
          <CardHeader>
            <CardTitle>My portions</CardTitle>
            <CardDescription>{hifz.portions.length} portion(s) in your plan</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {hifz.portions.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">No portions yet. Add one above to begin.</p>
            ) : (
              hifz.portions.map((p) => {
                const review = hifz.reviews[p.id];
                return (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium truncate">{p.surahName} • {p.startAyah}–{p.endAyah}</p>
                        {p.memorizedAt ? (
                          <Badge variant="secondary" className="shrink-0">Memorized</Badge>
                        ) : (
                          <Badge variant="outline" className="shrink-0">Learning</Badge>
                        )}
                      </div>
                      {review && (
                        <p className="text-xs text-muted-foreground">
                          Next review: {review.dueAt} (interval {REVIEW_INTERVALS[review.intervalIndex]}d)
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      {!p.memorizedAt && (
                        <Button size="sm" variant="outline" onClick={() => hifz.markMemorized(p.id)}>Mark memorized</Button>
                      )}
                      <Button size="sm" variant={practiceId === p.id ? "default" : "outline"} onClick={() => setPracticeId(p.id)} className="gap-1">
                        <Eye className="w-4 h-4" /> Practice
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => hifz.removePortion(p.id)} aria-label="Remove">
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Practice view */}
        {practicePortion && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <CardTitle className="flex items-center gap-2"><EyeOff className="w-5 h-5 text-primary" /> Practice: {practicePortion.surahName}</CardTitle>
                  <CardDescription>Ayahs {practicePortion.startAyah}–{practicePortion.endAyah} • tap a verse to reveal</CardDescription>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="gap-1" onClick={() => setRevealed(new Set(practiceRange.map((v: any) => v.numberInSurah)))}>
                    <Eye className="w-4 h-4" /> Reveal all
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1" onClick={() => setRevealed(new Set())}>
                    <EyeOff className="w-4 h-4" /> Hide all
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setPracticeId(null)}>
                    <RotateCcw className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {practiceLoading ? (
                <div className="flex items-center justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
              ) : (
                <div className="space-y-4">
                  {practiceRange.map((v: any) => {
                    const isRevealed = revealed.has(v.numberInSurah);
                    return (
                      <div
                        key={v.numberInSurah}
                        className="rounded-xl border border-border p-4 cursor-pointer hover:border-primary/40 transition-colors"
                        onClick={() => {
                          setRevealed((prev) => {
                            const next = new Set(prev);
                            if (next.has(v.numberInSurah)) next.delete(v.numberInSurah);
                            else next.add(v.numberInSurah);
                            return next;
                          });
                        }}
                      >
                        <Badge variant="outline" className="rounded-full h-7 w-7 justify-center mb-3">{v.numberInSurah}</Badge>
                        <p
                          dir="rtl"
                          lang="ar"
                          className={`font-arabic text-3xl sm:text-4xl leading-[2.4] text-right transition-all ${isRevealed ? "" : "blur-md select-none"}`}
                        >
                          {v.text}
                        </p>
                        {v.english && (
                          <p className={`mt-4 pt-4 border-t border-border/40 text-sm text-muted-foreground transition-all ${isRevealed ? "" : "blur-sm select-none"}`}>
                            {v.english}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Heatmap */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Flame className="w-5 h-5 text-primary" /> Reading activity</CardTitle>
            <CardDescription>Last 10 weeks of Quran reading</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-1 overflow-x-auto pb-1">
              {heatmap.map((week, i) => (
                <div key={i} className="flex flex-col gap-1">
                  {week.map((day) => (
                    <div
                      key={day.key}
                      title={`${day.key}: ${day.count} ayahs`}
                      className={`w-3.5 h-3.5 rounded-sm ${intensity(day.count)}`}
                    />
                  ))}
                </div>
              ))}
            </div>
            <Separator className="my-4" />
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Less</span>
              <div className="w-3.5 h-3.5 rounded-sm bg-muted" />
              <div className="w-3.5 h-3.5 rounded-sm bg-primary/30" />
              <div className="w-3.5 h-3.5 rounded-sm bg-primary/60" />
              <div className="w-3.5 h-3.5 rounded-sm bg-primary" />
              <span>More</span>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
