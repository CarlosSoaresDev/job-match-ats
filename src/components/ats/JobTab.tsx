import { useState } from "react";
import { BarChart3, Info, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";

export function JobTab({
  jobTitle,
  setJobTitle,
  jobDescription,
  setJobDescription,
  onAnalyze,
  analyzing,
  loading,
  isFormValid,
}: {
  jobTitle: string;
  setJobTitle: (val: string) => void;
  jobDescription: string;
  setJobDescription: (val: string) => void;
  onAnalyze: () => void;
  analyzing: boolean;
  loading: boolean;
  isFormValid: boolean;
}) {
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);

  const handleButtonClick = () => {
    if (!isFormValid) {
      setHasAttemptedSubmit(true);
      return;
    }
    onAnalyze();
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-4 border-border/60 bg-card/60 p-4">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Título do cargo (Opcional)
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Exemplo: Desenvolvedor Front-end Senior, Analista de Dados, Product Owner.
          </p>
          <Input
            placeholder="Ex: Desenvolvedor Front-end Senior..."
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
            className="mt-2 bg-background/50"
          />
        </div>

        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
            <span>Descrição da vaga *</span>
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Cole o texto completo do job description. Este campo é obrigatório.
          </p>
        </div>
        <div className="relative">
          <Textarea
            rows={14}
            placeholder="Cole aqui a descrição completa da vaga (obrigatório)..."
            value={jobDescription}
            maxLength={5000}
            onChange={(e) => setJobDescription(e.target.value)}
            className={`font-mono text-sm pb-6 transition-colors ${(jobDescription || "").length >= 5000 ? "border-destructive focus-visible:ring-destructive" : ""}`}
          />
          <span className={`absolute bottom-2 left-3 text-[10px] font-mono pointer-events-none transition-colors ${(jobDescription || "").length >= 5000 ? "text-destructive font-semibold" : "text-muted-foreground/60"}`}>
            {(jobDescription || "").length}/5000{(jobDescription || "").length >= 5000 ? " (limite máximo atingido)" : ""}
          </span>
        </div>
        {hasAttemptedSubmit && !jobDescription.trim() && (
          <p className="text-xs text-destructive font-medium text-right -mt-2">
            Campo obrigatório
          </p>
        )}
      </Card>

      {/* Botão de Ação na aba Vaga: Analisar Compatibilidade + Popover Explicativo */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Próximo passo
          </span>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium cursor-pointer"
              >
                <Info className="h-3.5 w-3.5" />
                <span>Como funciona o cálculo e o filtro?</span>
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-80 sm:w-96 p-4 text-xs space-y-3" side="top">
              <div className="font-bold text-sm text-foreground flex items-center gap-1.5">
                <BarChart3 className="h-4 w-4 text-primary" />
                <span>Como o Job Match ATS analisa seu currículo</span>
              </div>

              <div className="space-y-2 text-muted-foreground leading-relaxed">
                <p>
                  O sistema utiliza uma <strong>arquitetura híbrida de pontuação</strong> para avaliar a compatibilidade com a vaga:
                </p>
                <ul className="list-disc list-inside space-y-1.5 pl-1">
                  <li>
                    <strong>80% Cálculo Matemático (Regex + Algoritmo):</strong> Filtra palavras-chave cruciais (ferramentas, linguagens, siglas como <em>React, Python, AWS, SQL</em>) identificando termos exatos no seu perfil.
                  </li>
                  <li>
                    <strong>20% Avaliação Semântica (IA):</strong> Compara a compatibilidade entre o cargo pretendido, área de formação acadêmica e exigências da vaga.
                  </li>
                  <li>
                    <strong>Bônus de Diferenciais:</strong> Requisitos desejáveis somam até 15% bônus na pontuação final.
                  </li>
                </ul>
                <div className="pt-2 border-t border-border/60 text-[11px] text-primary/90 font-medium">
                  💡 <strong>Proteção Anti-Alucinação:</strong> A IA nunca altera sua nota sozinha. 80% do cálculo é matematicamente blindado!
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>

        <div onClick={() => !isFormValid && setHasAttemptedSubmit(true)}>
          <Button
            onClick={handleButtonClick}
            disabled={analyzing || loading}
            className="w-full bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed text-base font-semibold h-12 shadow-lg shadow-primary/25 transition-all cursor-pointer gap-2"
            size="lg"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Analisando Compatibilidade...</span>
              </>
            ) : (
              <>
                <BarChart3 className="h-5 w-5" />
                <span>Analisar Compatibilidade</span>
              </>
            )}
          </Button>
        </div>

        {hasAttemptedSubmit && !isFormValid && (
          <p className="text-center text-xs text-destructive/90 font-medium animate-in fade-in-0 duration-200">
            {!jobDescription.trim()
              ? "Cole a Descrição da Vaga para habilitar a análise."
              : "Preencha seu Nome e E-mail no Perfil para analisar."}
          </p>
        )}
      </div>
    </div>
  );
}
