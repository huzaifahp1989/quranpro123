// Progressive-web-app helpers: service-worker registration, install prompt,
// connectivity status and offline audio downloads.
//
// The cache names below MUST stay in sync with `client/public/sw.js` — the page
// writes audio into the same cache the service worker reads from.

import { useCallback, useEffect, useState } from "react";

export const OFFLINE_CACHES = {
  shell: "qp-shell-v1",
  assets: "qp-assets-v1",
  data: "qp-data-v1",
  audio: "qp-audio-v1",
} as const;

const INSTALL_DISMISS_KEY = "pwaInstallDismissedAt";
const INSTALL_SNOOZE_MS = 1000 * 60 * 60 * 24 * 14;

/** Register the service worker. Only runs in production builds so Vite HMR stays clean. */
export function registerServiceWorker(): void {
  if (typeof window === "undefined") return;
  if (!("serviceWorker" in navigator)) return;
  if (!import.meta.env.PROD) return;

  // When a *new* worker takes over an already-controlled page we reload once so the
  // latest build is shown instead of the cached one. The very first install (no
  // controller yet) is skipped so it doesn't cause a pointless reload on first visit.
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });

  const register = () => {
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((registration) => {
        // Look for a newer build now, and again whenever the app is refocused, so a
        // deployed update is picked up without the user having to hard-refresh.
        registration.update().catch(() => {});
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") registration.update().catch(() => {});
        });
      })
      .catch(() => {
        /* offline support is a progressive enhancement — never break the app over it */
      });
  };

  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

export function isOfflineSupported(): boolean {
  return typeof window !== "undefined" && "caches" in window;
}

// ---------------------------------------------------------------------------
// Connectivity
// ---------------------------------------------------------------------------

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  return online;
}

// ---------------------------------------------------------------------------
// Install prompt
// ---------------------------------------------------------------------------

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function wasInstallPromptDismissed(): boolean {
  try {
    const raw = localStorage.getItem(INSTALL_DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < INSTALL_SNOOZE_MS;
  } catch {
    return false;
  }
}

export function snoozeInstallPrompt(): void {
  try {
    localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}

export function usePwaInstall() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } catch {
      /* the user dismissed the browser sheet */
    }
    setDeferred(null);
  }, [deferred]);

  return { canInstall: !!deferred && !installed, promptInstall };
}

// ---------------------------------------------------------------------------
// Offline audio downloads
// ---------------------------------------------------------------------------

export interface OfflineSaveProgress {
  done: number;
  total: number;
}

export interface OfflineSaveResult {
  saved: number;
  skipped: number;
  failed: number;
}

const SAVE_CONCURRENCY = 4;

/** True when every one of the given audio files is already stored offline. */
export async function isAudioSavedOffline(urls: (string | null | undefined)[]): Promise<boolean> {
  const list = uniqueUrls(urls);
  if (list.length === 0 || !isOfflineSupported()) return false;
  const cache = await caches.open(OFFLINE_CACHES.audio);
  const matches = await Promise.all(list.map((url) => cache.match(url).then((r) => !!r)));
  return matches.every(Boolean);
}

/** Remove the given audio files from offline storage; returns how many were dropped. */
export async function removeAudioOffline(urls: (string | null | undefined)[]): Promise<number> {
  const list = uniqueUrls(urls);
  if (list.length === 0 || !isOfflineSupported()) return 0;
  const cache = await caches.open(OFFLINE_CACHES.audio);
  let removed = 0;
  await Promise.all(
    list.map(async (url) => {
      if (await cache.delete(url)) removed += 1;
    })
  );
  return removed;
}

/**
 * Download audio files into the service worker's audio cache so they keep
 * playing with no connection. Uses no-cors requests so cross-origin CDNs that
 * don't send CORS headers (islamic.network, quranenc) still work — they arrive
 * as opaque responses, which is all a media element needs.
 */
export async function saveAudioOffline(
  urls: (string | null | undefined)[],
  onProgress?: (progress: OfflineSaveProgress) => void
): Promise<OfflineSaveResult> {
  const list = uniqueUrls(urls);
  const result: OfflineSaveResult = { saved: 0, skipped: 0, failed: 0 };
  if (list.length === 0 || !isOfflineSupported()) return result;

  const cache = await caches.open(OFFLINE_CACHES.audio);
  let done = 0;
  let cursor = 0;
  onProgress?.({ done, total: list.length });

  const worker = async () => {
    while (cursor < list.length) {
      const url = list[cursor++];
      try {
        if (await cache.match(url)) {
          result.skipped += 1;
        } else {
          const res = await fetch(url, { mode: "no-cors" });
          if (res.ok || res.type === "opaque") {
            await cache.put(url, res);
            result.saved += 1;
          } else {
            result.failed += 1;
          }
        }
      } catch {
        result.failed += 1;
      }
      done += 1;
      onProgress?.({ done, total: list.length });
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(SAVE_CONCURRENCY, list.length) }, () => worker())
  );

  return result;
}

function uniqueUrls(urls: (string | null | undefined)[]): string[] {
  return Array.from(new Set(urls.filter((url): url is string => !!url && url.trim().length > 0)));
}
