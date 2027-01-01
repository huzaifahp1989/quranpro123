import { useState } from "react";
import { Link } from "wouter";
import { Settings as SettingsIcon, Sun, Moon, RotateCcw, Flame, BookOpen, Target, Type, Palette, Mic, Brain, StickyNote } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSettings } from "@/lib/settings";
import { useReadingLog } from "@/hooks/use-reading-log";
import { useReciterCatalog } from "@/lib/reciters";
import { useTimedReciterNames, normalizeReciterName } from "@/lib/ayah-timings";

const TAFSIR_EDITIONS = [
  { id: "en-tafisr-ibn-kathir", name: "Tafsir Ibn Kathir" },
  { id: "en-tafsir-maarif-ul-quran", name: "Maariful Quran" },
  { id: "en-tafsir-al-mukhtasar", name: "Easy Explanation (Al-Mukhtasar)" },
  { id: "en-al-jalalayn", name: "Tafsir Al-Jalalayn" },
  { id: "en-tafsir-ibn-abbas", name: "Tafsir Ibn Abbas" },
];

const READER_BACKGROUNDS: { id: "default" | "sepia" | "night"; name: string }[] = [
  { id: "default", name: "Default" },
  { id: "sepia", name: "Sepia" },
  { id: "night", name: "Night" },
];

export default function Settings() {
  const { settings, updateSettings, resetSettings, toggleTheme } = useSettings();
  const { todayCount, streak, totalAyahs } = useReadingLog();
  const { catalog } = useReciterCatalog();
  // Flags which whole-surah reciters can jump to an exact ayah.
  const timedReciterNames = useTimedReciterNames();
  const [goalInput, setGoalInput] = useState(settings.dailyGoal.toString());

  const goalProgress = settings.dailyGoal > 0
    ? Math.min(100, Math.round((todayCount / settings.dailyGoal) * 100))
    : 0;

  return (
    <div className="min-h-screen bg-background pb-24">
      <TopNav title="Settings" subtitle="Personalize your experience" theme={settings.theme} onThemeToggle={toggleTheme} pageIcon="quran" />

      <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-full bg-primary/10 text-primary">
            <SettingsIcon className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Settings</h1>
            <p className="text-sm text-muted-foreground">All preferences are saved locally in your browser.</p>
          </div>
        </div>

        {/* Reading stats */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Target className="w-5 h-5 text-primary" /> Reading Activity</CardTitle>
            <CardDescription>Your daily goal and progress</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border border-border p-3">
                <p className="text-2xl font-bold text-primary">{todayCount}</p>
                <p className="text-xs text-muted-foreground">Ayahs today</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-2xl font-bold text-primary flex items-center justify-center gap-1">
                  <Flame className="w-5 h-5" />{streak}
                </p>
                <p className="text-xs text-muted-foreground">Day streak</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-2xl font-bold text-primary">{totalAyahs}</p>
                <p className="text-xs text-muted-foreground">Total ayahs</p>
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-muted-foreground">Daily goal progress</span>
                <span className="font-medium">{goalProgress}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div className="h-full bg-primary transition-all" style={{ width: `${goalProgress}%` }} />
              </div>
            </div>
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <Label htmlFor="daily-goal">Daily goal (ayahs)</Label>
                <input
                  id="daily-goal"
                  type="number"
                  min={1}
                  max={500}
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  onBlur={() => {
                    const v = parseInt(goalInput, 10);
                    updateSettings({ dailyGoal: Number.isFinite(v) && v > 0 ? v : settings.dailyGoal });
                    setGoalInput((Number.isFinite(v) && v > 0 ? v : settings.dailyGoal).toString());
                  }}
                  className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Appearance */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Palette className="w-5 h-5 text-primary" /> Appearance</CardTitle>
            <CardDescription>Theme and reading background</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {settings.theme === "dark" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                <Label>Dark mode</Label>
              </div>
              <Switch checked={settings.theme === "dark"} onCheckedChange={toggleTheme} />
            </div>

            <Separator />

            <div>
              <Label className="mb-2 block">Reading background</Label>
              <div className="flex flex-wrap gap-2">
                {READER_BACKGROUNDS.map((bg) => (
                  <Button
                    key={bg.id}
                    size="sm"
                    variant={settings.readerBg === bg.id ? "default" : "outline"}
                    onClick={() => updateSettings({ readerBg: bg.id })}
                  >
                    {bg.name}
                  </Button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Typography */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Type className="w-5 h-5 text-primary" /> Typography</CardTitle>
            <CardDescription>Font sizes, spacing and translation visibility</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Arabic font size</Label>
                <Badge variant="outline">{Math.round(settings.arabicFontScale * 100)}%</Badge>
              </div>
              <Slider
                value={[settings.arabicFontScale]}
                min={0.8}
                max={2}
                step={0.05}
                onValueChange={(v) => updateSettings({ arabicFontScale: v[0] })}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Arabic line spacing</Label>
                <Badge variant="outline">{settings.lineHeight.toFixed(1)}</Badge>
              </div>
              <Slider
                value={[settings.lineHeight]}
                min={1.8}
                max={3.5}
                step={0.1}
                onValueChange={(v) => updateSettings({ lineHeight: v[0] })}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Translation font size</Label>
                <Badge variant="outline">{Math.round(settings.translationFontScale * 100)}%</Badge>
              </div>
              <Slider
                value={[settings.translationFontScale]}
                min={0.8}
                max={1.6}
                step={0.05}
                onValueChange={(v) => updateSettings({ translationFontScale: v[0] })}
              />
            </div>

            <Separator />

            <div className="flex items-center justify-between">
              <Label>Show Urdu translation</Label>
              <Switch checked={settings.showUrdu} onCheckedChange={(v) => updateSettings({ showUrdu: v })} />
            </div>
            <div className="flex items-center justify-between">
              <Label>Show English translation</Label>
              <Switch checked={settings.showEnglish} onCheckedChange={(v) => updateSettings({ showEnglish: v })} />
            </div>
          </CardContent>
        </Card>

        {/* Recitation & reading */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Mic className="w-5 h-5 text-primary" /> Recitation &amp; Reading</CardTitle>
            <CardDescription>Defaults applied throughout the app</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <Label className="mb-1 block">Default reciter</Label>
              <Select value={settings.defaultReciter} onValueChange={(v) => updateSettings({ defaultReciter: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {catalog.map((r) => (
                    <SelectItem key={r.identifier} value={r.identifier}>
                      {r.name}
                      {r.source === "surah"
                        ? timedReciterNames.has(normalizeReciterName(r.name))
                          ? " · exact ayah"
                          : " · from start"
                        : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="mb-1 block">Default Tafsir</Label>
              <Select value={settings.defaultTafsir} onValueChange={(v) => updateSettings({ defaultTafsir: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TAFSIR_EDITIONS.map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between">
              <Label>Auto-scroll to the playing verse</Label>
              <Switch checked={settings.autoScrollToPlaying} onCheckedChange={(v) => updateSettings({ autoScrollToPlaying: v })} />
            </div>
          </CardContent>
        </Card>

        {/* Shortcuts */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Brain className="w-5 h-5 text-primary" /> Tools</CardTitle>
            <CardDescription>Quick links to study features</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link href="/hifz"><Button variant="outline" size="sm" className="gap-2"><Brain className="w-4 h-4" /> Hifz Planner</Button></Link>
            <Link href="/notes"><Button variant="outline" size="sm" className="gap-2"><StickyNote className="w-4 h-4" /> Notes &amp; Bookmarks</Button></Link>
            <Link href="/memorize"><Button variant="outline" size="sm" className="gap-2"><BookOpen className="w-4 h-4" /> Memorize</Button></Link>
          </CardContent>
        </Card>

        <Button variant="outline" className="gap-2" onClick={resetSettings}>
          <RotateCcw className="w-4 h-4" /> Reset to defaults
        </Button>
      </main>
    </div>
  );
}
