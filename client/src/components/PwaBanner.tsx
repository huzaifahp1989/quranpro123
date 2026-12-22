import { useState } from "react";
import { Download, WifiOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  snoozeInstallPrompt,
  useOnlineStatus,
  usePwaInstall,
  wasInstallPromptDismissed,
} from "@/lib/pwa";

/**
 * Slim strips that sit above the app shell:
 *  - an offline notice so readers know saved content is being shown
 *  - an install prompt that turns the site into a real home-screen app
 */
export function PwaBanner() {
  const online = useOnlineStatus();
  const { canInstall, promptInstall } = usePwaInstall();
  const [installDismissed, setInstallDismissed] = useState(() => wasInstallPromptDismissed());

  const showInstall = canInstall && !installDismissed;
  if (online && !showInstall) return null;

  return (
    <div className="shrink-0">
      {!online && (
        <div
          role="status"
          aria-live="polite"
          data-testid="banner-offline"
          className="flex min-h-11 items-center justify-center gap-2 bg-amber-400 px-3 py-1.5 text-xs font-semibold text-amber-950"
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>You&apos;re offline — showing saved content.</span>
        </div>
      )}

      {showInstall && (
        <div
          data-testid="banner-install"
          className="flex min-h-11 items-center gap-2 border-b border-border bg-card px-3 py-1.5 text-card-foreground"
        >
          <Download className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-xs font-medium leading-tight">
            Install Quran Pro for offline reading &amp; listening
          </span>
          <Button
            size="sm"
            className="h-11 shrink-0 rounded-full px-4 text-xs"
            onClick={promptInstall}
            data-testid="btn-install-app"
            aria-label="Install Quran Pro app"
          >
            Install
          </Button>
          <button
            type="button"
            aria-label="Dismiss install prompt"
            data-testid="btn-dismiss-install"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            onClick={() => {
              snoozeInstallPrompt();
              setInstallDismissed(true);
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
