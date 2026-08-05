import { Download, FileEdit, ChevronUp, ChevronDown, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { MatchPanel } from "@/components/ats/MatchPanel";
import { ProgressCard } from "@/components/ats/ProgressCard";
import type { OptimizedResume } from "@/lib/resume-types";

export function OptimizationTab({
  loading,
  progressTitle,
  progressPhaseText,
  progressPercent,
  result,
  onRemoveKeyword,
  onExportPdf,
  onExportDocx,
  showReoptimizeOption,
  setShowReoptimizeOption,
  allowCreativeAdaptation,
  setAllowCreativeAdaptation,
  onOptimize,
  isFormValid,
}: {
  loading: boolean;
  progressTitle: string;
  progressPhaseText: string;
  progressPercent: number;
  result: OptimizedResume | null;
  onRemoveKeyword: (kw: string) => void;
  onExportPdf: () => void;
  onExportDocx: () => void;
  showReoptimizeOption: boolean;
  setShowReoptimizeOption: (val: boolean) => void;
  allowCreativeAdaptation: boolean;
  setAllowCreativeAdaptation: (val: boolean) => void;
  onOptimize: () => void;
  isFormValid: boolean;
}) {
  if (loading) {
    return (
      <ProgressCard
        title={progressTitle}
        phaseText={progressPhaseText}
        percent={progressPercent}
        isOptimization={true}
      />
    );
  }

  if (result) {
    return (
      <div className="space-y-4">
        <MatchPanel result={result} onRemoveKeyword={onRemoveKeyword} />

        <Card className="border-border/60 bg-card/60 p-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Opções de Exportação
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={onExportPdf}
              variant="secondary"
              className="text-xs sm:text-sm h-10 font-medium shrink min-w-0"
              size="default"
              title="Abre a janela de exportação/impressão para salvar em PDF"
            >
              <Download className="mr-1.5 h-4 w-4 shrink-0" />
              <span className="truncate">Exportar PDF</span>
            </Button>
            <Button
              onClick={onExportDocx}
              variant="outline"
              className="border-primary/40 text-primary hover:bg-primary/10 hover:text-primary text-xs sm:text-sm h-10 font-medium shrink min-w-0"
              size="default"
              title="Baixa um arquivo editável no Word (.doc/.docx) com todas as seções"
            >
              <FileEdit className="mr-1.5 h-4 w-4 shrink-0" />
              <span className="truncate">Baixar editável (.docx)</span>
            </Button>
          </div>

          {/* Re-otimização Retrátil (Adaptação Criativa / Avançada) */}
          <div className="pt-2 border-t border-border/60">
            <button
              type="button"
              onClick={() => setShowReoptimizeOption(!showReoptimizeOption)}
              className="flex w-full items-center justify-between font-semibold text-xs text-muted-foreground hover:text-primary cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-1.5">
                ✨ Modo Avançado / Re-otimizar com Expansão Criativa
              </span>
              <span className="flex items-center gap-1 text-[11px] font-normal">
                {showReoptimizeOption ? "Recolher" : "Mostrar opção"}
                {showReoptimizeOption ? (
                  <ChevronUp className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-primary" />
                )}
              </span>
            </button>

            {showReoptimizeOption && (
              <div className="mt-3 p-3.5 rounded-lg border border-primary/25 bg-background/50 space-y-3 animate-in fade-in-0 duration-200">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <label htmlFor="creative-mode-reoptimize" className="text-xs font-bold text-foreground cursor-pointer flex items-center gap-1">
                      Permitir Adaptação Criativa e Expansão de Responsabilidades ✨
                    </label>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      💡 <strong>Como funciona:</strong> A IA expande escopos, adapta conquistas e adiciona tarefas plausíveis para alinhar perfeitamente com a vaga. <em>(Seus cargos e períodos originais nunca são alterados).</em>
                    </p>
                  </div>
                  <Switch
                    id="creative-mode-reoptimize"
                    checked={allowCreativeAdaptation}
                    onCheckedChange={setAllowCreativeAdaptation}
                  />
                </div>

                <Button
                  onClick={onOptimize}
                  disabled={loading || !isFormValid}
                  className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-xs sm:text-sm h-10 gap-1.5 shadow-md shadow-primary/20 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Re-otimizando...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Re-otimizar Currículo com IA</span>
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <Card className="border-border/60 bg-card/60 p-8 text-center text-sm text-muted-foreground">
      Clique em <strong>Otimizar Currículo com IA</strong> na aba Análise para gerar a versão final.
    </Card>
  );
}
