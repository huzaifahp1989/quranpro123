import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { Play, Pause, SkipBack, SkipForward, Volume2, Repeat, Square, Zap, X, ChevronUp, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { availableReciters, Reciter } from "@shared/schema";
import { toast } from "@/hooks/use-toast";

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
  minimized?: boolean;
  onMinimizeToggle?: () => void;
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
  minimized = false,
  onMinimizeToggle,
  visible = true
}: AudioPlayerProps & { visible?: boolean }) {
  const [isPlaying, setIsPlaying] = useState(false);

  // Sync internal playing state with external state from parent
  useEffect(() => {
    if (externalIsPlaying === undefined) return;
    if (externalIsPlaying === isPlaying) return;

    setIsPlaying(externalIsPlaying);
    const audio = audioRef.current;
    if (!audio) return;

    if (externalIsPlaying) {
      // Only attempt to play if we have a source
      if (!audio.src) {
        setIsPlaying(false);
        onPlayingChange?.(false);
        return;
      }
      audio.play().catch(() => {
        setIsPlaying(false);
        onPlayingChange?.(false);
      });
    } else {
      audio.pause();
    }
  }, [externalIsPlaying, isPlaying, onPlayingChange]);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isRepeating, setIsRepeating] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const attemptedFallbackReciterRef = useRef<boolean>(false);
  const fallbackCandidatesRef = useRef<string[]>([]);
  const fallbackIndexRef = useRef<number>(0);
  const silentUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (audioRef.current && audioUrl) {
      fallbackCandidatesRef.current = buildFallbackCandidates(audioUrl);
      fallbackIndexRef.current = 0;
      audioRef.current.preload = 'auto';
      audioRef.current.src = fallbackCandidatesRef.current[0] || audioUrl;
      audioRef.current.load();
      const audio = audioRef.current;
      const handleReady = () => {
        if (isPlaying || shouldAutoPlay) {
          audio.play().catch(() => {
            setIsPlaying(false);
            onPlayingChange?.(false);
          });
        }
      };
      audio.addEventListener('canplaythrough', handleReady, { once: true });
    }
  }, [audioUrl, isPlaying, shouldAutoPlay, onPlayingChange]);

  function buildFallbackCandidates(url: string | null): string[] {
    if (!url) return [];
    const candidates = [url];
    // Try lower bitrates if the URL is from islamic.network
    // Replace /128/ with /64/ and /32/ where applicable
    if (url.includes('/128/')) {
      candidates.push(url.replace('/128/', '/64/'));
      candidates.push(url.replace('/128/', '/32/'));
    }
    return Array.from(new Set(candidates));
  }

  function createSilentWavUrl(durationMs: number): string {
    const sampleRate = 44100;
    const numChannels = 1;
    const bytesPerSample = 2;
    const numSamples = Math.floor((durationMs / 1000) * sampleRate);

    const headerSize = 44;
    const dataSize = numSamples * numChannels * bytesPerSample;
    const buffer = new ArrayBuffer(headerSize + dataSize);
    const view = new DataView(buffer);

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
    view.setUint16(32, numChannels * bytesPerSample, true);
    view.setUint16(34, bytesPerSample * 8, true);
    writeString(view, 36, 'data');
    view.setUint32(40, dataSize, true);

    for (let i = 0; i < numSamples; i++) {
      const offset = headerSize + i * bytesPerSample;
      view.setInt16(offset, 0, true);
    }

    const blob = new Blob([view], { type: 'audio/wav' });
    return URL.createObjectURL(blob);
  }

  function writeString(view: DataView, offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleDurationChange = () => setDuration(audio.duration);
    const handleEnded = () => {
      if (isRepeating) {
        // Repeat the same verse
        audio.currentTime = 0;
        audio.play();
      } else if (externalOnEnded) {
        externalOnEnded();
      } else {
        // Always call onNext - let parent (QuranReader) decide if there's more content
        // This enables continuous playback across surahs
        setTimeout(() => {
          onNext();
        }, 300);
      }
    };

    const handleError = () => {
      setIsPlaying(false);
      onPlayingChange?.(false);
      const nextIdx = fallbackIndexRef.current + 1;
      const nextUrl = fallbackCandidatesRef.current[nextIdx];
      if (nextUrl && audioRef.current) {
        fallbackIndexRef.current = nextIdx;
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
      if (isPlaying) {
        setTimeout(() => { try { a.play(); } catch {} }, 200);
      }
    };

    const handleStalled = () => {
      const a = audioRef.current;
      if (!a) return;
      const nextIdx = fallbackIndexRef.current + 1;
      const nextUrl = fallbackCandidatesRef.current[nextIdx];
      if (nextUrl) {
        fallbackIndexRef.current = nextIdx;
        a.src = nextUrl;
        a.load();
        a.play().catch(() => {});
      } else {
        setTimeout(() => { try { a.play(); } catch {} }, 200);
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('durationchange', handleDurationChange);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);
    audio.addEventListener('abort', handleAbort);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('stalled', handleStalled);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('durationchange', handleDurationChange);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audio.removeEventListener('abort', handleAbort);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('stalled', handleStalled);
    };
  }, [currentVerse, totalVerses, onNext, isRepeating]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  const increaseSpeed = () => {
    const newSpeed = Math.min(playbackSpeed + 0.25, 2.0);
    setPlaybackSpeed(newSpeed);
  };

  const decreaseSpeed = () => {
    const newSpeed = Math.max(playbackSpeed - 0.25, 0.5);
    setPlaybackSpeed(newSpeed);
  };

  // Handle auto-play trigger from parent (e.g., when clicking play on a verse)
  useEffect(() => {
    if (shouldAutoPlay && audioRef.current && audioUrl) {
      audioRef.current.play().then(() => {
        setIsPlaying(true);
        onPlayingChange?.(true);
      }).catch(error => {
        console.log("Auto-play prevented:", error);
      });
    }
  }, [shouldAutoPlay, audioUrl]);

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

  const handleStop = () => {
    if (!audioRef.current) return;
    
    audioRef.current.pause();
    audioRef.current.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
    onPlayingChange?.(false);
  };

  // Manual navigation should pause playback
  const handleManualNext = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    onPlayingChange?.(false);
    onNext();
  };

  const handleManualPrevious = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    onPlayingChange?.(false);
    onPrevious();
  };

  const toggleRepeat = () => {
    setIsRepeating(!isRepeating);
  };

  const handleSeek = (value: number[]) => {
    if (audioRef.current) {
      audioRef.current.currentTime = value[0];
      setCurrentTime(value[0]);
    }
  };

  const formatTime = (time: number) => {
    if (isNaN(time)) return "0:00";
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const currentReciter = availableReciters.find(r => r.identifier === selectedReciter);

  // Render the player into the docked footer slot (outside the scroll area) so it
  // never overlays the verses. Falls back to inline rendering if the slot is absent.
  const playerSlot = typeof document !== "undefined" ? document.getElementById("player-slot") : null;

  const playerBar = (
    <>
      {visible && minimized && (
        <div className="w-full border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)]">
          <div
            className="w-full h-1 bg-secondary cursor-pointer"
            onClick={(e) => {
              if (!audioUrl) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const percent = (e.clientX - rect.left) / rect.width;
              handleSeek([percent * (duration || 100)]);
            }}
          >
            <div
              className="h-full bg-primary transition-all duration-100 ease-linear"
              style={{ width: `${(currentTime / (duration || 100)) * 100}%` }}
            />
          </div>
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2 pb-3">
            <Button
              size="icon"
              className="h-10 w-10 shrink-0 rounded-full shadow-md"
              onClick={togglePlayPause}
              disabled={!audioUrl || isLoading}
            >
              {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
            </Button>
            <div className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">Verse {currentVerse} of {totalVerses}</span>
              <span className="block truncate text-xs text-muted-foreground">{currentReciter?.name}</span>
            </div>
            {onMinimizeToggle && (
              <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={onMinimizeToggle} title="Expand player">
                <ChevronUp className="w-5 h-5" />
              </Button>
            )}
            {onClose && (
              <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={onClose} title="Close player">
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      )}

      {visible && !minimized && (
        <div className="w-full border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 pb-6 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)]">
          {/* Progress bar at the top edge */}
          <div className="w-full h-1 bg-secondary cursor-pointer group" onClick={(e) => {
            if (!audioUrl) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const percent = (e.clientX - rect.left) / rect.width;
            handleSeek([percent * (duration || 100)]);
          }}>
            <div 
              className="h-full bg-primary transition-all duration-100 ease-linear relative"
              style={{ width: `${(currentTime / (duration || 100)) * 100}%` }}
            >
              <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-primary rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-sm" />
            </div>
          </div>

          <div className="max-w-5xl mx-auto px-4 py-3 relative">
            {onMinimizeToggle && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute left-1/2 -translate-x-1/2 -top-3 h-6 w-9 rounded-full bg-background/80 shadow-sm border hover:bg-accent"
                onClick={onMinimizeToggle}
                title="Minimize player"
              >
                <ChevronDown className="w-4 h-4" />
              </Button>
            )}
            {onClose && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute right-0 -top-3 h-8 w-8 rounded-full bg-background/80 shadow-sm border hover:bg-accent md:hidden"
                onClick={onClose}
              >
                <X className="w-4 h-4" />
              </Button>
            )}
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              
              {/* Left: Verse Info */}
              <div className="flex items-center gap-4 w-full md:w-1/4 justify-between md:justify-start">
                <div className="flex flex-col min-w-0">
                    <span className="text-sm font-medium truncate">Verse {currentVerse} of {totalVerses}</span>
                    <span className="text-xs text-muted-foreground truncate">{currentReciter?.name}</span>
                </div>
                <div className="text-xs font-mono text-muted-foreground md:hidden">
                    {formatTime(currentTime)} / {formatTime(duration)}
                </div>
              </div>

              {/* Center: Controls */}
              <div className="flex items-center justify-center gap-2 flex-1">
                <Button
                    size="icon"
                    variant="ghost"
                    onClick={handleManualPrevious}
                    disabled={isLoading}
                    className="h-10 w-10 text-muted-foreground hover:text-foreground"
                >
                    <SkipBack className="w-5 h-5" />
                </Button>

                <Button
                    size="icon"
                    className="h-12 w-12 rounded-full shadow-md"
                    onClick={togglePlayPause}
                    disabled={!audioUrl || isLoading}
                >
                    {isPlaying ? (
                      <Pause className="w-6 h-6" />
                    ) : (
                      <Play className="w-6 h-6 ml-0.5" />
                    )}
                </Button>

                <Button
                    size="icon"
                    variant="ghost"
                    onClick={handleManualNext}
                    disabled={isLoading}
                    className="h-10 w-10 text-muted-foreground hover:text-foreground"
                >
                    <SkipForward className="w-5 h-5" />
                </Button>
              </div>

              {/* Right: Settings & Reciter */}
              <div className="hidden md:flex items-center justify-end gap-4 w-1/4">
                <span className="text-xs font-mono text-muted-foreground">
                    {formatTime(currentTime)} / {formatTime(duration)}
                </span>
                
                <div className="flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-muted-foreground" />
                    <Slider
                      value={[volume * 100]}
                      max={100}
                      step={1}
                      onValueChange={(value) => setVolume(value[0] / 100)}
                      className="w-20"
                    />
                </div>

                <Select
                    value={selectedReciter}
                    onValueChange={onReciterChange}
                    disabled={isLoading}
                  >
                    <SelectTrigger className="w-[140px] h-8 text-xs">
                      <SelectValue placeholder="Reciter" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableReciters.map((reciter) => (
                        <SelectItem
                          key={reciter.identifier}
                          value={reciter.identifier}
                          className="text-xs"
                        >
                          {reciter.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                {onClose && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-foreground hidden md:flex"
                      onClick={onClose}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                )}
              </div>

              {/* Mobile Secondary Controls (Speed/Reciter/Repeat) - Collapsible or small row */}
              <div className="flex md:hidden items-center justify-between w-full gap-2 border-t pt-2 border-border/50">
                <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs gap-1"
                    onClick={toggleRepeat}
                >
                    <Repeat className={`w-3 h-3 ${isRepeating ? "text-primary" : ""}`} />
                    Repeat
                </Button>
                
                <div className="flex items-center gap-1">
                  <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0"
                      onClick={increaseSpeed}
                  >
                      <span className="text-xs font-bold">{playbackSpeed}x</span>
                  </Button>
                </div>

                <Select
                    value={selectedReciter}
                    onValueChange={onReciterChange}
                    disabled={isLoading}
                  >
                    <SelectTrigger className="w-[120px] h-8 text-xs border-0 bg-transparent shadow-none justify-end px-0">
                      <span className="truncate mr-2">{currentReciter?.name.split(' ')[0]}</span>
                    </SelectTrigger>
                    <SelectContent>
                      {availableReciters.map((reciter) => (
                        <SelectItem key={reciter.identifier} value={reciter.identifier}>
                          {reciter.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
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
