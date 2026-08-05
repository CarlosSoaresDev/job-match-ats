import { Loader2, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

export function ProgressCard({
  title,
  phaseText,
  percent,
  isOptimization = false,
}: {
  title: string;
  phaseText: string;
  percent: number;
  isOptimization?: boolean;
}) {
  return (
    <Card className="border-primary/40 bg-card/90 p-8 space-y-6 text-center shadow-xl shadow-primary/10 animate-in fade-in-0 duration-300">
      <div className="flex flex-col items-center gap-3">
        <div className="relative flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping opacity-75" />
          <div className="relative p-3.5 bg-primary/10 rounded-full border border-primary/30">
            {isOptimization ? (
              <Sparkles className="h-8 w-8 text-primary animate-pulse" />
            ) : (
              <Loader2 className="h-8 w-8 text-primary animate-spin" />
            )}
          </div>
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-foreground">{title}</h3>
          <p className="text-xs text-primary font-medium transition-all duration-300 min-h-[20px]">
            {phaseText}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-muted-foreground">
            {isOptimization ? "Progresso da otimização" : "Progresso da análise"}
          </span>
          <span className="text-primary font-bold text-sm">{percent}%</span>
        </div>
        <Progress value={percent} className="h-3 w-full" />
      </div>
    </Card>
  );
}
