import { Sparkles, Loader2, ChevronUp, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { MatchPanel } from "@/components/ats/MatchPanel";
import { ProgressCard } from "@/components/ats/ProgressCard";
import type { OptimizedResume } from "@/lib/resume-types";

export function AnalysisTab({
  analyzing,
  progressTitle,
  progressPhaseText,
  progressPercent,
  analysisResult,
  result,
  tab,
  onRemoveKeyword,
  onOptimize,
  loading,
  isFormValid,
  showCreativeOption,
  setShowCreativeOption,
  allowCreativeAdaptation,
  setAllowCreativeAdaptation,
}: {
  analyzing: boolean;
  progressTitle: string;
  progressPhaseText: string;
  progressPercent: number;
  analysisResult: OptimizedResume | null;
  result: OptimizedResume | null;
  tab: string;
  onRemoveKeyword: (kw: string) => void;
  onOptimize: () => void;
  loading: boolean;
  isFormValid: boolean;
  showCreativeOption: boolean;
  setShowCreativeOption: (val: boolean) => void;
  allowCreativeAdaptation: boolean;
  setAllowCreativeAdaptation: (val: boolean) => void;
}) {
  if (analyzing) {
    return (
      <ProgressCard
        title={progressTitle}
        phaseText={progressPhaseText}
        percent={progressPercent}
        isOptimization={false}
      />
    );
  }

  if (analysisResult || result) {
    return (
      <div className="space-y-4">
        <MatchPanel
          result={analysisResult || result!}
          onRemoveKeyword={onRemoveKeyword}
          isAnalysisOnly={true}
        />

        {/* Bloco de Otimização com IA */}
        <Card className="border-primary/30 bg-primary/5 p-5 space-y-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-primary flex items-center gap-1.5">
              <Sparkles className="h-4.5 w-4.5" />
              <span>Otimizar Currículo com Inteligência Artificial</span>
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              A IA reescreverá o resumo e as experiências usando linguagem impessoal, destacando conquistas de impacto e otimizando a pontuação de palavras-chave para passar nos filtros ATS.
            </p>
          </div>

          {/* Botão Principal de Otimização */}
          <Button
            onClick={onOptimize}
            disabled={loading || !isFormValid}
            className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-sm h-11 gap-2 shadow-md shadow-primary/20 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Otimizando Currículo com IA...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Otimizar Currículo com IA</span>
              </>
            )}
          </Button>

          {/* Opção Avançada Retrátil: Mostrar / Recolher Adaptação Criativa */}
          <div className="pt-2 border-t border-primary/15">
            <button
              type="button"
              onClick={() => setShowCreativeOption(!showCreativeOption)}
              className="flex w-full items-center justify-between font-semibold text-xs text-muted-foreground hover:text-primary cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-1.5">
                ✨ Modo Avançado (Adaptação Criativa & Expansão de Escopo)
              </span>
              <span className="flex items-center gap-1 text-[11px] font-normal">
                {showCreativeOption ? "Recolher" : "Mostrar opção"}
                {showCreativeOption ? (
                  <ChevronUp className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-primary" />
                )}
              </span>
            </button>

            {showCreativeOption && (
              <div className="mt-3 p-3.5 rounded-lg border border-primary/25 bg-background/50 space-y-3 animate-in fade-in-0 duration-200">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="creative-mode-analysis" className="text-xs font-bold text-foreground cursor-pointer flex items-center gap-1">
                      Permitir Adaptação Criativa e Expansão de Responsabilidades ✨
                    </Label>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      💡 <strong>Como funciona:</strong> A IA expande escopos, adapta conquistas e adiciona tarefas plausíveis para alinhar perfeitamente com a vaga. <em>(Seus cargos e períodos originais nunca são alterados).</em>
                    </p>
                  </div>
                  <Switch
                    id="creative-mode-analysis"
                    checked={allowCreativeAdaptation}
                    onCheckedChange={setAllowCreativeAdaptation}
                  />
                </div>
                <div className="text-[10.5px] text-primary/90 font-medium">
                  Status atual: {allowCreativeAdaptation ? "Ativado (Com expansão criativa de tarefas) ✨" : "Desativado (Mantém estritamente o seu texto original)"}
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <Card className="border-border/60 bg-card/60 p-8 text-center text-sm text-muted-foreground">
      Preencha o perfil e a vaga e clique em <strong>Analisar Compatibilidade</strong>.
    </Card>
  );
}
