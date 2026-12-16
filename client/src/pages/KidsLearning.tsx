import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Play, Pause, RotateCcw, Volume2, Loader2, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TopNav } from "@/components/TopNav";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { VerseWithTranslations } from "@shared/schema";
import { Skeleton } from "@/components/ui/skeleton";
import { EnhancedQaidah } from "@/components/EnhancedQaidah";
import { useProgress } from "@/hooks/use-progress";
import { DuasSection } from "@/components/DuasSection";
import { KidsActivities } from "@/components/KidsActivities";
import { KidsRecitation } from "@/components/KidsRecitation";
import { KidsProgress } from "@/components/KidsProgress";
import { KidsLeaderboard } from "@/components/KidsLeaderboard";

interface LearningSection {
  id: string;
  name: string;
  arabicName: string;
  description: string;
  surahs: number[]; // Surah numbers to fetch
}

const learningSections: LearningSection[] = [
  {
    id: "juz-amma",
    name: "Juz Amma",
    arabicName: "جزء عمّ",
    description: "The 30th Part of the Quran - Perfect for beginners",
    surahs: [78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114],
  },
  {
    id: "yasin",
    name: "Surah Yasin",
    arabicName: "سورة يس",
    description: "The Heart of the Quran",
    surahs: [36],
  },
  {
    id: "mulk",
    name: "Surah Al-Mulk",
    arabicName: "سورة الملك",
    description: "Protection from the Punishment of the Grave",
    surahs: [67],
  },
  {
    id: "waqiah",
    name: "Surah Al-Waqiah",
    arabicName: "سورة الواقعة",
    description: "The Inevitable Event",
    surahs: [56],
  },
];

const reciters = [
  { id: "ar.minshawi", name: "Mohamed Siddiq al-Minshawi (Murattal)", shortName: "Minshawi" },
  { id: "ar.abdulsamad", name: "Abdul Samad", shortName: "Samad" },
  { id: "ar.parhizgar", name: "Hani Rifai", shortName: "Rifai" },
];

export default function KidsLearning() {
  const [selectedSection, setSelectedSection] = useState<string>("juz-amma");
  const [selectedReciter, setSelectedReciter] = useState(reciters[0].id);
  const [currentSurahIndex, setCurrentSurahIndex] = useState(0);
  const [currentVerseIndex, setCurrentVerseIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRepeating, setIsRepeating] = useState(false);
  const [volume, setVolume] = useState([80]);
  const [mainTab, setMainTab] = useState<string>("quran");
  const audioRef = useRef<HTMLAudioElement>(null);
  const { trackKidsUsage } = useProgress();
  const [parentalSettings, setParentalSettings] = useState<{ restrictContent?: boolean }>(() => {
    try {
      const raw = localStorage.getItem("parentalSettings");
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  });

  const filteredSections = parentalSettings.restrictContent ? learningSections.filter(s => s.id === "juz-amma") : learningSections;
  const currentSection = filteredSections.find(s => s.id === selectedSection) || filteredSections[0];
  const currentSurahNumber = currentSection?.surahs[currentSurahIndex];

  const { data: verses, isLoading } = useQuery<VerseWithTranslations[]>({
    queryKey: ['/api/surah', currentSurahNumber, selectedReciter],
    enabled: !!currentSurahNumber && mainTab === "quran",
  });

  const currentVerse = verses?.[currentVerseIndex];
  const audioUrl = currentVerse?.ayah?.audio;

  // Handle audio events
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleEnded = () => {
      if (isRepeating) {
        // Replay the same verse
        audio.currentTime = 0;
        audio.play();
      } else if (verses && currentVerseIndex < verses.length - 1) {
        // Move to next verse
        setCurrentVerseIndex(prev => prev + 1);
      } else if (currentSection && currentSurahIndex < currentSection.surahs.length - 1) {
        // Move to next surah
        setCurrentSurahIndex(prev => prev + 1);
        setCurrentVerseIndex(0);
      } else {
        // Finished all
        setIsPlaying(false);
      }
    };

    audio.addEventListener('ended', handleEnded);
    return () => audio.removeEventListener('ended', handleEnded);
  }, [isRepeating, currentVerseIndex, currentSurahIndex, currentSection, verses]);

  // Update audio source
  useEffect(() => {
    const audio = audioRef.current;
    if (audio && audioUrl) {
      audio.src = audioUrl;
      if (isPlaying) {
        audio.play().catch(() => setIsPlaying(false));
      }
    }
  }, [audioUrl, isPlaying]);

  useEffect(() => {
    const id = setInterval(() => { trackKidsUsage(5); }, 5000);
    return () => clearInterval(id);
  }, [trackKidsUsage]);

  // Update volume
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.volume = volume[0] / 100;
    }
  }, [volume]);

  const handlePlayPause = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };

  const handleStop = () => {
    const audio = audioRef.current;
    if (!audio) return;
    
    audio.pause();
    audio.currentTime = 0;
    setIsPlaying(false);
  };

  const handleRepeatToggle = () => {
    setIsRepeating(!isRepeating);
  };

  const handlePreviousVerse = () => {
    if (currentVerseIndex > 0) {
      setCurrentVerseIndex(prev => prev - 1);
    } else if (currentSurahIndex > 0) {
      setCurrentSurahIndex(prev => prev - 1);
      setCurrentVerseIndex(0);
    }
  };

  const handleNextVerse = () => {
    if (verses && currentVerseIndex < verses.length - 1) {
      setCurrentVerseIndex(prev => prev + 1);
    } else if (currentSection && currentSurahIndex < currentSection.surahs.length - 1) {
      setCurrentSurahIndex(prev => prev + 1);
      setCurrentVerseIndex(0);
    }
  };

  const handleSectionChange = (sectionId: string) => {
    setSelectedSection(sectionId);
    setCurrentSurahIndex(0);
    setCurrentVerseIndex(0);
    handleStop();
  };

  const handleVerseSelect = (verseNumber: string) => {
    const verseIndex = parseInt(verseNumber) - 1;
    if (verseIndex >= 0 && verses && verseIndex < verses.length) {
      setCurrentVerseIndex(verseIndex);
    }
  };

  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') as 'light' | 'dark' | null;
    if (savedTheme) {
      setTheme(savedTheme);
    }
  }, []);

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    localStorage.setItem('theme', newTheme);
    document.documentElement.classList.toggle('dark', newTheme === 'dark');
  };

  return (
    <div className="min-h-screen bg-background">
      <audio ref={audioRef} preload="auto" />
      <TopNav title="Learn Quran for Kids" subtitle="Listen, Learn, and Repeat" theme={theme} onThemeToggle={toggleTheme} pageIcon="kids" />

      <main className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 lg:py-8">
        
        {/* Progress Section */}
        <div className="grid gap-6 md:grid-cols-2 mb-8">
          <KidsProgress userId={1} />
          <KidsLeaderboard />
        </div>

        <Tabs value={mainTab} onValueChange={setMainTab} className="mb-8">
          <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 mb-6">
            <TabsTrigger value="quran" data-testid="tab-main-quran" className="text-xs sm:text-sm">
              Practice
            </TabsTrigger>
            <TabsTrigger value="qaidah" data-testid="tab-main-qaidah" className="text-xs sm:text-sm">
              Alphabet
            </TabsTrigger>
            <TabsTrigger value="duas" data-testid="tab-main-duas" className="text-xs sm:text-sm">
              Duas
            </TabsTrigger>
            <TabsTrigger value="activities" data-testid="tab-main-activities" className="text-xs sm:text-sm">
              Activities
            </TabsTrigger>
          </TabsList>

          <TabsContent value="quran">
            <KidsRecitation userId={1} />
          </TabsContent>

          <TabsContent value="qaidah">
            <EnhancedQaidah />
          </TabsContent>

          <TabsContent value="duas">
            <DuasSection />
          </TabsContent>

          <TabsContent value="activities">
            <KidsActivities userId={1} onTabChange={setMainTab} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
