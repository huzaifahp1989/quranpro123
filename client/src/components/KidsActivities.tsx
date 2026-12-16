import { useState, useEffect } from "react";
import { CheckCircle2, XCircle, RotateCcw, Star, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProgress } from "@/hooks/use-progress";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

interface MatchingPair {
  id: string;
  arabic: string;
  english: string;
}

interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correct: number;
  ageGroup: '5-8' | '9-12' | 'Teens';
  category: 'Seerah' | 'Pillars' | 'Manners' | 'Dua';
}

const quizQuestions: QuizQuestion[] = [
  // Age 5-8
  {
    id: "q1_5-8",
    question: "Who is our Creator?",
    options: ["Allah", "Angels", "Prophets", "People"],
    correct: 0,
    ageGroup: '5-8',
    category: 'Pillars'
  },
  {
    id: "q2_5-8",
    question: "What do we say before eating?",
    options: ["Alhamdulillah", "Bismillah", "SubhanAllah", "Allahu Akbar"],
    correct: 1,
    ageGroup: '5-8',
    category: 'Manners'
  },
  {
    id: "q3_5-8",
    question: "How many prayers do we pray daily?",
    options: ["3", "4", "5", "6"],
    correct: 2,
    ageGroup: '5-8',
    category: 'Pillars'
  },
  {
    id: "q4_5-8",
    question: "Who was the last Prophet?",
    options: ["Prophet Musa", "Prophet Isa", "Prophet Muhammad (SAW)", "Prophet Ibrahim"],
    correct: 2,
    ageGroup: '5-8',
    category: 'Seerah'
  },
  
  // Age 9-12
  {
    id: "q1_9-12",
    question: "Which pillar of Islam is Fasting?",
    options: ["First", "Second", "Third", "Fourth"],
    correct: 3,
    ageGroup: '9-12',
    category: 'Pillars'
  },
  {
    id: "q2_9-12",
    question: "What is the name of the Prophet's mother?",
    options: ["Khadijah", "Aisha", "Aminah", "Fatimah"],
    correct: 2,
    ageGroup: '9-12',
    category: 'Seerah'
  },
  {
    id: "q3_9-12",
    question: "Which Surah is the Heart of the Quran?",
    options: ["Surah Yaseen", "Surah Rahman", "Surah Mulk", "Surah Fatiha"],
    correct: 0,
    ageGroup: '9-12',
    category: 'Dua'
  },
  
  // Teens
  {
    id: "q1_teens",
    question: "In which year did the Hijrah take place?",
    options: ["610 CE", "622 CE", "632 CE", "615 CE"],
    correct: 1,
    ageGroup: 'Teens',
    category: 'Seerah'
  },
  {
    id: "q2_teens",
    question: "What is the term for the sayings of the Prophet (SAW)?",
    options: ["Quran", "Hadith", "Fiqh", "Tafseer"],
    correct: 1,
    ageGroup: 'Teens',
    category: 'Seerah'
  },
  {
    id: "q3_teens",
    question: "Which battle was the first major battle in Islam?",
    options: ["Uhud", "Khandaq", "Badr", "Tabuk"],
    correct: 2,
    ageGroup: 'Teens',
    category: 'Seerah'
  }
];

const matchingPairs: MatchingPair[] = [
  { id: "1", arabic: "السلام عليكم", english: "Peace be upon you" },
  { id: "2", arabic: "بسم الله", english: "In the name of Allah" },
  { id: "3", arabic: "الحمد لله", english: "Praise be to Allah" },
  { id: "4", arabic: "ما شاء الله", english: "What Allah has willed" },
  { id: "5", arabic: "إن شاء الله", english: "If Allah wills" }
];

interface KidsActivitiesProps {
  userId?: number;
  onTabChange?: (tab: string) => void;
}

export function KidsActivities({ userId = 1, onTabChange }: KidsActivitiesProps) {
  const [activeActivity, setActiveActivity] = useState<string>("matching");
  const [activeAgeGroup, setActiveAgeGroup] = useState<'5-8' | '9-12' | 'Teens'>('5-8');
  const [matchingAnswers, setMatchingAnswers] = useState<Record<string, string>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [showResults, setShowResults] = useState(false);
  const { addQuizScore } = useProgress();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: dailyChallenge } = useQuery({
    queryKey: ['/api/kids/daily-challenge', userId],
    queryFn: async () => {
      const res = await fetch(`/api/kids/daily-challenge/${userId}`);
      if (!res.ok) throw new Error('Failed to fetch daily challenge');
      return res.json();
    }
  });

  const challengeTasks = dailyChallenge ? JSON.parse(dailyChallenge.tasks) : { learnDua: false, readAyah: false, answerQuestion: false };

  // Save Quiz Result Mutation
  const saveQuizResult = useMutation({
    mutationFn: async (data: any) => {
      await fetch('/api/kids/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/kids/progress'] });
      toast({ title: "Quiz Completed!", description: "Points added to your profile." });
    }
  });

  // Update Daily Challenge Mutation
  const updateDailyChallenge = useMutation({
    mutationFn: async (task: string) => {
      // First get current challenge to update it
      const res = await fetch(`/api/kids/daily-challenge/${userId}`);
      const current = await res.json();
      const tasks = JSON.parse(current.tasks);
      tasks[task] = true;
      
      await fetch('/api/kids/daily-challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          date: new Date().toISOString(),
          tasks: JSON.stringify(tasks),
          completed: Object.values(tasks).every(Boolean)
        })
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/kids/daily-challenge'] });
      queryClient.invalidateQueries({ queryKey: ['/api/kids/progress'] });
    }
  });

  const handleMatching = (pairId: string, englishId: string) => {
    setMatchingAnswers(prev => ({
      ...prev,
      [pairId]: englishId
    }));
  };

  const toggleTask = (taskKey: string) => {
    if (!challengeTasks[taskKey]) {
      updateDailyChallenge.mutate(taskKey);
    }
  };

  const handleQuizAnswer = (questionId: string, answerIndex: number) => {
    setQuizAnswers(prev => ({
      ...prev,
      [questionId]: answerIndex
    }));
  };

  const filteredQuestions = quizQuestions.filter(q => q.ageGroup === activeAgeGroup);

  const checkMatchingAnswers = () => {
    let correct = 0;
    matchingPairs.forEach((pair, idx) => {
      const selectedId = matchingAnswers[pair.id];
      if (selectedId === pair.id) {
        correct++;
      }
    });
    return { correct, total: matchingPairs.length };
  };

  const checkQuizAnswers = () => {
    let correct = 0;
    filteredQuestions.forEach((q) => {
      if (quizAnswers[q.id] === q.correct) {
        correct++;
      }
    });
    return { correct, total: filteredQuestions.length };
  };

  const resetMatching = () => {
    setMatchingAnswers({});
    setShowResults(false);
  };

  const resetQuiz = () => {
    setQuizAnswers({});
    setShowResults(false);
  };

  const matchingResults = checkMatchingAnswers();
  const quizResults = checkQuizAnswers();

  const handleSubmitQuiz = () => {
    const next = !showResults;
    setShowResults(next);
    if (next) {
      const scorePct = Math.round((quizResults.correct / quizResults.total) * 100);
      addQuizScore(scorePct); // Legacy hook
      
      // New Backend Integration
      saveQuizResult.mutate({
        userId,
        quizType: 'general',
        score: scorePct,
        totalQuestions: filteredQuestions.length
      });

      // Update Daily Challenge if passed
      if (scorePct >= 50) {
        updateDailyChallenge.mutate('answerQuestion');
      }
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold mb-2">Interactive Activities</h2>
        <p className="text-sm sm:text-base text-muted-foreground">
          Fun and engaging activities to test your knowledge
        </p>
      </div>

      {/* Daily Challenges Card */}
      <Card className="bg-gradient-to-r from-violet-100 to-purple-100 border-violet-200 dark:from-violet-900/20 dark:to-purple-900/20 dark:border-violet-800">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-violet-800 dark:text-violet-300">
              <Star className="w-5 h-5 fill-yellow-400 text-yellow-400" />
              Daily Challenges
            </CardTitle>
            <div className="bg-white/50 dark:bg-black/20 px-3 py-1 rounded-full text-xs font-bold text-violet-700 dark:text-violet-300">
              {Object.values(challengeTasks).filter(Boolean).length}/3 Completed
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div 
              onClick={() => toggleTask('learnDua')}
              className={`p-3 rounded-lg border flex items-center gap-3 cursor-pointer transition-colors ${challengeTasks.learnDua ? "bg-green-100 border-green-200 text-green-800" : "bg-white border-violet-200 text-muted-foreground hover:bg-violet-50"}`}
            >
              {challengeTasks.learnDua ? <CheckCircle2 className="w-5 h-5 text-green-600" /> : <Circle className="w-5 h-5 text-violet-300" />}
              <span className="font-semibold text-sm">Learn a Dua</span>
            </div>
            <div 
              onClick={() => {
                toggleTask('readAyah');
                onTabChange?.('quran');
              }}
              className={`p-3 rounded-lg border flex items-center gap-3 cursor-pointer transition-colors ${challengeTasks.readAyah ? "bg-green-100 border-green-200 text-green-800" : "bg-white border-violet-200 text-muted-foreground hover:bg-violet-50"}`}
            >
              {challengeTasks.readAyah ? <CheckCircle2 className="w-5 h-5 text-green-600" /> : <Circle className="w-5 h-5 text-violet-300" />}
              <span className="font-semibold text-sm">Read an Ayah</span>
            </div>
            <div 
              onClick={() => setActiveActivity("quiz")}
              className={`p-3 rounded-lg border flex items-center gap-3 cursor-pointer transition-colors ${challengeTasks.answerQuestion ? "bg-green-100 border-green-200 text-green-800" : "bg-white border-violet-200 text-muted-foreground hover:bg-violet-50"}`}
            >
              {challengeTasks.answerQuestion ? <CheckCircle2 className="w-5 h-5 text-green-600" /> : <Circle className="w-5 h-5 text-violet-300" />}
              <span className="font-semibold text-sm">Answer Quiz</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs value={activeActivity} onValueChange={setActiveActivity}>
        <TabsList className="grid w-full grid-cols-2 mb-6">
          <TabsTrigger value="matching" data-testid="tab-matching">
            Matching Game
          </TabsTrigger>
          <TabsTrigger value="quiz" data-testid="tab-quiz">
            Quiz Challenge
          </TabsTrigger>
        </TabsList>

        <TabsContent value="matching">
          <Card>
            <CardHeader className="pb-3 sm:pb-6">
              <CardTitle className="text-base sm:text-lg">Match Arabic to English</CardTitle>
              <CardDescription className="text-xs sm:text-sm">
                Connect the Arabic phrases with their English meanings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-3 sm:p-6">
              <div className="space-y-3">
                {matchingPairs.map((pair) => (
                  <div key={pair.id} className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 bg-muted/30 rounded-lg">
                    <div className="flex-1 min-w-0">
                      <p className="text-base sm:text-lg font-arabic text-center" dir="rtl">{pair.arabic}</p>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto justify-center sm:justify-end">
                      <select
                        value={matchingAnswers[pair.id] || ""}
                        onChange={(e) => handleMatching(pair.id, e.target.value)}
                        disabled={showResults}
                        className="px-2 py-1 text-xs sm:text-sm border rounded"
                        data-testid={`matching-select-${pair.id}`}
                      >
                        <option value="">Select...</option>
                        {matchingPairs.map(p => (
                          <option key={p.id} value={p.id}>{p.english}</option>
                        ))}
                      </select>
                      {showResults && (
                        matchingAnswers[pair.id] === pair.id ? (
                          <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />
                        ) : (
                          <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                        )
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {showResults && (
                <div className="p-4 bg-primary/10 rounded-lg text-center">
                  <p className="text-sm sm:text-base font-semibold mb-2">
                    You got {matchingResults.correct} out of {matchingResults.total}!
                  </p>
                  <Button size="sm" variant="outline" onClick={resetMatching} className="gap-2">
                    <RotateCcw className="w-4 h-4" />
                    Try Again
                  </Button>
                </div>
              )}

              <Button
                onClick={() => setShowResults(!showResults)}
                className="w-full"
                data-testid="button-check-matching"
              >
                {showResults ? "Edit Answers" : "Check Answers"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="quiz">
          <Card>
            <CardHeader className="pb-3 sm:pb-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <CardTitle className="text-base sm:text-lg">Islamic Knowledge Quiz</CardTitle>
                  <CardDescription className="text-xs sm:text-sm">
                    Test your knowledge of Islam and the Quran
                  </CardDescription>
                </div>
                <Select
                  value={activeAgeGroup}
                  onValueChange={(v: any) => {
                    setActiveAgeGroup(v);
                    resetQuiz();
                  }}
                >
                  <SelectTrigger className="w-[140px]">
                    <SelectValue placeholder="Age Group" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="5-8">Ages 5-8</SelectItem>
                    <SelectItem value="9-12">Ages 9-12</SelectItem>
                    <SelectItem value="Teens">Teens</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-3 sm:p-6">
              <div className="space-y-4">
                {filteredQuestions.map((q) => (
                  <div key={q.id} className="p-3 sm:p-4 border rounded-lg space-y-3">
                    <p className="text-sm sm:text-base font-semibold">{q.question}</p>
                    <div className="space-y-2">
                      {q.options.map((option, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleQuizAnswer(q.id, idx)}
                          disabled={showResults}
                          className={`w-full text-left p-2 sm:p-3 rounded-lg border transition-all text-xs sm:text-sm
                            ${quizAnswers[q.id] === idx
                              ? 'bg-primary/20 border-primary'
                              : 'hover:bg-muted/50'
                            }
                            ${showResults && idx === q.correct ? 'bg-green-500/20 border-green-500' : ''}
                            ${showResults && quizAnswers[q.id] === idx && idx !== q.correct ? 'bg-red-500/20 border-red-500' : ''}
                          `}
                          data-testid={`quiz-option-${q.id}-${idx}`}
                        >
                          <span className="flex items-center gap-2">
                            <span className="inline-flex items-center justify-center w-5 h-5 border rounded-full text-xs">
                              {String.fromCharCode(65 + idx)}
                            </span>
                            {option}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {showResults && (
                <div className="p-4 bg-primary/10 rounded-lg text-center">
                  <p className="text-sm sm:text-base font-semibold mb-2">
                    Score: {quizResults.correct} out of {quizResults.total}
                  </p>
                  <Button size="sm" variant="outline" onClick={resetQuiz} className="gap-2">
                    <RotateCcw className="w-4 h-4" />
                    Retake Quiz
                  </Button>
                </div>
              )}

              <Button
                onClick={handleSubmitQuiz}
                className="w-full"
                data-testid="button-submit-quiz"
              >
                {showResults ? "Edit Answers" : "Submit Quiz"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
