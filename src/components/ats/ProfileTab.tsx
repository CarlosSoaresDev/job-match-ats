import { useState } from "react";
import {
  FileText,
  Linkedin,
  Info,
  ChevronDown,
  ChevronUp,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ProfileForm } from "@/components/ProfileForm";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import type { Profile } from "@/lib/resume-types";

export function ProfileTab({
  profile,
  setProfile,
  onImportClick,
  importing,
  progressPercent = 0,
  progressPhaseText = "",
  progressTitle = "Importando Perfil",
  showLinkedInInfo,
  setShowLinkedInInfo,
  onNext,
  fileInputRef,
  onFileImportChange,
}: {
  profile: Profile;
  setProfile: React.Dispatch<React.SetStateAction<Profile>>;
  onImportClick: () => void;
  importing: boolean;
  progressPercent?: number;
  progressPhaseText?: string;
  progressTitle?: string;
  showLinkedInInfo: boolean;
  setShowLinkedInInfo: (val: boolean) => void;
  showInstructions?: boolean;
  setShowInstructions?: (val: boolean) => void;
  onNext: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileImportChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  const [showImportInstructions, setShowImportInstructions] = useState(false);

  return (
    <div className="space-y-4">
      {/* Importer Card */}
      <Card className="border-border/60 bg-card/60 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-primary" />
              <span>Importar Perfil via PDF/DOC/DOCX</span>
            </h3>
            <p className="text-xs text-muted-foreground leading-normal">
              Envie seu PDF do LinkedIn, Word (.docx) ou PDF tradicional para preencher os campos automaticamente com a IA.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={onFileImportChange}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onImportClick}
              disabled={importing}
              className="text-xs h-9 gap-1.5 font-medium border-primary/30 hover:bg-primary/10 cursor-pointer disabled:opacity-75"
            >
              {importing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  <span>Importando...</span>
                </>
              ) : (
                <>
                  <Linkedin className="h-3.5 w-3.5 text-primary" />
                  <span>Importar Arquivo</span>
                </>
              )}
            </Button>

            <Popover open={showLinkedInInfo} onOpenChange={setShowLinkedInInfo}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 text-muted-foreground hover:text-primary cursor-pointer"
                  title="Ajuda sobre importação de PDF"
                >
                  <Info className="h-4 w-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-4 text-xs space-y-3" side="bottom">
                <div className="font-semibold text-foreground flex items-center gap-1.5">
                  <Linkedin className="h-4 w-4 text-primary" />
                  <span>Importação Inteligente com IA</span>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  Aceita arquivos <strong>PDF do LinkedIn</strong> ("Salvar como PDF"), arquivos <strong>.docx (Word)</strong> ou currículos em <strong>PDF tradicional</strong>.
                </p>
                <div className="pt-2 border-t border-border/60 text-[11px] text-muted-foreground space-y-1">
                  <p className="font-medium text-foreground">💡 Como baixar do LinkedIn:</p>
                  <ol className="list-decimal list-inside space-y-0.5 pl-1">
                    <li>Vá no seu perfil do LinkedIn</li>
                    <li>Clique no botão <strong>Mais</strong> (ao lado de 'Adicionar seção')</li>
                    <li>Selecione <strong>Salvar como PDF</strong></li>
                  </ol>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {importing && (
          <div className="mt-4 p-4 bg-primary/10 border border-primary/30 rounded-xl space-y-3 animate-in fade-in-0 duration-300">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <Sparkles className="h-4 w-4 text-primary animate-pulse" />
                <span>{progressTitle || "Importando Perfil..."}</span>
              </div>
              <span className="text-primary font-bold text-sm">{progressPercent}%</span>
            </div>

            <Progress value={progressPercent} className="h-2.5 w-full" />

            <p className="text-xs text-primary font-medium transition-all duration-300 min-h-[18px]">
              {progressPhaseText || "Digitalizando documento e organizando seu perfil..."}
            </p>
          </div>
        )}

        {/* Instruções adicionais de importação */}
        <div className="mt-2 pt-2 border-t border-border/40 text-[11px]">
          <button
            type="button"
            onClick={() => setShowImportInstructions(!showImportInstructions)}
            className="flex items-center gap-1 text-muted-foreground hover:text-primary transition-colors cursor-pointer font-medium"
          >
            <span>Instruções detalhadas de importação</span>
            {showImportInstructions ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
          {showImportInstructions && (
            <div className="mt-2 space-y-1.5 text-muted-foreground bg-background/40 p-2.5 rounded-md border border-border/40">
              <p>
                • <strong>PDF do LinkedIn:</strong> É extraído de forma estruturada.
              </p>
              <p>
                • <strong>Word (.docx) / PDF tradicional:</strong> O texto do arquivo é lido e a IA preenche automaticamente o Resumo, Experiências, Formação e Competências.
              </p>
              <p>
                • <strong>Aviso:</strong> Revise sempre as datas e detalhes após a importação para garantir 100% de exatidão!
              </p>
            </div>
          )}
        </div>
      </Card>

      <ProfileForm profile={profile} onChange={setProfile} />

      {/* Botão de Navegação: Ir para a aba Vaga */}
      <div className="pt-2">
        <Button
          onClick={onNext}
          className="w-full bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-semibold h-11 shadow-md shadow-primary/20 cursor-pointer gap-2"
        >
          <span>Avançar para Vaga</span>
          <span>➔</span>
        </Button>
      </div>
    </div>
  );
}
