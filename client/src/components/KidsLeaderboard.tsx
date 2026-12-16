import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Trophy, Medal, Star, Loader2 } from "lucide-react";

export function KidsLeaderboard() {
  const [period, setPeriod] = useState("weekly");

  const { data: leaders, isLoading } = useQuery({
    queryKey: ['/api/kids/leaderboard'],
    queryFn: async () => {
      const res = await fetch('/api/kids/leaderboard?limit=10');
      if (!res.ok) throw new Error('Failed to fetch leaderboard');
      return res.json();
    }
  });

  const displayLeaders = leaders || [];

  if (isLoading) {
    return (
      <Card className="border-2 border-yellow-200 bg-yellow-50/50">
        <CardContent className="pt-6 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-yellow-600" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-2 border-yellow-200 bg-yellow-50/50">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-yellow-800">
            <Trophy className="w-6 h-6 text-yellow-600" />
            Leaderboard
          </CardTitle>
          <Tabs value={period} onValueChange={setPeriod} className="w-[200px]">
            <TabsList className="grid w-full grid-cols-2 bg-yellow-200/50">
              <TabsTrigger value="weekly" className="data-[state=active]:bg-yellow-400 data-[state=active]:text-yellow-900">Weekly</TabsTrigger>
              <TabsTrigger value="monthly" className="data-[state=active]:bg-yellow-400 data-[state=active]:text-yellow-900">Monthly</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {displayLeaders.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No leaders yet. Be the first!
            </div>
          ) : (
            displayLeaders.map((leader: any, index: number) => (
            <div 
              key={leader.id} 
              className={`flex items-center gap-4 p-3 rounded-xl border-2 transition-transform hover:scale-[1.02] ${
                index === 0 ? "bg-yellow-100 border-yellow-300" :
                index === 1 ? "bg-slate-100 border-slate-300" :
                index === 2 ? "bg-orange-100 border-orange-300" :
                "bg-white border-transparent hover:border-gray-200"
              }`}
            >
              <div className="font-bold text-lg w-6 text-center text-muted-foreground">
                {index + 1}
              </div>
              
              <Avatar className="h-10 w-10 border-2 border-white shadow-sm">
                <AvatarFallback className={`font-bold ${
                  index === 0 ? "bg-yellow-400 text-yellow-900" :
                  index === 1 ? "bg-slate-300 text-slate-700" :
                  index === 2 ? "bg-orange-300 text-orange-800" :
                  "bg-primary/10 text-primary"
                }`}>
                  {leader.avatar}
                </AvatarFallback>
              </Avatar>

              <div className="flex-1">
                <div className="font-bold">{leader.name}</div>
                <div className="text-xs text-muted-foreground">Level {Math.floor(leader.points / 500) + 1} Scholar</div>
              </div>

              <div className="flex items-center gap-1 font-mono font-bold text-lg text-primary">
                {leader.points}
                <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
              </div>

              {index === 0 && <Trophy className="w-5 h-5 text-yellow-500" />}
              {index === 1 && <Medal className="w-5 h-5 text-slate-500" />}
              {index === 2 && <Medal className="w-5 h-5 text-orange-500" />}
            </div>
          )))}
        </div>
      </CardContent>
    </Card>
  );
}
