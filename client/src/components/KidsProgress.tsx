import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Trophy, Star, Target, Calendar } from "lucide-react";

interface KidsProgressProps {
  userId?: number;
}

const DEMO_USER_ID = 1;

export function KidsProgress({ userId = DEMO_USER_ID }: KidsProgressProps) {
  const { data: progress } = useQuery({
    queryKey: ['/api/kids/progress', userId],
    queryFn: async () => {
      const res = await fetch(`/api/kids/progress/${userId}`);
      if (!res.ok) throw new Error('Failed to fetch progress');
      return res.json();
    }
  });

  const { data: dailyChallenge } = useQuery({
    queryKey: ['/api/kids/daily-challenge', userId],
    queryFn: async () => {
      const res = await fetch(`/api/kids/daily-challenge/${userId}`);
      if (!res.ok) throw new Error('Failed to fetch daily challenge');
      return res.json();
    }
  });

  const totalPoints = progress?.totalPoints || 0;
  const streak = progress?.streakDays || 0;
  const stars = Math.floor(totalPoints / 100); // 1 star per 100 points

  // Parse tasks safely
  const tasks = dailyChallenge?.tasks ? JSON.parse(dailyChallenge.tasks) : { learnDua: false, readAyah: false, answerQuestion: false };

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-8">
      {/* Points Card */}
      <Card className="bg-gradient-to-br from-yellow-100 to-orange-100 border-none shadow-sm">
        <CardContent className="p-6 flex items-center gap-4">
          <div className="p-3 bg-white/50 rounded-full">
            <Trophy className="w-8 h-8 text-yellow-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-yellow-800">Total Points</p>
            <h3 className="text-2xl font-bold text-yellow-900">{totalPoints}</h3>
          </div>
        </CardContent>
      </Card>

      {/* Streak Card */}
      <Card className="bg-gradient-to-br from-blue-100 to-cyan-100 border-none shadow-sm">
        <CardContent className="p-6 flex items-center gap-4">
          <div className="p-3 bg-white/50 rounded-full">
            <Calendar className="w-8 h-8 text-blue-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-blue-800">Day Streak</p>
            <h3 className="text-2xl font-bold text-blue-900">{streak} Days</h3>
          </div>
        </CardContent>
      </Card>

      {/* Stars Card */}
      <Card className="bg-gradient-to-br from-purple-100 to-pink-100 border-none shadow-sm">
        <CardContent className="p-6 flex items-center gap-4">
          <div className="p-3 bg-white/50 rounded-full">
            <Star className="w-8 h-8 text-purple-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-purple-800">Stars Earned</p>
            <h3 className="text-2xl font-bold text-purple-900">{stars}</h3>
          </div>
        </CardContent>
      </Card>

      {/* Daily Challenge Summary */}
      <Card className="bg-gradient-to-br from-green-100 to-emerald-100 border-none shadow-sm">
        <CardContent className="p-6 flex items-center gap-4">
          <div className="p-3 bg-white/50 rounded-full">
            <Target className="w-8 h-8 text-green-600" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-green-800">Daily Goals</p>
            <div className="mt-2 h-2 bg-white/50 rounded-full overflow-hidden">
              <div 
                className="h-full bg-green-500 rounded-full transition-all"
                style={{ 
                  width: `${((Object.values(tasks).filter(Boolean).length) / 3) * 100}%` 
                }}
              />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
