import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "./i18n";
import { SettingsProvider } from "@/lib/settings";
import QuranReader from "@/pages/QuranReader";
import HadithBrowser from "@/pages/HadithBrowser";
import KidsLearning from "@/pages/KidsLearning";
import QuranicStories from "@/pages/QuranicStories";
import AllSurahs from "@/pages/AllSurahs";
import Fiqh from "@/pages/Fiqh";
import MemoQuran from "@/pages/MemoQuran";
import QuranDictionary from "@/pages/QuranDictionary";
import Books from "@/pages/Books";
import NotFound from "@/pages/not-found";
import LearningPaths from "@/pages/LearningPaths";
import ParentalControls from "@/pages/ParentalControls";
import Lectures from "@/pages/Lectures";
import Menu from "@/pages/Menu";
import Settings from "@/pages/Settings";
import HifzPlanner from "@/pages/HifzPlanner";
import Notes from "@/pages/Notes";
import { BottomNav } from "@/components/BottomNav";

function Router() {
  return (
    <Switch>
      <Route path="/" component={QuranReader} />
      <Route path="/menu" component={Menu} />
      <Route path="/settings" component={Settings} />
      <Route path="/hifz" component={HifzPlanner} />
      <Route path="/notes" component={Notes} />
      <Route path="/hadith" component={HadithBrowser} />
      <Route path="/kids" component={KidsLearning} />
      <Route path="/stories" component={QuranicStories} />
      <Route path="/surahs" component={AllSurahs} />
      <Route path="/fiqh" component={Fiqh} />
      <Route path="/memorize" component={MemoQuran} />
      <Route path="/dictionary" component={QuranDictionary} />
      <Route path="/books" component={Books} />
      <Route path="/paths" component={LearningPaths} />
      <Route path="/parental" component={ParentalControls} />
      <Route path="/lectures" component={Lectures} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <I18nProvider>
          <TooltipProvider>
            <div className="h-[100dvh] w-full overflow-hidden bg-muted/50 font-sans antialiased">
              <div className="relative mx-auto flex h-full w-full max-w-[480px] flex-col bg-background shadow-2xl ring-1 ring-border/60">
                <div className="flex-1 overflow-y-auto overscroll-contain">
                  <Router />
                </div>
                {/* Docked player row — rendered here via portal so it never overlays the content */}
                <div id="player-slot" className="shrink-0" />
                <BottomNav />
              </div>
            </div>
            <Toaster />
          </TooltipProvider>
        </I18nProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}

export default App;
