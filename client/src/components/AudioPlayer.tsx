import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Repeat,
  Repeat1,
  Infinity as InfinityIcon,
  Heart,
  X,
  ChevronUp,
  ChevronDown,
  Gauge,
  ListMusic,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { findReciter, useReciterCatalog } from "@/lib/reciters";
import { type AyahSeekTarget } from "@/lib/ayah-timings";
import { toast } from "@/hooks/use-toast";
import { readContinuousPlay, readFavouriteReciters, toggleFavouriteReciter, writeContinuousPlay } from "@/lib/audio-prefs";
import { cn } from "@/lib/utils";

type RepeatMode = "off" | "ayah" | "surah";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

interface AudioPlayerProps {
  audioUrl: string | null;
  currentVerse: number;
  totalVerses: number;
  onPrevious: () => void;
  onNext: () => void;
  onVerseChange: (verse: number) => void;
  selectedReciter: string;
  onReciterChange: (reciter: string) => void;
  isLoading?: boolean;
  onPlayingChange?: (isPlaying: boolean) => void;
  shouldAutoPlay?: boolean;
  isPlaying?: boolean; // External playing state from parent
  hasBottomNav?: boolean;
  onClose?: () => void;
  onEnded?: () => void;
  onRepeatSurah?: () => void;
  minimized?: boolean;
  onMinimizeToggle?: () => void;
  surahName?: string;
  /** "ayah" (default) shows ayah counters; "surah" is for whole-surah reciters. */
  mode?: "ayah" | "surah";
  /** Jump to this offset (ms) once the track is seekable — used so a tapped ayah
   * plays exactly from its position inside a whole-surah track. */
  seekTarget?: AyahSeekTarget | null;
  /** Alternate track to stream if the primary one fails (e.g. a dead dataset
   * file), so a reciter never ends up unplayable. */
  fallbackAudioUrl?: string | null;
  /** Bump to force playback to (re)start immediately — fired on every ayah tap
   * and reciter switch so there is no silence before the audio begins. */
  playToken?: number;
  /** Reports the live playback position (seconds) so callers can follow along. */
  onTimeUpdate?: (currentTimeSeconds: number) => void;
}

export function AudioPlayer({
  audioUrl,
  currentVerse,
  totalVerses,
  onPrevious,
  onNext,
  onVerseChange,
  selectedReciter,
  onReciterChange,
  isLoading,
  onPlayingChange,
  shouldAutoPlay,
  isPlaying: externalIsPlaying,
  hasBottomNav = true,
  onClose,
  onEnded: externalOnEnded,
  onRepeatSurah,
  minimized = false,
  onMinimizeToggle,
  surahName,
  mode = "ayah",
  seekTarget,
  fallbackAudioUrl,
  playToken,
  onTimeUpdate,
  visible = true,
}: AudioPlayerProps & { visible?: boolean }) {
  const { catalog } = useReciterCatalog();
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>("off");
  const [continuousPlay, setContinuousPlay] = useState<boolean>(() => readContinuousPlay());
  const [isFavorite, setIsFavorite] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const fallbackCandidatesRef = useRef<string[]>([]);
  const fallbackIndexRef = useRef<number>(0);
  /** Offset (ms) still waiting for the track to become seekable. */
  const pendingSeekMsRef = useRef<number | null>(null);
  /** The seek target key already applied, so a stale request isn't re-applied. */
  const appliedSeekKeyRef = useRef<number | null>(null);
  /** Last audio URL actually loaded, so re-renders don't restart the track. */
  const loadedUrlRef = useRef<string | null>(null);
  /** Last playToken acted on, so a forced play fires exactly once per bump. */
  const lastPlayTokenRef = useRef<number>(-1);
  /** The alternate track used when the primary fails (a different recording). */
  const fallbackUrlRef = useRef<string | null>(null);
  /** True once we're playing a file the ayah offsets don't apply to. */
  const seekSuppressedRef = useRef(false);
  /** Latest onTimeUpdate callback, kept in a ref so the listener never re-binds. */
  const onTimeUpdateRef = useRef(onTimeUpdate);
  useEffect(() => {
    onTimeUpdateRef.current = onTimeUpdate;
  }, [onTimeUpdate]);

  // Sync internal playing state with external state from parent
  useEffect(() => {
    if (externalIsPlaying === undefined) return;
    if (externalIsPlaying === isPlaying) return;

    setIsPlaying(externalIsPlaying);
    const audio = audioRef.current;
    if (!audio) return;

    if (externalIsPlaying) {
      // The source isn't loaded yet (e.g. the very first tap, before the track
      // is ready). Keep the play intent rather than cancelling it — the
      // source-load effect will start playback once the audio is ready.
      if (!audio.src) return;
      audio.play().catch(() => {
        setIsPlaying(false);
        onPlayingChange?.(false);
      });
    } else {
      audio.pause();
    }
  }, [externalIsPlaying, isPlaying, onPlayingChange]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    // Only (re)load when the source actually changes; otherwise re-renders would
    // restart the track and discard an ayah seek that is already in progress.
    if (loadedUrlRef.current === audioUrl) return;
    loadedUrlRef.current = audioUrl;
    fallbackUrlRef.current = fallbackAudioUrl ?? null;
    seekSuppressedRef.current = false;
    fallbackCandidatesRef.current = buildFallbackCandidates(audioUrl, fallbackAudioUrl);
    fallbackIndexRef.current = 0;
    audio.preload = "auto";
    audio.src = fallbackCandidatesRef.current[0] || audioUrl;
    audio.load();

    // Honour an ayah seek that was requested before this track finished loading.
    const applyPendingSeek = () => {
      if (pendingSeekMsRef.current == null) return;
      try {
        audio.currentTime = pendingSeekMsRef.current / 1000;
        setCurrentTime(audio.currentTime);
      } catch {}
      pendingSeekMsRef.current = null;
    };
    const handleReady = () => {
      applyPendingSeek();
      if (isPlaying || shouldAutoPlay) {
        audio
          .play()
          .then(() => {
            setIsPlaying(true);
            onPlayingChange?.(true);
          })
          .catch(() => {
            setIsPlaying(false);
            onPlayingChange?.(false);
          });
      }
    };
    audio.addEventListener("loadedmetadata", applyPendingSeek, { once: true });
    // Start the moment the browser can play, rather than waiting for the whole
    // file to buffer ("canplaythrough") — that wait is the silence users hear
    // after tapping an ayah or switching reciter.
    audio.addEventListener("canplay", handleReady, { once: true });
    return () => {
      audio.removeEventListener("loadedmetadata", applyPendingSeek);
      audio.removeEventListener("canplay", handleReady);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioUrl, shouldAutoPlay]);

  // Exact ayah seek for whole-surah reciters: jump to the tapped ayah's offset as
  // soon as the track is seekable, or queue it until the incoming track loads.
  useEffect(() => {
    if (!seekTarget) return;
    const audio = audioRef.current;
    if (!audio) return;
    if (appliedSeekKeyRef.current === seekTarget.key) return;
    const apply = () => {
      appliedSeekKeyRef.current = seekTarget.key;
      try {
        // The alternate track is a different recording, so the offsets don't
        // apply to it — start it from the beginning instead of a wrong offset.
        audio.currentTime = seekSuppressedRef.current ? 0 : seekTarget.ms / 1000;
        setCurrentTime(audio.currentTime);
      } catch {}
    };
    if (audio.src && audio.readyState >= 1) {
      apply();
      return;
    }
    audio.addEventListener("loadedmetadata", apply, { once: true });
    return () => audio.removeEventListener("loadedmetadata", apply);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seekTarget, audioUrl]);

  function buildFallbackCandidates(url: string | null, fallback?: string | null): string[] {
    if (!url) return [];
    const candidates: string[] = [url];
    // cdn.islamic.network publishes the same ayah at several bitrates. The rate
    // baked into the URL is correct for most reciters, but a few only exist at a
    // different rate — so if the primary file 404s, try the other published rates
    // before giving up and a reciter never drops out mid-recitation.
    const match = url.match(/audio\/(\d+)\//);
    if (match) {
      const current = match[1];
      for (const rate of ["128", "64", "48", "192", "32"]) {
        if (rate === current) continue;
        candidates.push(url.replace(`audio/${current}/`, `audio/${rate}/`));
      }
    }
    // Last resort: an alternate recording of the same reciter/surah so a dead
    // primary file (e.g. a broken dataset link) doesn't block playback.
    if (fallback) candidates.push(fallback);
    return Array.from(new Set(candidates));
  }

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      onTimeUpdateRef.current?.(audio.currentTime);
    };
    const handleDurationChange = () => setDuration(audio.duration);
    const handleEnded = () => {
      if (repeatMode === "ayah") {
        audio.currentTime = 0;
        audio.play();
        return;
      }
      if (repeatMode === "surah") {
        if (currentVerse >= totalVerses) {
          if (onRepeatSurah) onRepeatSurah();
          else if (externalOnEnded) externalOnEnded();
          else onVerseChange(1);
        } else if (externalOnEnded) {
          externalOnEnded();
        } else {
          onNext();
        }
        return;
      }
      // Normal (no-repeat) play: keep advancing only when continuous play is on,
      // otherwise stop at the end of the ayah (rewound, ready to replay).
      if (!continuousPlay) {
        audio.currentTime = 0;
        setIsPlaying(false);
        onPlayingChange?.(false);
        return;
      }
      if (externalOnEnded) externalOnEnded();
      else setTimeout(() => onNext(), 300);
    };

    const handleError = () => {
      setIsPlaying(false);
      onPlayingChange?.(false);
      const nextIdx = fallbackIndexRef.current + 1;
      const nextUrl = fallbackCandidatesRef.current[nextIdx];
      if (nextUrl && audioRef.current) {
        fallbackIndexRef.current = nextIdx;
        // The alternate recording isn't the file the ayah offsets were measured
        // against, so stop applying them once we switch to it.
        seekSuppressedRef.current = nextUrl === fallbackUrlRef.current;
        audioRef.current.src = nextUrl;
        audioRef.current.load();
        audioRef.current.play().catch(() => {});
        return;
      }
      toast({
        title: "Audio unavailable",
        description: "The recitation stream could not be loaded. Try another reciter or retry later.",
      });
    };

    const handleAbort = () => {
      setIsPlaying(false);
      onPlayingChange?.(false);
    };

    const handleWaiting = () => {
      const a = audioRef.current;
      if (!a) return;
      if (isPlaying) setTimeout(() => { try { a.play(); } catch {} }, 200);
    };

    const handleStalled = () => {
      const a = audioRef.current;
      if (!a) return;
      const nextIdx = fallbackIndexRef.current + 1;
      const nextUrl = fallbackCandidatesRef.current[nextIdx];
      if (nextUrl) {
        fallbackIndexRef.current = nextIdx;
        // Same as above: offsets don't apply to the alternate recording.
        seekSuppressedRef.current = nextUrl === fallbackUrlRef.current;
        a.src = nextUrl;
        a.load();
        a.play().catch(() => {});
      } else {
        setTimeout(() => { try { a.play(); } catch {} }, 200);
      }
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("durationchange", handleDurationChange);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);
    audio.addEventListener("abort", handleAbort);
    audio.addEventListener("waiting", handleWaiting);
    audio.addEventListener("stalled", handleStalled);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("durationchange", handleDurationChange);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
      audio.removeEventListener("abort", handleAbort);
      audio.removeEventListener("waiting", handleWaiting);
      audio.removeEventListener("stalled", handleStalled);
    };
  }, [currentVerse, totalVerses, onNext, repeatMode, continuousPlay, onRepeatSurah, onVerseChange, externalOnEnded, isPlaying, onPlayingChange]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = muted ? 0 : volume;
  }, [volume, muted]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  useEffect(() => {
    if (shouldAutoPlay && audioRef.current && audioUrl) {
      audioRef.current
        .play()
        .then(() => {
          setIsPlaying(true);
          onPlayingChange?.(true);
        })
        .catch((error) => console.log("Auto-play prevented:", error));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldAutoPlay, audioUrl]);

  // Forced play: every ayah tap / reciter switch bumps `playToken`, so playback
  // starts right away instead of waiting for the next buffering milestone.
  useEffect(() => {
    if (playToken === undefined) return;
    if (lastPlayTokenRef.current === playToken) return;
    const audio = audioRef.current;
    // Don't consume the token before the source exists: this effect re-runs
    // when audioUrl arrives, so a tap made while the track is still loading
    // still starts playback instead of silently needing a second tap.
    if (!audio || !audioUrl) return;
    lastPlayTokenRef.current = playToken;
    const start = () => {
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          onPlayingChange?.(true);
        })
        .catch(() => {});
    };
    // Already buffered enough — play now. Otherwise start the instant the
    // browser reports it can play (well before the file is fully buffered).
    if (audio.readyState >= 3) {
      start();
      return;
    }
    const onCanPlay = () => start();
    audio.addEventListener("canplay", onCanPlay, { once: true });
    // Kick it off immediately too; the browser queues play() until data arrives.
    start();
    return () => audio.removeEventListener("canplay", onCanPlay);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playToken, audioUrl]);

  // Track favourite reciter state
  useEffect(() => {
    setIsFavorite(readFavouriteReciters().some((f) => f.identifier === selectedReciter));
  }, [selectedReciter]);

  const currentReciter = findReciter(catalog, selectedReciter);

  // Background / lockscreen media controls where supported
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const anyNav = navigator as Navigator & { mediaSession?: MediaSession };
    const ms = anyNav.mediaSession;
    if (!ms) return;
    try {
      ms.metadata = new MediaMetadata({
        title: mode === "surah" ? surahName || "The Noble Quran" : `Ayah ${currentVerse}`,
        artist: currentReciter?.name || "Quran Pro",
        album: surahName || "The Noble Quran",
      });
      ms.setActionHandler("play", () => audioRef.current?.play());
      ms.setActionHandler("pause", () => audioRef.current?.pause());
      ms.setActionHandler("previoustrack", () => onPrevious());
      ms.setActionHandler("nexttrack", () => onNext());
      ms.playbackState = isPlaying ? "playing" : "paused";
    } catch {
      /* not supported */
    }
    return () => {
      try {
        ms.setActionHandler("play", null);
        ms.setActionHandler("pause", null);
        ms.setActionHandler("previoustrack", null);
        ms.setActionHandler("nexttrack", null);
      } catch {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentVerse, currentReciter?.name, surahName, isPlaying]);

  const togglePlayPause = () => {
    if (!audioRef.current || !audioUrl) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
      onPlayingChange?.(false);
    } else {
      audioRef.current.play();
      setIsPlaying(true);
      onPlayingChange?.(true);
    }
  };

  const handleManualNext = () => {
    audioRef.current?.pause();
    setIsPlaying(false);
    onPlayingChange?.(false);
    onNext();
  };

  const handleManualPrevious = () => {
    audioRef.current?.pause();
    setIsPlaying(false);
    onPlayingChange?.(false);
    onPrevious();
  };

  const cycleRepeat = () => {
    setRepeatMode((m) => (m === "off" ? "ayah" : m === "ayah" ? "surah" : "off"));
  };

  const toggleContinuousPlay = () => {
    setContinuousPlay((on) => {
      const next = !on;
      writeContinuousPlay(next);
      return next;
    });
  };

  const handleToggleFavourite = () => {
    const nowFav = toggleFavouriteReciter(selectedReciter);
    setIsFavorite(nowFav);
    toast({ title: nowFav ? "Added to favourites" : "Removed from favourites" });
  };

  const handleSeek = (value: number[]) => {
    if (audioRef.current) {
      audioRef.current.currentTime = value[0];
      setCurrentTime(value[0]);
    }
  };

  const seekFromEvent = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioUrl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const percent = (e.clientX - rect.left) / rect.width;
    handleSeek([percent * (duration || 100)]);
  };

  const formatTime = (time: number) => {
    if (isNaN(time)) return "0:00";
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  };

  const progressPercent = (currentTime / (duration || 100)) * 100;

  const repeatLabel = repeatMode === "off" ? "Repeat: off" : repeatMode === "ayah" ? "Repeat: ayah" : "Repeat: surah";

  const playerSlot = typeof document !== "undefined" ? document.getElementById("player-slot") : null;

  const playerBar = (
    <>
      {visible && minimized && (
        <div className="w-full border-t border-border glass shadow-[0_-8px_24px_-16px_rgba(0,0,0,0.35)]">
          <div className="h-1 w-full cursor-pointer bg-secondary" onClick={seekFromEvent} role="presentation">
            <div className="h-full bg-brand-gradient transition-all duration-100 ease-linear" style={{ width: `${progressPercent}%` }} />
          </div>
          <div className="mx-auto flex max-w-5xl items-center gap-2.5 px-3 py-2 sm:gap-3 sm:px-4">
            <Button
              size="icon"
              className="h-11 w-11 shrink-0 rounded-full bg-brand-gradient shadow-card"
              onClick={togglePlayPause}
              disabled={!audioUrl || isLoading}
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
            </Button>
            <div className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">
                {mode === "surah" ? (
                  surahName || "Full surah"
                ) : (
                  <>
                    {surahName ? `${surahName} · ` : ""}Ayah {currentVerse}
                    <span className="font-normal text-muted-foreground"> / {totalVerses}</span>
                  </>
                )}
              </span>
              <span className="block truncate text-xs text-muted-foreground">{currentReciter?.name}</span>
            </div>
            <span className="hidden shrink-0 text-xs font-mono text-muted-foreground sm:block">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
            {onMinimizeToggle && (
              <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 rounded-full" onClick={onMinimizeToggle} title="Expand player" aria-label="Expand player">
                <ChevronUp className="h-5 w-5" />
              </Button>
            )}
            {onClose && (
              <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 rounded-full" onClick={onClose} title="Close player" aria-label="Close player">
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      )}

      {visible && !minimized && (
        <div className="w-full border-t border-border glass shadow-[0_-8px_24px_-16px_rgba(0,0,0,0.35)]">
          {/* Seek bar */}
          <div className="group h-1.5 w-full cursor-pointer bg-secondary" onClick={seekFromEvent} role="presentation">
            <div className="relative h-full bg-brand-gradient transition-all duration-100 ease-linear" style={{ width: `${progressPercent}%` }}>
              <span className="absolute right-0 top-1/2 h-3 w-3 -translate-y-1/2 translate-x-1/2 rounded-full bg-primary opacity-0 shadow-sm transition-opacity group-hover:opacity-100" />
            </div>
          </div>

          <div className="relative mx-auto max-w-5xl px-3 py-2 sm:px-4 sm:py-3">
            {onMinimizeToggle && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute left-1/2 -top-3 h-6 w-10 -translate-x-1/2 rounded-full border bg-background/90 shadow-sm hover:bg-accent"
                onClick={onMinimizeToggle}
                title="Minimize player"
                aria-label="Minimize player"
              >
                <ChevronDown className="h-4 w-4" />
              </Button>
            )}
            {onClose && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute -top-3 right-0 h-8 w-8 rounded-full border bg-background/90 shadow-sm hover:bg-accent md:hidden"
                onClick={onClose}
                aria-label="Close player"
              >
                <X className="h-4 w-4" />
              </Button>
            )}

            <div className="flex items-center gap-2 sm:gap-3 md:justify-between md:gap-4">
              {/* Now playing */}
              <div className="flex min-w-0 flex-1 items-center gap-2.5 md:w-1/4 md:flex-none">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-card md:h-11 md:w-11">
                  <ListMusic className="h-4 w-4 md:h-5 md:w-5" />
                </div>
                <div className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold sm:text-sm">
                    {surahName ? surahName : "Now playing"}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground md:text-xs">
                    {mode === "surah" ? "Full surah" : `Ayah ${currentVerse} / ${totalVerses}`} ·{" "}
                    {currentReciter?.name}
                  </span>
                </div>
              </div>

              {/* Transport */}
              <div className="flex shrink-0 items-center justify-center gap-1 sm:gap-2 md:gap-3">
                <Button size="icon" variant="ghost" onClick={handleManualPrevious} disabled={isLoading} className="h-9 w-9 rounded-full md:h-10 md:w-10" aria-label="Previous ayah">
                  <SkipBack className="h-4 w-4 md:h-5 md:w-5" />
                </Button>
                <Button
                  size="icon"
                  className="h-12 w-12 rounded-full bg-brand-gradient shadow-lift md:h-14 md:w-14"
                  onClick={togglePlayPause}
                  disabled={!audioUrl || isLoading}
                  aria-label={isPlaying ? "Pause" : "Play"}
                >
                  {isPlaying ? <Pause className="h-5 w-5 md:h-6 md:w-6" /> : <Play className="ml-0.5 h-5 w-5 md:h-6 md:w-6" />}
                </Button>
                <Button size="icon" variant="ghost" onClick={handleManualNext} disabled={isLoading} className="h-9 w-9 rounded-full md:h-10 md:w-10" aria-label="Next ayah">
                  <SkipForward className="h-4 w-4 md:h-5 md:w-5" />
                </Button>
              </div>

              {/* Keeps the transport centred on desktop now that the utilities sit in the row below */}
              <div className="hidden md:block md:w-1/4" />
            </div>

            {/* Secondary row: utilities + reciter picker */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-2 border-t border-border/60 pt-2 sm:mt-3 sm:pt-3">
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground sm:text-xs">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
              <div className="flex min-w-0 items-center justify-end gap-1.5 md:gap-2">
                <button
                  onClick={toggleContinuousPlay}
                  title={continuousPlay ? "Continuous play: on" : "Continuous play: off"}
                  aria-label={continuousPlay ? "Turn off continuous play" : "Turn on continuous play"}
                  aria-pressed={continuousPlay}
                  className={cn(
                    "flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium transition-colors md:h-9 md:px-2.5",
                    continuousPlay ? "bg-primary/12 text-primary" : "text-muted-foreground hover:bg-accent"
                  )}
                >
                  <InfinityIcon className="h-4 w-4" />
                  <span className="hidden lg:inline">Continuous</span>
                </button>

                <button
                  onClick={cycleRepeat}
                  title={repeatLabel}
                  aria-label={repeatLabel}
                  className={cn(
                    "flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium transition-colors md:h-9 md:px-2.5",
                    repeatMode === "off" ? "text-muted-foreground hover:bg-accent" : "bg-primary/12 text-primary"
                  )}
                >
                  {repeatMode === "ayah" ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
                  <span className="hidden lg:inline">
                    {repeatMode === "off" ? "Off" : repeatMode === "ayah" ? "Ayah" : "Surah"}
                  </span>
                </button>

                <Select value={String(playbackSpeed)} onValueChange={(v) => setPlaybackSpeed(parseFloat(v))}>
                  <SelectTrigger className="h-8 w-[64px] shrink-0 rounded-full border-border/70 text-xs md:h-9 md:w-[74px]" aria-label="Playback speed">
                    <Gauge className="mr-1 h-3.5 w-3.5 text-muted-foreground" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SPEEDS.map((s) => (
                      <SelectItem key={s} value={String(s)} className="text-xs">
                        {s}x
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <button
                  onClick={handleToggleFavourite}
                  aria-label={isFavorite ? "Remove reciter from favourites" : "Favourite this reciter"}
                  title={isFavorite ? "Remove from favourites" : "Add to favourites"}
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors md:h-9 md:w-9",
                    isFavorite ? "text-rose-500" : "text-muted-foreground hover:bg-accent"
                  )}
                >
                  <Heart className={cn("h-4 w-4", isFavorite && "fill-current")} />
                </button>

                <div className="hidden items-center gap-2 lg:flex">
                  <button onClick={() => setMuted((m) => !m)} aria-label={muted ? "Unmute" : "Mute"} className="text-muted-foreground">
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <Slider value={[muted ? 0 : volume * 100]} max={100} step={1} onValueChange={(v) => { setVolume(v[0] / 100); setMuted(v[0] === 0); }} className="w-16" aria-label="Volume" />
                </div>

                <Select value={selectedReciter} onValueChange={onReciterChange} disabled={isLoading}>
                  <SelectTrigger className="h-8 w-[130px] max-w-[40vw] min-w-0 shrink rounded-full text-xs md:h-9 md:w-[170px]" aria-label="Select reciter">
                    <SelectValue placeholder="Reciter" />
                  </SelectTrigger>
                  <SelectContent className="max-h-[320px]">
                    {catalog.map((reciter) => (
                      <SelectItem key={reciter.identifier} value={reciter.identifier} className="text-xs">
                        {reciter.name}
                        {reciter.style ? <span className="text-muted-foreground"> · {reciter.style}</span> : null}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {onClose && (
                  <Button variant="ghost" size="icon" className="hidden h-8 w-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground md:flex" onClick={onClose} aria-label="Close player">
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return (
    <>
      <audio ref={audioRef} preload="auto" />
      {playerSlot ? createPortal(playerBar, playerSlot) : playerBar}
    </>
  );
}
