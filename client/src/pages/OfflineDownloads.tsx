import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, CloudDownload, HardDriveDownload, Loader2, Trash2, WifiOff } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useSettings } from "@/lib/settings";
import { useReciterCatalog, findReciter, isSurahReciterId } from "@/lib/reciters";
import { isOfflineSupported } from "@/lib/pwa";
import {
  TOTAL_AYAHS,
  TOTAL_SURAHS,
  countOffline,
  downloadFullQuran,
  removeOffline,
  type BulkProgress,
  type BulkResult,
  type OfflineCounts,
} from "@/lib/offline-downloads";

type Status = "idle" | "running" | "done" | "error";

const EMPTY_COUNTS: OfflineCounts = { textSurahs: 0, audioFiles: 0 };

function percent(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((done / total) * 100));
}

export default function OfflineDownloads() {
  const { settings, toggleTheme } = useSettings();
  const { catalog, isLoading: catalogLoading } = useReciterCatalog();
  const supported = isOfflineSupported();

  const [reciterId, setReciterId] = useState(settings.defaultReciter);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState<BulkProgress | null>(null);
  const [counts, setCounts] = useState<OfflineCounts>(EMPTY_COUNTS);
  const [result, setResult] = useState<BulkResult | null>(null);
  const [counting, setCounting] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const reciter = findReciter(catalog, reciterId);
  const reciterName = reciter?.name ?? reciterId;
  const needsCatalog = isSurahReciterId(reciterId) && !reciter?.server;

  const refreshCounts = useCallback(
    async (id: string = reciterId) => {
      if (!supported) return;
      setCounting(true);
      const next = await countOffline({ reciterId: id, reciter: findReciter(catalog, id) });
      setCounts(next);
      setCounting(false);
    },
    [reciterId, catalog, supported]
  );

  useEffect(() => {
    void refreshCounts(reciterId);
  }, [reciterId, refreshCounts]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const startDownload = async () => {
    if (status === "running" || !supported) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus("running");
    setResult(null);
    setProgress({ phase: "text", done: 0, total: TOTAL_SURAHS });
    try {
      const res = await downloadFullQuran({
        reciterId,
        reciter: findReciter(catalog, reciterId),
        includeAudio,
        onProgress: setProgress,
        signal: controller.signal,
      });
      setResult(res);
      setStatus(res.cancelled ? "idle" : "done");
    } catch {
      setStatus("error");
    } finally {
      abortRef.current = null;
      await refreshCounts();
    }
  };

  const cancelDownload = () => abortRef.current?.abort();

  const clearScope = async (scope: "text" | "audio") => {
    if (!supported) return;
    await removeOffline(scope, reciterId, findReciter(catalog, reciterId));
    await refreshCounts();
  };

  const running = status === "running";
  const phase = progress?.phase ?? "text";
  const overallDone = running ? (phase === "text" ? progress?.done ?? 0 : TOTAL_SURAHS) : 0;

  return (
    <div className="pb-8">
      <TopNav
        title="Offline Downloads"
        subtitle="Save the full Quran for offline reading & listening"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="quran"
      />

      <section className="page-shell py-10 sm:py-12">
        <div className="animate-fade-up">
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Read & listen to the full Quran — offline
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Save all {TOTAL_SURAHS} surahs ({TOTAL_AYAHS.toLocaleString()} ayahs) to this device.
            Your saved Quran then opens and plays with no internet connection — on the bus, on a
            flight, or wherever the signal drops.
          </p>
        </div>
      </section>

      {!supported ? (
        <section className="page-shell pb-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <WifiOff className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                Offline saving isn&apos;t available here
              </CardTitle>
              <CardDescription>
                This browser doesn&apos;t support offline storage. Open Quran Pro in a modern
                browser (or install it to your home screen) to save the Quran for offline use.
              </CardDescription>
            </CardHeader>
          </Card>
        </section>
      ) : (
        <>
          <section className="page-shell pb-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <CloudDownload className="h-5 w-5 text-primary" aria-hidden="true" />
                  Download the full Quran
                </CardTitle>
                <CardDescription>
                  Choose a reciter, then save the whole Quran. Keep this page open while the
                  download runs.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div>
                  <label
                    htmlFor="offline-reciter"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    Reciter
                  </label>
                  <select
                    id="offline-reciter"
                    data-testid="select-reciter-offline"
                    value={reciterId}
                    onChange={(event) => setReciterId(event.target.value)}
                    disabled={running}
                    className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
                  >
                    <optgroup label="Ayah-by-ayah (full Quran)">
                      {catalog
                        .filter((r) => r.source === "ayah")
                        .map((r) => (
                          <option key={r.identifier} value={r.identifier}>
                            {r.name}
                            {r.style ? ` — ${r.style}` : ""}
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label={catalogLoading ? "Full surah (loading…)" : "Full surah"}>
                      {catalog
                        .filter((r) => r.source === "surah")
                        .map((r) => (
                          <option key={r.identifier} value={r.identifier}>
                            {r.name}
                            {r.style ? ` — ${r.style}` : ""}
                          </option>
                        ))}
                    </optgroup>
                  </select>
                </div>

                <label
                  htmlFor="offline-include-audio"
                  className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-muted/30 p-3"
                >
                  <input
                    id="offline-include-audio"
                    data-testid="toggle-offline-audio"
                    type="checkbox"
                    checked={includeAudio}
                    disabled={running}
                    onChange={(event) => setIncludeAudio(event.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                  />
                  <span className="text-sm">
                    <span className="font-medium">Include recitation audio</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Turn this off to save only the Quran text for offline reading. Audio can be
                      large (hundreds of MB) and uses more storage and data.
                    </span>
                  </span>
                </label>

                {needsCatalog && (
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Loading the full reciter list — you can start with text-only in the meantime.
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    onClick={startDownload}
                    disabled={running || (includeAudio && needsCatalog)}
                    className="h-11 rounded-full px-5"
                    data-testid="btn-download-full-quran"
                    aria-label={`Download the full Quran for ${reciterName}`}
                  >
                    {running ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                        Downloading…
                      </>
                    ) : (
                      <>
                        <HardDriveDownload className="mr-2 h-4 w-4" aria-hidden="true" />
                        Save full Quran offline
                      </>
                    )}
                  </Button>
                  {running && (
                    <Button
                      variant="outline"
                      onClick={cancelDownload}
                      className="h-11 rounded-full px-5"
                      data-testid="btn-cancel-download"
                      aria-label="Cancel the download"
                    >
                      Cancel
                    </Button>
                  )}
                </div>

                {running && progress && (
                  <div className="space-y-2" data-testid="progress-offline">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span>
                        {phase === "text"
                          ? `Step 1 of 2 · Quran text${progress.surah ? ` · surah ${progress.surah}` : ""}`
                          : "Step 2 of 2 · Recitation audio"}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {progress.done.toLocaleString()} / {progress.total.toLocaleString()}
                      </span>
                    </div>
                    <Progress
                      value={percent(progress.done, progress.total)}
                      aria-label={phase === "text" ? "Quran text download progress" : "Audio download progress"}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Overall {percent(overallDone, TOTAL_SURAHS)}% · keep this page open until it finishes.
                    </p>
                  </div>
                )}

                {status === "done" && result && (
                  <div
                    role="status"
                    data-testid="status-offline-done"
                    className="rounded-xl border border-border bg-muted/30 p-3 text-sm"
                  >
                    <p className="flex items-center gap-2 font-medium text-foreground">
                      <CheckCircle2 className="h-4 w-4 text-green-500" aria-hidden="true" />
                      Saved for offline use
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {result.textSaved} surahs cached
                      {result.textFailed
                        ? ` · ${result.textFailed} could not be saved — tap Save again to retry`
                        : ""}
                      {includeAudio
                        ? ` · ${result.audioSaved} audio files added${
                            result.audioSkipped ? `, ${result.audioSkipped} already saved` : ""
                          }${result.failed ? `, ${result.failed} failed` : ""}`
                        : ""}
                      .
                    </p>
                  </div>
                )}

                {status === "error" && (
                  <p role="alert" className="text-sm text-destructive">
                    Something went wrong while downloading. Check your connection and try again.
                  </p>
                )}
              </CardContent>
            </Card>
          </section>

          <section className="page-shell pb-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <HardDriveDownload className="h-5 w-5 text-primary" aria-hidden="true" />
                  Saved on this device
                </CardTitle>
                <CardDescription>
                  What is already available offline right now. It&apos;s kept until you remove it.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-border bg-muted/30 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Quran text
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums" data-testid="stat-text-surahs">
                      {counting ? "…" : `${counts.textSurahs} / ${TOTAL_SURAHS}`}
                    </p>
                    <p className="text-xs text-muted-foreground">surahs saved for offline reading</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3 h-11 rounded-full px-4"
                      onClick={() => clearScope("text")}
                      disabled={counting || counts.textSurahs === 0}
                      data-testid="btn-remove-offline-text"
                      aria-label="Remove saved Quran text"
                    >
                      <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                      Remove
                    </Button>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/30 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Recitation audio
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums" data-testid="stat-audio-files">
                      {counting ? "…" : counts.audioFiles.toLocaleString()}
                    </p>
                    <p className="truncate text-xs text-muted-foreground" title={reciterName}>
                      files saved for {reciterName}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3 h-11 rounded-full px-4"
                      onClick={() => clearScope("audio")}
                      disabled={counting || counts.audioFiles === 0}
                      data-testid="btn-remove-offline-audio"
                      aria-label="Remove saved recitation audio"
                    >
                      <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                      Remove
                    </Button>
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  Tip: install Quran Pro to your home screen to make the offline Quran open like a
                  real app. Saved content stays available even when you&apos;re online.
                </p>
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
