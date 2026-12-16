import { useEffect, useState } from "react";
import { TopNav } from "@/components/TopNav";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Award, Download } from "lucide-react";
import { useProgress } from "@/hooks/use-progress";

export default function ParentalControls() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [restrictContent, setRestrictContent] = useState<boolean>(() => {
    try { return JSON.parse(localStorage.getItem('parentalSettings') || '{}').restrictContent || false; } catch { return false; }
  });
  const { progress, achievements } = useProgress();

  useEffect(() => {
    try { localStorage.setItem('parentalSettings', JSON.stringify({ restrictContent })); } catch {}
  }, [restrictContent]);

  const exportSummary = () => {
    const data = JSON.stringify(progress, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quran-progress-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    const saved = localStorage.getItem('theme') as 'light' | 'dark' | null;
    if (saved) setTheme(saved);
  }, []);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try { localStorage.setItem('theme', next); } catch {}
    try { document.documentElement.classList.toggle('dark', next === 'dark'); } catch {}
  };

  return (
    <div className="min-h-screen bg-background">
      <TopNav title="Parental Controls" subtitle="Manage kids' experience" theme={theme} onThemeToggle={toggleTheme} pageIcon="kids" />
      <main className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Content Filtering</CardTitle>
            <CardDescription>Limit to beginner-friendly Juz Amma</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div>
              <p className="text-sm">Restrict content to Juz Amma in Kids section</p>
            </div>
            <Switch checked={restrictContent} onCheckedChange={setRestrictContent} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Usage Monitoring</CardTitle>
            <CardDescription>Track learning time</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm">Time spent in Kids: {Math.round(progress.usageSecondsKids / 60)} minutes</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Achievements & Badges</CardTitle>
            <CardDescription>Badges earned by the student</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {achievements.length > 0 ? (
                achievements.map((badge) => (
                  <Badge key={badge.id} variant="secondary" className="flex items-center gap-1 p-2 bg-yellow-100 text-yellow-800 border-yellow-300">
                    <Award className="w-4 h-4" />
                    <div className="flex flex-col items-start">
                      <span className="font-bold">{badge.title}</span>
                      <span className="text-[10px] opacity-80">{badge.description}</span>
                    </div>
                  </Badge>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">No badges earned yet.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Progress Reports</CardTitle>
            <CardDescription>Overview of achievements</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-sm">Qaidah lessons completed: {progress.qaidahCompletedLessons.length}</p>
            <p className="text-sm">Average quiz score: {progress.kidsQuizScores.length ? Math.round(progress.kidsQuizScores.reduce((a,b)=>a+b,0)/progress.kidsQuizScores.length) : 0}%</p>
            <Button variant="outline" onClick={exportSummary} className="gap-2">
              <Download className="w-4 h-4" />
              Export Summary
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
