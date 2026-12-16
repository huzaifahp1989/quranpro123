import { Link, useLocation } from "wouter";
import { BookOpen, Layers, Book, GraduationCap, Menu as MenuIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const [location] = useLocation();

  const navItems = [
    { name: "Home", href: "/", icon: BookOpen },
    { name: "Surahs", href: "/surahs", icon: Layers },
    { name: "Memorize", href: "/memorize", icon: Book },
    { name: "Kids", href: "/kids", icon: GraduationCap },
    { name: "Menu", href: "/menu", icon: MenuIcon },
  ];

  const isActive = (href: string) => (href === "/" ? location === "/" : location.startsWith(href));

  return (
    <div className="fixed bottom-0 left-1/2 z-50 w-full max-w-[480px] -translate-x-1/2 border-t border-border bg-background/90 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70 pb-safe">
      <div className="flex h-16 items-stretch justify-around px-1">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link key={item.href} href={item.href}>
              <div
                className={cn(
                  "relative flex h-full min-w-[56px] flex-1 cursor-pointer flex-col items-center justify-center gap-1 px-1 transition-colors",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {active && <span className="absolute top-0 h-1 w-8 rounded-full bg-gold" />}
                <item.icon className={cn("h-5 w-5", active && "stroke-[2.4]")} />
                <span className={cn("text-[10px] leading-none", active ? "font-semibold" : "font-medium")}>
                  {item.name}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
