import { useEffect, useState } from "react";
import { Check, CloudDownload, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isAudioSavedOffline, removeAudioOffline, saveAudioOffline } from "@/lib/pwa";
import { toast } from "@/hooks/use-toast";

type SaveState = "checking" | "idle" | "saving" | "saved";

interface OfflineSaveButtonProps {
  /** Every audio file that should be available offline for the current selection. */
  audioUrls: (string | null | undefined)[];
  /** Human-readable name of what is being saved, used in the toast copy. */
  label: string;
  className?: string;
}

/**
 * Downloads the current surah's recitation into the offline cache so it can be
 * played again with no connection. Tapping a saved surah removes the copy.
 */
export function OfflineSaveButton({ audioUrls, label, className }: OfflineSaveButtonProps) {
  const [state, setState] = useState<SaveState>("checking");
  const [percent, setPercent] = useState(0);
  const urlsKey = audioUrls.filter(Boolean).join("|");

  useEffect(() => {
    let cancelled = false;
    setState("checking");
    isAudioSavedOffline(audioUrls)
      .then((saved) => {
        if (!cancelled) setState(saved ? "saved" : "idle");
      })
      .catch(() => {
        if (!cancelled) setState("idle");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlsKey]);

  if (!urlsKey) return null;

  const handleSave = async () => {
    setState("saving");
    setPercent(0);
    const result = await saveAudioOffline(audioUrls, ({ done, total }) => {
      setPercent(total > 0 ? Math.round((done / total) * 100) : 0);
    });

    if (result.saved === 0 && result.failed > 0) {
      setState("idle");
      toast({
        title: "Couldn't save for offline",
        description: `Check your connection and try again for ${label}.`,
        variant: "destructive",
      });
      return;
    }

    setState("saved");
    toast({
      title: "Saved for offline",
      description:
        result.saved === 0
          ? `${label} is already available offline.`
          : `${label} will now play without a connection.`,
    });
  };

  const handleRemove = async () => {
    const removed = await removeAudioOffline(audioUrls);
    setState("idle");
    toast({
      title: "Removed offline copy",
      description: removed > 0 ? `Freed up storage for ${label}.` : `${label} was not saved offline.`,
    });
  };

  const isSaving = state === "saving";
  const isSaved = state === "saved";

  const label_ = isSaving
    ? `Saving ${label} (${percent}%)`
    : isSaved
      ? `Saved offline — tap to remove ${label}`
      : `Save ${label} for offline`;

  return (
    <Button
      variant={isSaved ? "default" : "outline"}
      size="icon"
      onClick={isSaved ? handleRemove : handleSave}
      disabled={state === "checking" || isSaving}
      className={className}
      data-testid="btn-offline-save"
      aria-label={label_}
      title={label_}
    >
      {state === "checking" || isSaving ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : isSaved ? (
        <Check className="h-4 w-4" />
      ) : (
        <CloudDownload className="h-4 w-4" />
      )}
    </Button>
  );
}
