import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Mic, MicOff, Play, Pause, RotateCcw, Award, CheckCircle2, XCircle, AlertTriangle, Volume2, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useVoiceRecognition } from "@/hooks/use-voice-recognition";
import { VerseWithTranslations } from "@shared/schema";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";

// Constants
const SURAH_LESSONS: Record<number, string> = {
  1: "This is the opening of the Quran. It teaches us to ask Allah for guidance.",
  112: "This Surah teaches us that Allah is One and Unique.",
  113: "We ask Allah to protect us from bad things in the dark.",
  114: "We ask Allah to protect us from bad whispers.",
  108: "Allah gave us many gifts, so we should pray and be thankful.",
};

// Helper functions
function normalizeArabic(text: string): string {
  return (text || "")
    .replace(/[\u064B-\u0652]/g, "")
    .replace(/[\u0640\u061C\u200E\u200F]/g, "")
    .replace(/[ًٌٍَُِّْ]/g, "")
    .replace(/أ/g, "ا")
    .replace(/إ/g, "ا")
    .replace(/آ/g, "ا")
    .replace(/ٱ/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ئ/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ء/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text: string): string[] {
  return normalizeArabic(text).split(/\s+/).filter(w => w.length > 0);
}

function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const len = Math.max(a.length, b.length);
  let match = 0;
  const m = Math.min(a.length, b.length);
  for (let i = 0; i < m; i++) {
    if (a[i] === b[i]) match++;
  }
  return match / len;
}

function alignAndDetect(expectedText: string, spokenText: string) {
  const expected = tokenize(expectedText);
  const spoken = tokenize(spokenText);
  let j = 0;
  const statuses: { index: number; status: "ok" | "pronunciation" | "omission" | "addition" | "sequence" }[] = [];
  
  for (let i = 0; i < expected.length; i++) {
    const e = expected[i];
    const s = spoken[j];
    
    if (s === undefined) {
      statuses.push({ index: i, status: "omission" });
      continue;
    }
    
    if (s === e) {
      statuses.push({ index: i, status: "ok" });
      j++;
      continue;
    }
    
    const sim = similarity(e, s);
    if (sim >= 0.6) {
      statuses.push({ index: i, status: "pronunciation" });
      j++;
      continue;
    }
    
    if (j + 1 < spoken.length && spoken[j + 1] === e) {
      statuses.push({ index: i, status: "sequence" });
      j += 2;
      continue;
    }
    
    statuses.push({ index: i, status: "omission" });
  }
  
  return statuses;
}

function firstArabicLetter(word: string): string | null {
  for (const ch of word) {
    const code = ch.charCodeAt(0);
    if (code >= 0x0621 && code <= 0x064A) return ch;
  }
  return null;
}

function analyzeTajweed(tokens: string[]): Record<number, string> {
  const res: Record<number, string> = {};
  const ikhfaSet = new Set(["ت","ث","ج","د","ذ","ز","س","ش","ص","ض","ط","ظ","ف","ق","ك"]);
  const idghamGhunnahSet = new Set(["ي","ن","م","و"]);
  const idghamNoGhunnahSet = new Set(["ر","ل"]);
  const izharSet = new Set(["ء","ا","ه","ح","خ","ع","غ"]);
  
  for (let i = 0; i < tokens.length; i++) {
    const cur = tokens[i] || "";
    const next = tokens[i + 1] || "";
    const nextInit = firstArabicLetter(next) || "";
    const hasNunSukun = /نْ/.test(cur) || /[\u064B-\u064D]$/.test(cur);
    
    if (hasNunSukun && nextInit) {
      if (ikhfaSet.has(nextInit)) res[i] = "ikhfa";
      else if (idghamGhunnahSet.has(nextInit)) res[i] = "idgham_ghunnah";
      else if (idghamNoGhunnahSet.has(nextInit)) res[i] = "idgham_no_ghunnah";
      else if (izharSet.has(nextInit)) res[i] = "izhar";
    }
    
    const hasMeemSukun = /مْ/.test(cur);
    const nextMeemOrBa = nextInit === "م" || nextInit === "ب";
    if (hasMeemSukun && nextMeemOrBa) {
      if (nextInit === "ب") res[i] = res[i] ? res[i] : "ikhfa_shafawi";
      else if (nextInit === "م") res[i] = res[i] ? res[i] : "idgham_shafawi";
    }
    
    const hasQalqalah = /[قطبجد]ْ/.test(cur) || /[قطبجد]$/.test(cur);
    if (hasQalqalah) res[i] = res[i] ? res[i] : "qalqalah";
    
    const maddMark = /\u0653/.test(cur);
    const maddLetters = /[اوي]/.test(cur);
    const hamzahNext = /ء/.test(next) || /أ|إ/.test(next);
    if (maddMark || maddLetters) {
      res[i] = res[i] ? res[i] : hamzahNext ? "madd_hamzah" : "madd";
    }
  }
  return res;
}

interface KidsRecitationProps {
  userId?: number;
}

const DEMO_USER_ID = 1;

export function KidsRecitation({ userId = DEMO_USER_ID }: KidsRecitationProps) {
  const [selectedSurah, setSelectedSurah] = useState(1);
  const [currentAyahIndex, setCurrentAyahIndex] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastScore, setLastScore] = useState<number | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const [wordStatuses, setWordStatuses] = useState<{ index: number; status: "ok" | "pronunciation" | "omission" | "addition" | "sequence" }[]>([]);
  const [tajweedRules, setTajweedRules] = useState<Record<number, string>>({});
  
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const audioRef = useRef<HTMLAudioElement>(null);

  // Voice Recognition Hook
  const { 
    isListening, 
    transcript, 
    finalTranscript, 
    startListening, 
    stopListening, 
    requestPermission 
  } = useVoiceRecognition("ar-SA", { autoRestart: false });

  // Fetch Surah Verses
  const { data: verses, isLoading } = useQuery<VerseWithTranslations[]>({
    queryKey: ['surah', selectedSurah],
    queryFn: async () => {
      const res = await fetch(`https://api.alquran.cloud/v1/surah/${selectedSurah}/editions/quran-uthmani,ar.alafasy,en.sahih`);
      const json = await res.json();
      const [arabic, audio, english] = json.data;
      
      return arabic.ayahs.map((ayah: any, index: number) => ({
        ayah: {
          ...ayah,
          audio: audio.ayahs[index].audio,
          englishTranslation: english.ayahs[index].text
        }
      }));
    }
  });

  const currentVerse = verses?.[currentAyahIndex];

  // Analyze Tajweed on verse change
  useEffect(() => {
    if (currentVerse) {
      const tokens = tokenize(currentVerse.ayah.text);
      setTajweedRules(analyzeTajweed(tokens));
      setWordStatuses([]);
    }
  }, [currentVerse]);

  // Save Attempt Mutation
  const saveAttempt = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch('/api/kids/recitation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (!res.ok) throw new Error('Failed to save attempt');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/kids/progress'] });
      queryClient.invalidateQueries({ queryKey: ['/api/kids/daily-challenge'] });
      toast({
        title: "Progress Saved!",
        description: "Your recitation score has been recorded.",
        variant: "default",
      });
    }
  });

  // Handle Analysis
  useEffect(() => {
    if (finalTranscript && currentVerse) {
      handleAnalysis(finalTranscript);
    }
  }, [finalTranscript]);

  const handleAnalysis = (spokenText: string) => {
    if (!currentVerse) return;

    const statuses = alignAndDetect(currentVerse.ayah.text, spokenText);
    setWordStatuses(statuses);
    
    // Calculate score based on statuses
    const totalWords = statuses.length;
    const correctWords = statuses.filter(s => s.status === 'ok').length;
    const score = totalWords > 0 ? Math.round((correctWords / totalWords) * 100) : 0;
    
    setLastScore(score);
    
    // Generate Feedback
    if (score >= 90) {
      setFeedback("Excellent! MashaAllah!");
      setShowConfetti(true);
    } else if (score >= 70) {
      setFeedback("Good effort! Almost perfect.");
    } else {
      setFeedback("Keep practicing! Try again.");
    }

    // Save to DB
    saveAttempt.mutate({
      userId,
      surahNumber: selectedSurah,
      ayahNumber: currentVerse.ayah.numberInSurah,
      score,
      mistakes: JSON.stringify(statuses.filter(s => s.status !== 'ok'))
    });

    if (isListening) stopListening();
    setIsRecording(false);
  };

  const toggleRecording = async () => {
    if (isRecording) {
      stopListening();
      setIsRecording(false);
    } else {
      const permitted = await requestPermission();
      if (permitted) {
        startListening();
        setIsRecording(true);
        setFeedback(null);
        setLastScore(null);
        setShowConfetti(false);
        setWordStatuses([]);
      }
    }
  };

  const playAudio = () => {
    if (audioRef.current && currentVerse?.ayah.audio) {
      audioRef.current.src = currentVerse.ayah.audio;
      audioRef.current.play();
    }
  };
  
  const playMeaning = () => {
    const meaning = currentVerse?.englishTranslation?.text;
    if (meaning) {
      const utterance = new SpeechSynthesisUtterance(meaning);
      utterance.lang = 'en-US';
      window.speechSynthesis.speak(utterance);
    }
  };

  const nextAyah = () => {
    if (verses && currentAyahIndex < verses.length - 1) {
      setCurrentAyahIndex(prev => prev + 1);
      setFeedback(null);
      setLastScore(null);
      setWordStatuses([]);
    }
  };

  const prevAyah = () => {
    if (currentAyahIndex > 0) {
      setCurrentAyahIndex(prev => prev - 1);
      setFeedback(null);
      setLastScore(null);
      setWordStatuses([]);
    }
  };

  // Helper to get word color based on analysis and Tajweed
  const getWordColor = (index: number) => {
    const status = wordStatuses.find(s => s.index === index)?.status;
    if (status === 'ok') return 'text-green-600';
    if (status === 'omission') return 'text-red-500 opacity-50'; // Missed words
    if (status === 'pronunciation') return 'text-orange-500'; // Bad pronunciation
    if (status === 'sequence') return 'text-yellow-600'; // Wrong order
    
    // Tajweed coloring (if no error)
    const rule = tajweedRules[index];
    if (rule) {
      if (rule === 'qalqalah') return 'text-blue-600';
      if (rule === 'madd') return 'text-purple-600';
      if (rule.includes('ghunnah')) return 'text-pink-600';
    }
    
    return 'text-foreground';
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <audio ref={audioRef} />
      
      {/* Surah Selection */}
      <div className="flex justify-between items-center bg-muted/30 p-4 rounded-xl">
        <div>
          <h2 className="text-xl font-bold">Recitation Practice</h2>
          <p className="text-sm text-muted-foreground">Read loud and clear!</p>
        </div>
        <Select 
          value={selectedSurah.toString()} 
          onValueChange={(v) => {
            setSelectedSurah(parseInt(v));
            setCurrentAyahIndex(0);
            setFeedback(null);
            setLastScore(null);
            setWordStatuses([]);
          }}
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Select Surah" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Al-Fatiha</SelectItem>
            <SelectItem value="112">Al-Ikhlas</SelectItem>
            <SelectItem value="113">Al-Falaq</SelectItem>
            <SelectItem value="114">An-Nas</SelectItem>
            <SelectItem value="108">Al-Kawthar</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Main Recitation Card */}
      <Card className="border-2 border-primary/10 overflow-hidden">
        <CardHeader className="bg-primary/5 pb-6">
          <div className="flex justify-between items-center">
            <span className="text-sm font-medium px-3 py-1 bg-background rounded-full border">
              Ayah {currentVerse?.ayah.numberInSurah}
            </span>
            <div className="flex gap-2">
              <Button variant="ghost" size="icon" onClick={prevAyah} disabled={currentAyahIndex === 0}>
                <RotateCcw className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        
        <CardContent className="p-6 sm:p-8 space-y-8 text-center">
          {/* Arabic Text with Word Coloring */}
          <div 
            className="text-3xl sm:text-4xl md:text-5xl font-arabic leading-loose flex flex-wrap justify-center gap-2" 
            dir="rtl"
          >
            {currentVerse && tokenize(currentVerse.ayah.text).map((word, idx) => (
              <span key={idx} className={`transition-colors duration-300 ${getWordColor(idx)}`}>
                {word}
              </span>
            ))}
          </div>

          {/* Translation & Lesson */}
          <div className="space-y-4">
            <div className="bg-orange-100 p-4 rounded-xl border-2 border-orange-200">
              <div className="flex justify-between items-start gap-2">
                <p className="text-lg font-medium text-orange-900 font-comic">
                  {currentVerse?.englishTranslation?.text}
                </p>
                <Button variant="ghost" size="icon" onClick={playMeaning} className="text-orange-600 hover:text-orange-700 hover:bg-orange-200">
                  <Volume2 className="w-5 h-5" />
                </Button>
              </div>
            </div>
            
            {SURAH_LESSONS[selectedSurah] && (
              <div className="bg-blue-100 p-3 rounded-lg border-2 border-blue-200 text-sm text-blue-800 flex gap-2 items-center">
                <span className="font-bold bg-blue-200 px-2 py-0.5 rounded text-blue-700">Lesson:</span>
                <BookOpen className="w-4 h-4" />
                {SURAH_LESSONS[selectedSurah]}
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex flex-col items-center gap-6">
            <div className="flex gap-4">
              <Button 
                size="lg" 
                variant="outline" 
                className="h-16 w-16 rounded-full border-2"
                onClick={playAudio}
              >
                <Play className="w-8 h-8 ml-1" />
              </Button>

              <Button 
                size="lg" 
                variant={isRecording ? "destructive" : "default"}
                className={`h-16 w-16 rounded-full border-4 shadow-lg transition-all ${
                  isRecording ? "animate-pulse scale-110" : "hover:scale-105"
                }`}
                onClick={toggleRecording}
              >
                {isRecording ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
              </Button>
            </div>

            <p className="text-sm text-muted-foreground">
              {isRecording ? "Listening... Recite now!" : "Tap microphone to start"}
            </p>

            {/* Live Transcript */}
            {isRecording && transcript && (
              <div className="text-xs text-muted-foreground animate-pulse">
                Hearing: {transcript}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Feedback Section */}
      {(feedback || lastScore !== null) && (
        <Card className={`border-l-4 ${lastScore && lastScore >= 70 ? 'border-l-green-500' : 'border-l-orange-500'}`}>
          <CardContent className="p-6 flex items-center gap-4">
            <div className={`p-3 rounded-full ${lastScore && lastScore >= 70 ? 'bg-green-100 text-green-600' : 'bg-orange-100 text-orange-600'}`}>
              {lastScore && lastScore >= 90 ? <Award className="w-8 h-8" /> : 
               lastScore && lastScore >= 70 ? <CheckCircle2 className="w-8 h-8" /> : 
               <AlertTriangle className="w-8 h-8" />}
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-bold">{feedback}</h3>
              <div className="flex items-center gap-4 mt-1">
                <Progress value={lastScore || 0} className="h-2 flex-1" />
                <span className="font-bold">{lastScore}%</span>
              </div>
            </div>
            {lastScore && lastScore >= 70 && (
              <Button onClick={nextAyah}>Next Ayah</Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
