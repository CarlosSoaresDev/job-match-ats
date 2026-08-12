import {
  FileText,
  Info,
  Target,
  Wand2,
  Loader2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { ResumeDocument } from "@/components/ResumeDocument";
import type { Profile, OptimizedResume } from "@/lib/resume-types";

export function PreviewColumn({
  profile,
  result,
  analysisResult,
  previewRef,
  correctionPrompt,
  setCorrectionPrompt,
  correcting,
  showCorrectionBox,
  setShowCorrectionBox,
  onApplyCorrection,
}: {
  profile: Profile;
  result: OptimizedResume | null;
  analysisResult: OptimizedResume | null;
  previewRef: React.RefObject<HTMLDivElement | null>;
  correctionPrompt: string;
  setCorrectionPrompt: (val: string) => void;
  correcting: boolean;
  showCorrectionBox: boolean;
  setShowCorrectionBox: (val: boolean) => void;
  onApplyCorrection: () => void;
}) {
  return (
    <div className="min-w-0">
      <div className="sticky top-6">
        <div className="mb-3 flex items-center justify-between no-print">
          <div className="flex items-center gap-1.5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Preview do currículo
            </h2>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center justify-center text-muted-foreground hover:text-primary transition-colors p-0.5 rounded-full hover:bg-muted/80 cursor-pointer"
                  title="Informações importantes sobre o preview"
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-3.5 text-xs space-y-2" side="bottom">
                <p className="font-semibold text-foreground flex items-center gap-1.5">
                  ⚠️ <span>Aviso Importante e Revisão de Dados</span>
                </p>
                <p className="text-muted-foreground leading-normal">
                  <strong>Sempre revise atentamente todos os dados</strong> do seu currículo antes de enviá-lo a uma vaga. A Inteligência Artificial pode cometer equívocos, omitir detalhes ou interpretar termos de maneira diferente.
                </p>
                <p className="text-muted-foreground leading-normal border-t border-border/60 pt-2">
                  Esta otimização <strong>aumenta consideravelmente as suas chances de passar pelos filtros de IA e alcançar uma alta pontuação de match</strong>. No entanto, ela <strong>não garante aprovação nem avanço automático</strong> nos processos seletivos, visto que diferentes empresas e plataformas (Gupy, Workday, LinkedIn, etc.) utilizam critérios, filtros e regras próprias de seleção.
                </p>
              </PopoverContent>
            </Popover>
          </div>
          {result && (
            <Badge
              variant="secondary"
              className="bg-primary/15 text-primary ring-1 ring-primary/30"
            >
              <Target className="mr-1 h-3 w-3" /> Match {result.matchScore}%
            </Badge>
          )}
        </div>

        <div className="print-container max-h-[calc(100vh-10rem)] overflow-auto rounded-lg border border-border/60 bg-muted/40 p-4 shadow-inner">
          {result || analysisResult ? (
            <ResumeDocument
              ref={previewRef}
              profile={profile}
              result={
                result ||
                analysisResult || {
                  matchScore: 0,
                  matchedKeywords: [],
                  missingKeywords: [],
                  optimizedSummary: profile.summary || "",
                  optimizedExperiences: Array.isArray(profile.experiences)
                    ? profile.experiences.map((exp) => ({
                        company: exp.company || "",
                        role: exp.role || "",
                        period: exp.period || "",
                        bullets: (exp.description || "")
                          .split(/\r?\n/)
                          .map((b) => b.replace(/^[\s•*-]+/, "").replace(/^[.\s]+/, "").trim())
                          .filter(Boolean),
                      }))
                    : [],
                  prioritizedSkills: (profile.skills || "").split(",").filter(Boolean),
                  recommendations: [],
                }
              }
            />
          ) : (
            <EmptyPreview />
          )}
        </div>

        {result && (
          <div className="mt-3 no-print rounded-xl border border-primary/25 bg-card/70 p-3 shadow-sm">
            <div className="flex items-center justify-between font-semibold text-xs text-primary">
              <span className="flex items-center gap-1.5">
                <Wand2 className="h-4 w-4 shrink-0" />
                <span>Correções e Reanálise com IA</span>
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex items-center justify-center text-muted-foreground hover:text-primary transition-colors p-0.5 rounded-full hover:bg-muted/80 cursor-pointer"
                      title="Informações sobre correções"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 p-3 text-xs space-y-2" side="top">
                    <p className="text-muted-foreground leading-normal">
                      A Inteligência Artificial pode cometer equívocos ou omitir detalhes no conteúdo do currículo. Use este campo para digitar o que precisa ser ajustado no texto (ex: <em>"Remova a menção a Docker, enfatize liderança técnica..."</em>) para gerar uma nova versão corrigida.
                    </p>
                    <p className="text-[11px] text-muted-foreground/90 border-t border-border pt-2 leading-normal">
                      📌 <em>Nota: Dados pessoais e de contato (nome, e-mail, telefone, links e localização) são mantidos exatamente como você inseriu e devem ser editados diretamente na aba <strong>Perfil</strong>.</em>
                    </p>
                  </PopoverContent>
                </Popover>
              </span>
              <button
                type="button"
                onClick={() => setShowCorrectionBox(!showCorrectionBox)}
                className="flex items-center gap-1 text-[10.5px] font-normal text-muted-foreground cursor-pointer hover:opacity-80 transition-opacity"
              >
                {showCorrectionBox ? "Recolher" : "Mostrar"}
                {showCorrectionBox ? (
                  <ChevronUp className="h-3.5 w-3.5 text-primary shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-primary shrink-0" />
                )}
              </button>
            </div>

            {showCorrectionBox && (
              <div className="mt-2.5 pt-2.5 border-t border-primary/15 space-y-2.5 animate-in fade-in-0 duration-200">
                {result?.correctionResponse && (
                  <div className="p-2.5 rounded-md bg-muted/60 border border-border/40 space-y-1">
                    <p className="text-[11px] font-semibold text-foreground flex items-center gap-1.5">
                      💬 <span>Resposta da IA:</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground whitespace-pre-line leading-relaxed">
                      {result.correctionResponse}
                    </p>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <Input
                    value={correctionPrompt}
                    onChange={(e) => setCorrectionPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        onApplyCorrection();
                      }
                    }}
                    placeholder="Instrução de correção para a IA..."
                    maxLength={300}
                    className="text-xs h-9 bg-background/60 border-border/60"
                    disabled={correcting}
                  />
                  <Button
                    type="button"
                    onClick={onApplyCorrection}
                    disabled={correcting || !correctionPrompt.trim()}
                    size="sm"
                    className="h-9 px-3 shrink-0 text-xs font-medium gap-1.5"
                  >
                    {correcting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    <span>{correcting ? "Corrigindo..." : "Corrigir"}</span>
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyPreview() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/25">
        <FileText className="h-6 w-6" />
      </div>
      <p className="mt-4 text-sm font-medium text-foreground">Nada por aqui ainda</p>
      <p className="mt-1 max-w-xs text-xs text-muted-foreground">
        Preencha seu perfil, cole a descrição da vaga e clique em{" "}
        <span className="text-primary">Analisar e Otimizar</span>.
      </p>
    </div>
  );
}
