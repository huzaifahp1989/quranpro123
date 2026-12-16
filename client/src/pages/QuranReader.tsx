import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Loader2, BookOpen, Play, Mic, Settings2, Eye, EyeOff, CornerDownRight, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SurahSelector } from "@/components/SurahSelector";
import { VerseDisplay } from "@/components/VerseDisplay";
import { AudioPlayer } from "@/components/AudioPlayer";
import { TafseerPanel } from "@/components/TafseerPanel";
import { VoiceRecognitionButton } from "@/components/VoiceRecognitionButton";
import { TopNav } from "@/components/TopNav";
import { Surah, VerseWithTranslations, Tafseer, availableReciters, allJuz } from "@shared/schema";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettings, readerBgClass } from "@/lib/settings";
import { useReadingLog } from "@/hooks/use-reading-log";
import { useNotes } from "@/hooks/use-notes";
import { cn } from "@/lib/utils";

 

export default function QuranReader() {
  const { settings, toggleTheme } = useSettings();
  const theme = settings.theme;
  const { logAyahs, lastRead, setLastRead } = useReadingLog();
  const { noteFor, addNote, updateNote, deleteNote } = useNotes();

  const [mode, setMode] = useState<'surah' | 'juz'>('surah');
  const [selectedSurah, setSelectedSurah] = useState(() => {
    const s = parseInt(new URLSearchParams(window.location.search).get('surah') || '');
    return Number.isFinite(s) && s >= 1 && s <= 114 ? s : 1;
  });
  const [selectedJuz, setSelectedJuz] = useState(1);
  const [currentVerse, setCurrentVerse] = useState(() => {
    const a = parseInt(new URLSearchParams(window.location.search).get('ayah') || '');
    return Number.isFinite(a) && a >= 1 ? a : 1;
  });
  const [selectedReciter, setSelectedReciter] = useState(settings.defaultReciter);
  const [isTafseerOpen, setIsTafseerOpen] = useState(false);
  const [selectedVerseForTafseer, setSelectedVerseForTafseer] = useState<number | null>(null);
  const [tafsirEdition, setTafsirEdition] = useState<string>(() => {
    return localStorage.getItem("tafsirEdition") || settings.defaultTafsir;
  });
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [isPlayerVisible, setIsPlayerVisible] = useState(false);
  const [playerMinimized, setPlayerMinimized] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [shouldAutoPlay, setShouldAutoPlay] = useState(false);
  const [playMode, setPlayMode] = useState<'single' | 'continuous'>('continuous');
  const [pendingNavigation, setPendingNavigation] = useState<{ surah: number; ayah: number } | null>(null);
  const [bookmarkedVerses, setBookmarkedVerses] = useState<{ surah: number; ayah: number }[]>([]);
  const [memorizeMode, setMemorizeMode] = useState(false);
  const [jumpAyah, setJumpAyah] = useState("");
  const [noteTarget, setNoteTarget] = useState<number | null>(null);
  const [noteText, setNoteText] = useState("");
  const [noteTags, setNoteTags] = useState("");
  const loggedRef = useRef<string>("");

  const ALQURAN_CLOUD_API = 'https://api.alquran.cloud/v1';


  const { data: surahs, isLoading: isSurahsLoading } = useQuery<Surah[]>({
    queryKey: ['surahs'],
    queryFn: async () => {
      const res = await fetch(`${ALQURAN_CLOUD_API}/surah`);
      const json = await res.json();
      if (json.code !== 200 || !json.data) {
        throw new Error('Failed to fetch surahs');
      }
      const surahs: Surah[] = json.data.map((surah: any) => ({
        number: surah.number,
        name: surah.name,
        englishName: surah.englishName,
        englishNameTranslation: surah.englishNameTranslation,
        numberOfAyahs: surah.numberOfAyahs,
        revelationType: surah.revelationType,
      }));
      return surahs;
    },
  });

  const { data: verses, isLoading: isVersesLoading, error: versesError } = useQuery<VerseWithTranslations[]>({
    queryKey: ['content', mode, selectedSurah, selectedJuz, selectedReciter],
    queryFn: async () => {
      const editions = `quran-uthmani,${selectedReciter},ur.jalandhry,en.sahih`;
      const fetchSurah = async (surahNum: number): Promise<VerseWithTranslations[]> => {
        const res = await fetch(`${ALQURAN_CLOUD_API}/surah/${surahNum}/editions/${editions}`);
        const json = await res.json();
        if (json.code !== 200 || !json.data) {
          throw new Error('Failed to fetch surah data');
        }
        const [arabicData, audioData, urduData, englishData] = json.data;
        return arabicData.ayahs.map((ayah: any, index: number) => ({
          ayah: {
            number: ayah.number,
            numberInSurah: ayah.numberInSurah,
            text: ayah.text,
            audio: (() => {
              const raw = audioData.ayahs[index]?.audio || undefined;
              if (!raw) return undefined;
              return raw.replace(/^http:\/\//, "https://");
            })(),
            surah: {
              number: arabicData.number,
              name: arabicData.name,
              englishName: arabicData.englishName,
            },
          },
          urduTranslation: urduData?.ayahs?.[index]
            ? {
                text: urduData.ayahs[index].text || '',
                language: 'Urdu',
                translator: 'Fateh Muhammad Jalandhry',
              }
            : undefined,
          englishTranslation: englishData?.ayahs?.[index]
            ? {
                text: englishData.ayahs[index].text || '',
                language: 'English',
                translator: 'Sahih International',
              }
            : undefined,
        }));
      };

      if (mode === 'surah') {
        return await fetchSurah(selectedSurah);
      } else {
        try {
          const res = await fetch(`/api/juz/${selectedJuz}/${selectedReciter}`, { headers: { Accept: 'application/json' } });
          if (res.ok) {
            const json = await res.json().catch(() => null);
            if (Array.isArray(json)) {
              const mapped: VerseWithTranslations[] = json.map((item: any) => ({
                ayah: {
                  number: item.ayah.number,
                  numberInSurah: item.ayah.numberInSurah,
                  text: item.ayah.text,
                  audio: (() => {
                    const raw = item.ayah.audio || undefined;
                    if (!raw) return undefined;
                    const normalized = raw.replace(/^http:\/\//, "https://");
                    if (import.meta.env.DEV) {
                      return normalized.replace(
                        "https://cdn.islamic.network/quran/audio",
                        "/quran-audio"
                      );
                    }
                    return normalized;
                  })(),
                  surah: item.ayah.surah,
                },
                urduTranslation: item.urduTranslation,
                englishTranslation: item.englishTranslation,
              }));
              return mapped;
            }
          }
        } catch (_err) {}

        const juz = allJuz[selectedJuz - 1];
        const surahRange = Array.from({ length: juz.endSurah - juz.startSurah + 1 }, (_, i) => juz.startSurah + i);
        const all = await Promise.all(surahRange.map((s) => fetchSurah(s)));
        const combined = all.flat();
        const filtered = combined.filter((v) => {
          const sNum = v.ayah.surah?.number || 0;
          const aNum = v.ayah.numberInSurah;
          if (sNum === juz.startSurah && aNum < juz.startAyah) return false;
          if (sNum === juz.endSurah && aNum > juz.endAyah) return false;
          return true;
        });
        return filtered;
      }
    },
    enabled: mode === 'surah' ? selectedSurah > 0 : selectedJuz > 0,
  });

  useEffect(() => {
    if (mode === 'juz' && verses && verses.length > 0) {
      const s = verses[0]?.ayah?.surah?.number;
      if (s && s !== selectedSurah) {
        setSelectedSurah(s);
      }
    }
  }, [mode, verses]);

  

  const { data: tafseer, isLoading: isTafseerLoading, error: tafseerError } = useQuery<Tafseer>({
    queryKey: ['tafseer', selectedSurah, selectedVerseForTafseer, tafsirEdition],
    queryFn: async () => {
      const surahNum = selectedSurah;
      const ayahNum = selectedVerseForTafseer as number;
      const TAFSIR_CDN = 'https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir';
      const TAFSIR_NAMES: Record<string, string> = {
        'en-tafisr-ibn-kathir': 'Tafsir Ibn Kathir',
        'en-tafsir-maarif-ul-quran': 'Maariful Quran',
        'en-al-jalalayn': 'Tafsir Al-Jalalayn',
        'en-tafsir-ibn-abbas': 'Tafsir Ibn Abbas',
      };
      const editionsToTry = [
        tafsirEdition,
        'en-tafisr-ibn-kathir',
        'en-tafsir-maarif-ul-quran',
        'en-al-jalalayn',
        'en-tafsir-ibn-abbas',
      ];
      for (const edition of editionsToTry.filter((v, i, a) => a.indexOf(v) === i)) {
        try {
          const res = await fetch(`${TAFSIR_CDN}/${edition}/${surahNum}.json`);
          const data = await res.json();
          if (data?.ayahs && Array.isArray(data.ayahs)) {
            const ayahTafsir = data.ayahs.find((t: any) => t.ayah === ayahNum);
            if (ayahTafsir?.text) {
              return {
                ayahNumber: ayahNum,
                text: ayahTafsir.text,
                tafseerName: TAFSIR_NAMES[edition] || edition,
                language: 'English',
              } as Tafseer;
            }
          }
        } catch (_err) {
          continue;
        }
      }
      throw new Error('Tafseer not available for this verse');
    },
    enabled: selectedVerseForTafseer !== null && isTafseerOpen,
  });

  const handleTafsirEditionChange = (edition: string) => {
    setTafsirEdition(edition);
    localStorage.setItem("tafsirEdition", edition);
  };

  const currentSurah = surahs?.find(s => s.number === selectedSurah);
  const currentVerseData = verses?.[currentVerse - 1];
  const audioUrl = currentVerseData?.ayah?.audio || null;

  const handleSurahChange = (surahNumber: number) => {
    setSelectedSurah(surahNumber);
    setCurrentVerse(1);
    setSelectedVerseForTafseer(null);
    setIsAudioPlaying(false);
    setShouldAutoPlay(false);
    setIsPlayerVisible(false);
    setPlayMode('continuous');
  };

  const handleJuzChange = (juzNumber: number) => {
    const juz = allJuz.find(j => j.number === juzNumber);
    if (juz) {
      setSelectedJuz(juzNumber);
      setSelectedSurah(juz.startSurah);
      setCurrentVerse(1);
      setSelectedVerseForTafseer(null);
      setIsAudioPlaying(true);
      setShouldAutoPlay(true);
      setIsPlayerVisible(true);
      setPlayMode('continuous');
    }
  };

  const toggleBookmark = (surah: number, ayah: number) => {
    const isBookmarked = bookmarkedVerses.some(v => v.surah === surah && v.ayah === ayah);
    const next = isBookmarked
      ? bookmarkedVerses.filter(v => !(v.surah === surah && v.ayah === ayah))
      : [...bookmarkedVerses, { surah, ayah }];
    setBookmarkedVerses(next);
    try {
      localStorage.setItem('bookmarkedVerses', JSON.stringify(next));
    } catch {}
  };

  useEffect(() => {
    const saved = localStorage.getItem('bookmarkedVerses');
    if (saved) {
      setBookmarkedVerses(JSON.parse(saved));
    }
  }, []);

  // Track reading activity and remember the last read position
  useEffect(() => {
    const key = `${selectedSurah}:${currentVerse}`;
    if (loggedRef.current === key) return;
    loggedRef.current = key;
    logAyahs(1);
    setLastRead(selectedSurah, currentVerse);
  }, [selectedSurah, currentVerse, logAyahs, setLastRead]);

  // Auto-scroll to the verse currently playing
  useEffect(() => {
    if (mode !== 'surah') return;
    if (!settings.autoScrollToPlaying || !isAudioPlaying) return;
    const el = document.querySelector(`[data-verse-number="${currentVerse}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [currentVerse, mode, isAudioPlaying, settings.autoScrollToPlaying]);

  // Auto-minimize the player whenever audio is playing so the expanded panel
  // never covers the ayat being listened to. The user can still expand it
  // manually; it stays expanded until playback state changes again.
  useEffect(() => {
    if (isAudioPlaying) setPlayerMinimized(true);
  }, [isAudioPlaying]);

  // Collapse the surah/reciter control panel while listening so it doesn't take
  // up screen space; restore it when playback stops. Manual toggling persists
  // during playback since this only runs when the playing state changes.
  useEffect(() => {
    setControlsCollapsed(isAudioPlaying);
  }, [isAudioPlaying]);

  const openNoteEditor = (ayah: number) => {
    const existing = noteFor(selectedSurah, ayah);
    setNoteTarget(ayah);
    setNoteText(existing?.text || "");
    setNoteTags(existing?.tags.join(", ") || "");
  };

  const saveNote = () => {
    if (noteTarget === null) return;
    const existing = noteFor(selectedSurah, noteTarget);
    const tags = noteTags.split(",").map(t => t.trim()).filter(Boolean);
    if (existing) {
      if (noteText.trim()) updateNote(existing.id, { text: noteText, tags });
      else deleteNote(existing.id);
    } else if (noteText.trim()) {
      addNote(selectedSurah, noteTarget, noteText, tags);
    }
    setNoteTarget(null);
  };

  const handlePreviousVerse = () => {
    if (mode === 'juz') {
      if (currentVerse > 1) {
        setCurrentVerse(currentVerse - 1);
      } else {
        setIsAudioPlaying(false);
      }
      return;
    }

    if (currentVerse > 1) {
      setCurrentVerse(currentVerse - 1);
    } else if (selectedSurah > 1) {
      const previousSurah = surahs?.find(s => s.number === selectedSurah - 1);
      if (previousSurah) {
        setSelectedSurah(selectedSurah - 1);
        setCurrentVerse(previousSurah.numberOfAyahs);
      }
    }
  };

  const handleNextVerse = () => {
    setPlayMode('continuous');
    if (mode === 'juz') {
      if (verses && currentVerse < verses.length) {
        const nextVerse = currentVerse + 1;
        setCurrentVerse(nextVerse);
        setShouldAutoPlay(true);
      } else {
        setIsAudioPlaying(false);
      }
      return;
    }

    if (verses && currentVerse < verses.length) {
      const nextVerse = currentVerse + 1;
      setCurrentVerse(nextVerse);
      setShouldAutoPlay(true);
    } else if (selectedSurah < 114) {
      setSelectedSurah(selectedSurah + 1);
      setCurrentVerse(1);
      setShouldAutoPlay(true);
    } else {
      setIsAudioPlaying(false);
    }
  };

  const handleVerseClick = (verseNumberInSurah: number) => {
    // Select verse for tafseer but don't auto-open to avoid obstructing view
    setSelectedVerseForTafseer(verseNumberInSurah);
    
    // Play the verse
    if (verseNumberInSurah !== currentVerse) {
      setIsAudioPlaying(false);
    }
    setCurrentVerse(verseNumberInSurah);
    setShouldAutoPlay(true);
    // Show player UI when selecting a verse so it doesn't close unexpectedly
    setIsPlayerVisible(true);
    // Auto-minimize the player so it stays out of the way of the ayat being read
    setPlayerMinimized(true);
    // Ensure we signal playing so the component stays mounted
    setIsAudioPlaying(true);
    setPlayMode('single');
    
    // Scroll the verse into view (center) to ensure it's not obstructed by the player
    setTimeout(() => {
      const verseElement = document.querySelector(`[data-verse-number="${verseNumberInSurah}"]`);
      if (verseElement) {
        verseElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);
  };

  const handlePlayVerseClick = (verseNumberInSurah: number) => {
    if (verseNumberInSurah !== currentVerse) {
      setIsAudioPlaying(false);
    }
    setCurrentVerse(verseNumberInSurah);
    setShouldAutoPlay(true);
    setIsPlayerVisible(true);
    setPlayerMinimized(false);
    setPlayMode('continuous');

    // Scroll the verse into view
    setTimeout(() => {
      const verseElement = document.querySelector(`[data-verse-number="${verseNumberInSurah}"]`);
      if (verseElement) {
        verseElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);
  };

  const handleJumpToAyah = (ayah: number) => {
    const max = mode === 'surah' ? (currentSurah?.numberOfAyahs || verses?.length || ayah) : (verses?.length || ayah);
    const target = Math.min(Math.max(1, ayah), max);
    setCurrentVerse(target);
    if (mode === 'surah') setSelectedVerseForTafseer(target);
    setJumpAyah("");
    setTimeout(() => {
      const num = mode === 'surah' ? target : verses?.[target - 1]?.ayah.numberInSurah;
      const el = num ? document.querySelector(`[data-verse-number="${num}"]`) : null;
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  const handleAudioEnded = () => {
    if (playMode === 'single') {
      setIsAudioPlaying(false);
      // Keep player visible so user can replay if desired
      // setIsPlayerVisible(false); 
    } else {
      handleNextVerse();
    }
  };

  useEffect(() => {
    if (shouldAutoPlay) {
      const timer = setTimeout(() => setShouldAutoPlay(false), 100);
      return () => clearTimeout(timer);
    }
  }, [shouldAutoPlay]);

  // Handle pending navigation after verses load
  useEffect(() => {
    if (pendingNavigation && !isVersesLoading && verses && verses.length > 0) {
      const { surah, ayah } = pendingNavigation;
      
      // Verify we're on the correct Surah
      if (selectedSurah === surah) {
        // Set the verse
        setCurrentVerse(Math.min(ayah, verses.length));
        setIsAudioPlaying(true);
        setShouldAutoPlay(true);
        
        // Scroll to the verse
        setTimeout(() => {
          const verseElement = document.querySelector(`[data-verse-number="${ayah}"]`);
          if (verseElement) {
            verseElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 100);
        
        // Clear pending navigation
        setPendingNavigation(null);
      }
    }
  }, [pendingNavigation, isVersesLoading, verses, selectedSurah]);

  if (isSurahsLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-12 h-12 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading Quran...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("min-h-full pb-4", readerBgClass(settings.readerBg))}>
      <TopNav title="Al-Quran Al-Kareem" subtitle="The Noble Quran" theme={theme} onThemeToggle={toggleTheme} pageIcon="quran" />
      
      {surahs && (
        <div className="sticky top-16 z-30 bg-background/95 backdrop-blur border-b border-border">
          {controlsCollapsed ? (
            <div className="max-w-4xl mx-auto flex items-center justify-between gap-3 px-3 py-2 sm:px-6">
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-primary" />
                <span className="truncate text-sm font-medium">
                  {currentSurah ? `${currentSurah.number}. ${currentSurah.englishName}` : "Now playing"}
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="shrink-0 gap-1"
                onClick={() => setControlsCollapsed(false)}
                data-testid="btn-expand-controls"
              >
                <ChevronDown className="h-4 w-4" /> Show
              </Button>
            </div>
          ) : (
          <div className="max-w-4xl mx-auto px-3 sm:px-6 py-3">
            <div className="flex items-center gap-2 mb-3 overflow-x-auto pb-1 scrollbar-hide -mx-3 px-3 sm:mx-0 sm:px-0">
              <Button 
                size="sm" 
                variant={mode === 'surah' ? 'default' : 'outline'}
                onClick={() => setMode('surah')}
                data-testid="btn-mode-surah"
                className="shrink-0"
              >
                Surah
              </Button>
              <Button 
                size="sm" 
                variant={mode === 'juz' ? 'default' : 'outline'}
                onClick={() => setMode('juz')}
                data-testid="btn-mode-juz"
                className="shrink-0"
              >
                Juz
              </Button>

              <div className="w-px h-6 bg-border mx-1 shrink-0" />
              
              <Link href="/surahs">
                <Button variant="ghost" size="sm" className="shrink-0 text-muted-foreground hover:text-primary">All Surahs</Button>
              </Link>
              <Link href="/memorize">
                <Button variant="ghost" size="sm" className="shrink-0 text-muted-foreground hover:text-primary">Memorize</Button>
              </Link>
              <Link href="/kids">
                <Button variant="ghost" size="sm" className="shrink-0 text-muted-foreground hover:text-primary">Kids</Button>
              </Link>
              <Link href="/stories">
                <Button variant="ghost" size="sm" className="shrink-0 text-muted-foreground hover:text-primary">Stories</Button>
              </Link>
              <Link href="/books">
                <Button variant="ghost" size="sm" className="shrink-0 text-muted-foreground hover:text-primary">Books</Button>
              </Link>
              
              <div className="w-px h-6 bg-border mx-1 shrink-0" />

              <Button
                variant={isTafseerOpen ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setIsTafseerOpen(!isTafseerOpen)}
                className="shrink-0 gap-2"
                data-testid="btn-toggle-tafseer"
              >
                <BookOpen className="w-4 h-4" />
                <span className="hidden sm:inline">Tafseer</span>
              </Button>

              <Button
                variant={memorizeMode ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setMemorizeMode(!memorizeMode)}
                className="shrink-0 gap-2"
                data-testid="btn-toggle-memorize"
              >
                {memorizeMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span className="hidden sm:inline">Hide</span>
              </Button>

              <Link href="/settings">
                <Button variant="ghost" size="sm" className="shrink-0 gap-2 text-muted-foreground hover:text-primary">
                  <Settings2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Settings</span>
                </Button>
              </Link>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setControlsCollapsed(true)}
                className="shrink-0 gap-2 text-muted-foreground hover:text-primary"
                data-testid="btn-minimize-controls"
                title="Minimize controls"
              >
                <ChevronUp className="w-4 h-4" />
                <span className="hidden sm:inline">Minimize</span>
              </Button>

              {(isAudioPlaying && !isPlayerVisible) && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsPlayerVisible(true)}
                  className="shrink-0 gap-2 animate-in fade-in slide-in-from-top-1"
                >
                  <Play className="w-4 h-4 animate-pulse fill-current" />
                  <span className="hidden sm:inline">Now Playing</span>
                </Button>
              )}
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex-1">
                {mode === 'surah' ? (
                  <SurahSelector
                    surahs={surahs}
                    selectedSurah={selectedSurah}
                    onSurahChange={handleSurahChange}
                    isLoading={isVersesLoading}
                  />
                ) : (
                  <Select value={selectedJuz.toString()} onValueChange={(val) => handleJuzChange(parseInt(val))}>
                    <SelectTrigger className="border-primary/50" data-testid="select-juz">
                      <SelectValue placeholder="Choose a Juz" />
                    </SelectTrigger>
                    <SelectContent>
                      {allJuz.map((juz) => (
                        <SelectItem key={juz.number} value={juz.number.toString()}>
                          <span className="font-semibold">Juz {juz.number}: {juz.name}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div className="w-full sm:w-[240px]">
                <Select value={selectedReciter} onValueChange={setSelectedReciter}>
                  <SelectTrigger className="w-full h-11 border-primary/50" data-testid="select-reciter">
                    <div className="flex items-center gap-2 truncate">
                      <Mic className="w-4 h-4 text-muted-foreground shrink-0" />
                      <SelectValue placeholder="Select Reciter" />
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    {availableReciters.map((reciter) => (
                      <SelectItem key={reciter.identifier} value={reciter.identifier}>
                        <div className="flex flex-col text-left">
                          <span className="font-medium">{reciter.name}</span>
                          <span className="text-xs text-muted-foreground">{reciter.style}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {mode === 'surah' && (
                <div className="flex items-center gap-1 w-full sm:w-[150px]">
                  <Input
                    type="number"
                    min={1}
                    placeholder="Ayah #"
                    value={jumpAyah}
                    onChange={(e) => setJumpAyah(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const n = parseInt(jumpAyah, 10);
                        if (Number.isFinite(n)) handleJumpToAyah(n);
                      }
                    }}
                    className="h-11"
                    data-testid="input-jump-ayah"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-11 w-11 shrink-0"
                    title="Jump to ayah"
                    onClick={() => {
                      const n = parseInt(jumpAyah, 10);
                      if (Number.isFinite(n)) handleJumpToAyah(n);
                    }}
                  >
                    <CornerDownRight className="w-4 h-4" />
                  </Button>
                </div>
              )}
              
              <VoiceRecognitionButton
                verses={verses}
                surahs={surahs}
                currentSurah={selectedSurah}
                onOpenTafseer={(surah, ayah) => {
                  setSelectedVerseForTafseer(ayah);
                  setIsTafseerOpen(true);
                }}
                onNavigate={(surah: number, ayah: number) => {
                  console.log(`🎯 Voice Navigation: Surah ${surah}, Verse ${ayah}`);
                  
                  setSelectedVerseForTafseer(null);
                  setIsAudioPlaying(true);
                  setShouldAutoPlay(true);
                  setIsPlayerVisible(true);
                  
                  if (mode === 'juz' && verses && verses.length > 0) {
                    const idx = verses.findIndex(v => v.ayah.surah?.number === surah && v.ayah.numberInSurah === ayah);
                    if (idx >= 0) {
                      setCurrentVerse(idx + 1);
                      setIsAudioPlaying(true);
                      setShouldAutoPlay(true);
                      setTimeout(() => {
                        const verseElement = document.querySelector(`[data-verse-number="${ayah}"]`);
                        if (verseElement) {
                          verseElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }
                      }, 100);
                      return;
                    }
                  }
                  setMode('surah');
                  if (surah !== selectedSurah) {
                    setSelectedSurah(surah);
                    setPendingNavigation({ surah, ayah });
                  } else {
                    setCurrentVerse(ayah);
                    setIsAudioPlaying(true);
                    setShouldAutoPlay(true);
                    setTimeout(() => {
                      const verseElement = document.querySelector(`[data-verse-number="${ayah}"]`);
                      if (verseElement) {
                        verseElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }
                    }, 100);
                  }
                }}
              />
            </div>
          </div>
          )}
        </div>
      )}

      <main className={`max-w-5xl mx-auto px-4 sm:px-8 lg:px-12 pt-8 sm:pt-12 lg:pt-16 pb-16`}>
          {lastRead && (lastRead.surah !== selectedSurah || lastRead.ayah !== currentVerse) && (
            <div className="mb-8 flex flex-col sm:flex-row items-center justify-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
              <p className="text-sm text-muted-foreground">
                Continue reading from{" "}
                <span className="font-medium text-foreground">
                  {surahs?.find(s => s.number === lastRead.surah)?.englishName || `Surah ${lastRead.surah}`} • Ayah {lastRead.ayah}
                </span>
              </p>
              <Button
                size="sm"
                className="gap-2"
                onClick={() => {
                  setMode('surah');
                  if (lastRead.surah !== selectedSurah) {
                    setSelectedSurah(lastRead.surah);
                    setPendingNavigation({ surah: lastRead.surah, ayah: lastRead.ayah });
                  } else {
                    setCurrentVerse(lastRead.ayah);
                    setTimeout(() => {
                      document.querySelector(`[data-verse-number="${lastRead.ayah}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 100);
                  }
                }}
              >
                <CornerDownRight className="w-4 h-4" /> Continue
              </Button>
            </div>
          )}

          {currentSurah && (
            <div className="mb-12 sm:mb-16 text-center space-y-4">
              {mode === 'juz' && allJuz[selectedJuz - 1] && (
                <p className="text-sm sm:text-base text-primary font-bold uppercase tracking-widest mb-2">
                  Juz {selectedJuz}: {allJuz[selectedJuz - 1].name}
                </p>
              )}
              <h2 className="font-arabic text-5xl sm:text-7xl mb-4 leading-normal" data-testid="text-surah-name-arabic">
                {currentSurah.name}
              </h2>
              <div className="space-y-2">
                <p className="text-2xl sm:text-3xl font-bold" data-testid="text-surah-name-english">
                  {currentSurah.englishName}
                </p>
                <p className="text-sm sm:text-base text-muted-foreground font-medium">
                  {currentSurah.englishNameTranslation} • {currentSurah.numberOfAyahs} Verses • {currentSurah.revelationType}
                </p>
                <div className="pt-4 flex justify-center">
                  <Button
                    onClick={() => {
                      setCurrentVerse(1);
                      setShouldAutoPlay(true);
                      setIsPlayerVisible(true);
                      setPlayerMinimized(false);
                      setPlayMode('continuous');
                      setIsAudioPlaying(true);
                    }}
                    className="gap-2 rounded-full px-8"
                    size="lg"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    Play Surah
                  </Button>
                </div>
              </div>
            </div>
          )}

          {isVersesLoading ? (
            <div className="space-y-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="p-6 rounded-lg border border-border">
                  <Skeleton className="h-6 w-12 mb-4" />
                  <Skeleton className="h-20 w-full mb-4" />
                  <Skeleton className="h-16 w-full mb-3" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ))}
            </div>
          ) : verses && verses.length > 0 ? (
            <div data-testid="container-verses">
              {verses.map((verse, i) => {
                const isBookmarked = bookmarkedVerses.some(v => v.surah === selectedSurah && v.ayah === verse.ayah.numberInSurah);
                return (
                  <VerseDisplay
                    key={verse.ayah.number}
                    verse={verse}
                    memorizeMode={memorizeMode}
                    isBookmarked={isBookmarked}
                    hasNote={Boolean(noteFor(selectedSurah, verse.ayah.numberInSurah))}
                    isHighlighted={mode === 'juz' ? (i + 1) === currentVerse : verse.ayah.numberInSurah === currentVerse}
                    onBookmarkClick={() => toggleBookmark(selectedSurah, verse.ayah.numberInSurah)}
                    onNoteClick={() => openNoteEditor(verse.ayah.numberInSurah)}
                    onVerseClick={(num) => {
                      const target = mode === 'juz' ? (i + 1) : num;
                      handleVerseClick(target);
                    }}
                    onPlayClick={(num) => {
                      const target = mode === 'juz' ? (i + 1) : num;
                      handlePlayVerseClick(target);
                    }}
                  />
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <BookOpen className="w-16 h-16 text-muted-foreground/50 mb-4" />
              {versesError ? (
                <>
                  <p className="text-lg font-medium mb-2 text-destructive">Failed to load verses</p>
                  <p className="text-sm text-muted-foreground max-w-md">
                    {versesError instanceof Error ? versesError.message : "Unable to load Quran verses. Please check your internet connection and try again."}
                  </p>
                  <Button
                    variant="outline"
                    className="mt-4"
                    onClick={() => window.location.reload()}
                    data-testid="button-retry"
                  >
                    Reload Page
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-lg font-medium mb-2">No verses found</p>
                  <p className="text-sm text-muted-foreground">
                    Please select a surah to start reading
                  </p>
                </>
              )}
            </div>
          )}
        </main>

      

      {verses && (
        <div className={`md:hidden fixed right-4 z-50 transition-all duration-300 bottom-36`}>
          <VoiceRecognitionButton
            verses={verses}
            surahs={surahs}
            currentSurah={selectedSurah}
            onOpenTafseer={(surah, ayah) => {
              setSelectedVerseForTafseer(ayah);
              setIsTafseerOpen(true);
            }}
            onNavigate={(surah: number, ayah: number) => {
              console.log(`🎯 Mobile Voice Navigation: Surah ${surah}, Verse ${ayah}`);
              setSelectedVerseForTafseer(null);
              setIsAudioPlaying(true);
              setShouldAutoPlay(true);
              setIsPlayerVisible(true);
              if (mode === 'juz' && verses && verses.length > 0) {
                const idx = verses.findIndex(v => v.ayah.surah?.number === surah && v.ayah.numberInSurah === ayah);
                if (idx >= 0) {
                  setCurrentVerse(idx + 1);
                  setIsAudioPlaying(true);
                  setShouldAutoPlay(true);
                  setTimeout(() => {
                    const verseElement = document.querySelector(`[data-verse-number="${ayah}"]`);
                    if (verseElement) {
                      verseElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                  }, 100);
                  return;
                }
              }
              setMode('surah');
              if (surah !== selectedSurah) {
                setSelectedSurah(surah);
                setPendingNavigation({ surah, ayah });
              } else {
                setCurrentVerse(ayah);
                setIsAudioPlaying(true);
                setShouldAutoPlay(true);
                setTimeout(() => {
                  const verseElement = document.querySelector(`[data-verse-number="${ayah}"]`);
                  if (verseElement) {
                    verseElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }
                }, 100);
              }
            }}
          />
        </div>
      )}

      {verses && verses.length > 0 && (isPlayerVisible || isAudioPlaying || shouldAutoPlay) && (
        <AudioPlayer
          visible={isPlayerVisible}
          minimized={playerMinimized}
          onMinimizeToggle={() => setPlayerMinimized((v) => !v)}
          audioUrl={audioUrl}
          currentVerse={currentVerse}
          totalVerses={verses.length}
          onPrevious={handlePreviousVerse}
          onNext={handleNextVerse}
          onVerseChange={setCurrentVerse}
          selectedReciter={selectedReciter}
          onReciterChange={setSelectedReciter}
          isLoading={isVersesLoading}
          onPlayingChange={setIsAudioPlaying}
          shouldAutoPlay={shouldAutoPlay}
          isPlaying={isAudioPlaying}
          hasBottomNav={true}
          onClose={() => {
            setIsPlayerVisible(false);
            setIsAudioPlaying(false);
            setPlayerMinimized(false);
          }}
          onEnded={handleAudioEnded}
        />
      )}

      <TafseerPanel
        tafseer={tafseer || null}
        isOpen={isTafseerOpen}
        onToggle={() => setIsTafseerOpen(!isTafseerOpen)}
        isLoading={isTafseerLoading}
        verseNumber={selectedVerseForTafseer || undefined}
        surahNumber={selectedSurah}
        selectedEdition={tafsirEdition}
        onEditionChange={handleTafsirEditionChange}
        error={tafseerError?.message || null}
      />

      <Dialog open={noteTarget !== null} onOpenChange={(open) => { if (!open) setNoteTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Note on Surah {selectedSurah}:{noteTarget}</DialogTitle>
            <DialogDescription>Your notes are stored locally in this browser.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <textarea
              className="w-full min-h-[120px] rounded-md border border-input bg-background p-3 text-sm"
              placeholder="Write your reflection, tafsir insight, or reminder…"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
            />
            <Input
              placeholder="Tags (comma separated), e.g. patience, tawakkul"
              value={noteTags}
              onChange={(e) => setNoteTags(e.target.value)}
            />
          </div>
          <DialogFooter className="gap-2">
            {noteTarget !== null && noteFor(selectedSurah, noteTarget) && (
              <Button
                variant="ghost"
                className="text-destructive gap-2"
                onClick={() => {
                  const existing = noteFor(selectedSurah, noteTarget);
                  if (existing) deleteNote(existing.id);
                  setNoteTarget(null);
                }}
              >
                Delete
              </Button>
            )}
            <Button onClick={saveNote} className="gap-2">
              <CornerDownRight className="w-4 h-4" /> Save note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
