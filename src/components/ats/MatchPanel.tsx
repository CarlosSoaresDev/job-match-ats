import { useState } from "react";
import {
  Sparkles,
  Target,
  CheckCircle2,
  AlertCircle,
  Info,
  ChevronDown,
  ChevronUp,
  Trophy,
  X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import type { OptimizedResume } from "@/lib/resume-types";

export function MatchPanel({
  result,
  onRemoveKeyword,
  isAnalysisOnly = false,
}: {
  result: OptimizedResume;
  onRemoveKeyword: (keyword: string) => void;
  isAnalysisOnly?: boolean;
}) {
  const original = result.originalMatchScore ?? 0;
  const optimized = result.matchScore;
  const gain = Math.max(0, optimized - original);
  const alreadyOptimized = !isAnalysisOnly && original === optimized && original > 0;
  const [showDetails, setShowDetails] = useState(false);
  const [showScoreTip, setShowScoreTip] = useState(false);

  return (
    <Card className="space-y-5 border-border/60 bg-card/60 p-5">
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground text-center">
          {isAnalysisOnly ? "Pontuação de Compatibilidade do Currículo Original" : "Impacto da Otimização IA"}
        </div>

        {isAnalysisOnly ? (
          /* Modo de Análise Inicial (currículo original) */
          <div className="flex flex-col items-center gap-2 py-1">
            <div className="text-4xl font-black text-primary">{result.matchScore}%</div>
            <p className="text-xs text-muted-foreground text-center">
              Pontuação inicial de compatibilidade do seu currículo atual com os requisitos da vaga.
            </p>
            <Progress value={result.matchScore} className="h-2.5 w-full mt-1" />
          </div>
        ) : alreadyOptimized ? (
          /* Currículo já está no nível máximo possível — exibe parabéns */
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/15 ring-2 ring-primary/40">
              <Trophy className="h-7 w-7 text-primary" />
            </div>
            <div className="text-center space-y-1.5 max-w-sm">
              <p className="text-base font-bold text-primary">Parabéns! Currículo já otimizado 🎉</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Este currículo já está no nível máximo de correspondência possível para esta vaga com base nas suas experiências reais.
              </p>
              <div className="mt-2 w-full rounded-md border border-primary/20 bg-primary/5 p-2.5 text-left text-[11px]">
                <button
                  type="button"
                  onClick={() => setShowScoreTip(!showScoreTip)}
                  className="flex w-full items-center justify-between font-semibold text-primary cursor-pointer hover:opacity-80 transition-opacity"
                >
                  <span className="flex items-center gap-1">
                    💡 Quer subir ainda mais a pontuação?
                  </span>
                  <span className="flex items-center gap-1 text-[10.5px] font-normal text-muted-foreground">
                    {showScoreTip ? "Recolher" : "Mostrar como"}
                    {showScoreTip ? (
                      <ChevronUp className="h-3.5 w-3.5 text-primary shrink-0" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-primary shrink-0" />
                    )}
                  </span>
                </button>

                {showScoreTip && (
                  <div className="mt-2 pt-2 border-t border-primary/10 space-y-2 animate-in fade-in-0 duration-200 text-xs">
                    <p className="text-muted-foreground leading-normal">
                      Antes de usar opções avançadas, você pode aumentar sua aderência real seguindo estas etapas:
                    </p>
                    <ol className="list-decimal list-inside text-muted-foreground space-y-1 pl-1 text-[11px]">
                      <li>
                        <strong>Adicionar experiências/competências reais:</strong> Confira na lista de <em>Palavras-chave ausentes</em> abaixo se você possui alguma daquelas habilidades ou ferramentas e inclua no seu perfil.
                      </li>
                      <li>
                        <strong>Usar a caixa de Correção com IA:</strong> Digite um comando para a IA enfatizar projetos ou competências específicas que você possui (ex: <em>"Enfatize minha experiência com testes unitários e APIs"</em>).
                      </li>
                      <li>
                        <strong>Revisar termos nos bullets:</strong> Descreva melhor os impactos e resultados das suas experiências anteriores na aba <strong>Perfil</strong>.
                      </li>
                    </ol>
                    <div className="pt-2 border-t border-primary/10 space-y-1">
                      <p className="text-muted-foreground leading-normal font-medium text-[11px]">
                        🚀 <strong>Última alternativa:</strong> Ative a opção <em>"Adaptação Criativa e Expansão de Responsabilidades"</em> no Modo Avançado para preencher lacunas de escopo.
                      </p>
                      <p className="text-amber-500 font-medium text-[10.5px]">
                        ⚠️ <strong>Nota:</strong> A IA expandirá suas entregas mantendo a veracidade dos seus cargos e datas. Garanta que se sinta confortável em comentar sobre os projetos na entrevista!
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="text-3xl font-extrabold text-primary">{optimized}%</div>
            <Progress value={optimized} className="h-2 w-full" />
          </div>
        ) : (
          /* Exibição padrão Antes vs Depois */
          <>
            <div className="grid grid-cols-2 gap-4 divide-x divide-border/60 text-center">
              <div>
                <div className="text-xs text-muted-foreground mb-1">Antes (Original)</div>
                <div className="text-2xl font-bold text-muted-foreground">{original}%</div>
                <Progress value={original} className="mt-1.5 h-1.5 bg-muted" />
              </div>
              <div>
                <div className="text-xs text-primary font-semibold mb-1 flex items-center justify-center gap-1">
                  <Sparkles className="h-3.5 w-3.5" /> Depois (Otimizado)
                </div>
                <div className="text-3xl font-extrabold text-primary">{optimized}%</div>
                <Progress value={optimized} className="mt-1.5 h-1.5" />
              </div>
            </div>
            {gain > 0 && (
              <div className="text-xs text-center text-primary bg-primary/10 py-1.5 px-3 rounded-lg border border-primary/20 font-medium">
                Sua aderência aumentou em <span className="font-bold">+{gain}%</span> com a otimização! 🚀
              </div>
            )}
          </>
        )}
      </div>

      <Section
        title="Palavras-chave encontradas"
        icon={<CheckCircle2 className="h-4 w-4 text-emerald-500" />}
        infoTooltip="Termos e competências da vaga que já foram identificados no seu currículo. Clique no 'x' se algum termo foi identificado incorretamente para removê-lo do cálculo."
      >
        <div className="flex flex-wrap gap-1.5">
          {result.matchedKeywords.length === 0 && (
            <span className="text-xs text-muted-foreground">Nenhuma detectada</span>
          )}
          {result.matchedKeywords.map((k) => (
            <Badge
              key={k}
              variant="secondary"
              className="bg-primary/15 text-primary ring-1 ring-primary/30 gap-1 pr-1.5"
            >
              <span>{k}</span>
              <button
                type="button"
                onClick={() => onRemoveKeyword(k)}
                className="rounded-full hover:bg-primary/30 p-0.5 transition-colors cursor-pointer text-primary/80 hover:text-primary"
                title={`Remover palavra-chave "${k}"`}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      </Section>

      <Section
        title="Palavras-chave ausentes"
        icon={<AlertCircle className="h-4 w-4 text-destructive" />}
        infoTooltip="Requisitos importantes da vaga que não foram encontrados no seu texto original. Inclua essas habilidades no seu perfil ou use a Otimização da IA para incorporá-las."
      >
        <div className="flex flex-wrap gap-1.5">
          {result.missingKeywords.length === 0 && (
            <span className="text-xs text-muted-foreground">Nenhuma — cobertura total 🎉</span>
          )}
          {result.missingKeywords.map((k) => (
            <Badge key={k} variant="outline" className="border-destructive/40 text-destructive gap-1 pr-1.5">
              <span>{k}</span>
              <button
                type="button"
                onClick={() => onRemoveKeyword(k)}
                className="rounded-full hover:bg-destructive/20 p-0.5 transition-colors cursor-pointer text-destructive/80 hover:text-destructive"
                title={`Remover palavra-chave "${k}"`}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      </Section>

      {/* Análise retrátil: Mais detalhes */}
      {isAnalysisOnly && result.semanticAnalysis && (
        <div className="rounded-xl border border-border/60 bg-background/20 overflow-hidden">
          <Button
            variant="ghost"
            onClick={() => setShowDetails(!showDetails)}
            className="w-full flex items-center justify-between p-3.5 text-xs font-semibold text-foreground hover:bg-card/40 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              Mais detalhes sobre qualificações e requisitos
            </span>
            {showDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>

          {showDetails && (
            <div className="p-3.5 pt-0 space-y-3 border-t border-border/40 text-xs text-muted-foreground">
              {result.semanticAnalysis?.titleMatch && (
                <div className="flex items-start gap-2 rounded-lg border border-border/40 bg-background/30 p-2.5">
                  <Badge variant={result.semanticAnalysis.titleMatch.compatible ? "secondary" : "outline"} className={result.semanticAnalysis.titleMatch.compatible ? "bg-primary/15 text-primary border-0" : "text-muted-foreground"}>
                    {result.semanticAnalysis.titleMatch.compatible ? "Cargo Compatível" : "Cargo Distinto"}
                  </Badge>
                  <span className="flex-1 pt-0.5">{result.semanticAnalysis.titleMatch.explanation}</span>
                </div>
              )}

              {result.semanticAnalysis?.educationMatch && (
                <div className="flex items-start gap-2 rounded-lg border border-border/40 bg-background/30 p-2.5">
                  <Badge
                    variant={result.semanticAnalysis.educationMatch.required === false ? "outline" : (result.semanticAnalysis.educationMatch.compatible ? "secondary" : "outline")}
                    className={result.semanticAnalysis.educationMatch.required === false ? "border-primary/30 text-primary opacity-80" : (result.semanticAnalysis.educationMatch.compatible ? "bg-primary/15 text-primary border-0" : "text-muted-foreground")}
                  >
                    {result.semanticAnalysis.educationMatch.required === false
                      ? "Formação Não Exigida"
                      : (result.semanticAnalysis.educationMatch.compatible ? "Área de Formação Ok" : "Formação Não Citada")}
                  </Badge>
                  <span className="flex-1 pt-0.5">{result.semanticAnalysis.educationMatch.explanation}</span>
                </div>
              )}

              {Array.isArray(result.semanticAnalysis?.differentials) && result.semanticAnalysis.differentials.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  <div className="font-medium text-foreground text-[11px] uppercase tracking-wider">
                    Diferenciais da vaga (Bônus):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {result.semanticAnalysis.differentials.map((d, idx) => (
                      <Badge
                        key={idx}
                        variant={d.met ? "secondary" : "outline"}
                        className={d.met ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" : "border-border/60 text-muted-foreground opacity-75"}
                      >
                        {d.met ? "✓ " : "• "}{d.text}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Painel Retrátil Exclusivo para Otimização: O que de fato foi alterado */}
      {!isAnalysisOnly && (result.explanation || (result.recommendations && result.recommendations.length > 0)) && (
        <div className="rounded-xl border border-primary/40 bg-primary/5 overflow-hidden">
          <Button
            variant="ghost"
            onClick={() => setShowDetails(!showDetails)}
            className="w-full flex items-center justify-between p-3.5 text-xs font-semibold text-primary hover:bg-primary/10 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              Relatório do que foi alterado e otimizado no currículo
            </span>
            {showDetails ? <ChevronUp className="h-4 w-4 text-primary" /> : <ChevronDown className="h-4 w-4 text-primary" />}
          </Button>

          {showDetails && (
            <div className="p-3.5 pt-3.5 space-y-3 border-t border-primary/20 text-xs text-foreground">
              {result.explanation && (
                <div className="space-y-1">
                  <div className="font-semibold text-primary text-[11px] uppercase tracking-wider">
                    Resumo dos Ajustes da IA:
                  </div>
                  <p className="leading-relaxed text-muted-foreground text-xs bg-background/40 p-2.5 rounded-lg border border-border/40">
                    {result.explanation}
                  </p>
                </div>
              )}

              {result.recommendations && result.recommendations.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="font-semibold text-foreground text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                    <Info className="h-3.5 w-3.5 text-primary" />
                    Orientações e Dicas Adicionais:
                  </div>
                  <ul className="space-y-1 pl-1 text-muted-foreground">
                    {result.recommendations.map((r, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="text-primary font-bold">•</span>
                        <span className="leading-normal">{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function Section({
  title,
  icon,
  infoTooltip,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  infoTooltip?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {icon}
        <span>{title}</span>
        {infoTooltip && (
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center justify-center text-muted-foreground hover:text-primary transition-colors p-0.5 rounded-full hover:bg-muted/80 cursor-pointer ml-0.5"
                title="Mais informações"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-3 text-xs text-muted-foreground space-y-1" side="top">
              <p className="leading-relaxed">{infoTooltip}</p>
            </PopoverContent>
          </Popover>
        )}
      </h4>
      {children}
    </div>
  );
}
