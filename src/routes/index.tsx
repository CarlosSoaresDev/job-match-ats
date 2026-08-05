import { createFileRoute } from "@tanstack/react-router";
import { FileCheck2, ChevronDown, ChevronUp } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Toaster } from "@/components/ui/sonner";

import { ProfileTab } from "@/components/ats/ProfileTab";
import { JobTab } from "@/components/ats/JobTab";
import { AnalysisTab } from "@/components/ats/AnalysisTab";
import { OptimizationTab } from "@/components/ats/OptimizationTab";
import { PreviewColumn } from "@/components/ats/PreviewColumn";
import { useAtsFlow } from "@/hooks/useAtsFlow";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Job Match ATS — Currículos otimizados por IA" },
      {
        name: "description",
        content:
          "Gere currículos ATS-friendly em segundos. Cole uma vaga, insira sua experiência real e receba um currículo otimizado para aprovação automática.",
      },
      { property: "og:title", content: "Job Match ATS — Currículos otimizados por IA" },
      {
        property: "og:description",
        content:
          "Alinhe seu currículo à vaga sem inventar dados. Score de match ATS e PDF pronto para envio.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const {
    profile,
    setProfile,
    jobTitle,
    setJobTitle,
    jobDescription,
    setJobDescription,
    result,
    analysisResult,
    loading,
    analyzing,
    tab,
    setTab,
    importing,
    allowCreativeAdaptation,
    setAllowCreativeAdaptation,
    showLinkedInInfo,
    setShowLinkedInInfo,
    showInstructions,
    setShowInstructions,
    correctionPrompt,
    setCorrectionPrompt,
    correcting,
    showCorrectionBox,
    setShowCorrectionBox,
    showCreativeOption,
    setShowCreativeOption,
    showReoptimizeOption,
    setShowReoptimizeOption,
    progressPercent,
    progressPhaseText,
    progressTitle,
    previewRef,
    fileInputRef,
    isFormValid,
    runAnalysis,
    runOptimization,
    handleRemoveKeyword,
    handleApplyCorrection,
    handlePdfImport,
    handleExportPdf,
    handleExportDocx,
  } = useAtsFlow();

  return (
    <div className="min-h-screen bg-background text-foreground antialiased selection:bg-primary/20">
      <Toaster position="top-right" richColors />

      {/* MAIN CONTAINER (GRID 2 COLUNAS) */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* LEFT — Tabs */}
          <div className="space-y-4 no-print min-w-0">
            <div className="flex items-center gap-2">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
                <FileCheck2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">
                  Job Match ATS
                </h1>
                <p className="text-xs text-muted-foreground">
                  Currículos otimizados para sistemas de triagem automática
                </p>
              </div>
            </div>

            {/* Banner simples com instruções rápidas */}
            <div className="mb-4 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground transition-all">
              <button
                type="button"
                onClick={() => setShowInstructions(!showInstructions)}
                className="flex w-full items-center justify-between font-semibold text-primary cursor-pointer hover:opacity-80 transition-opacity"
              >
                <span>Como usar em 4 passos:</span>
                <span className="flex items-center gap-1 text-[11px] font-normal text-muted-foreground">
                  {showInstructions ? "Recolher" : "Mostrar passos"}
                  {showInstructions ? (
                    <ChevronUp className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-primary" />
                  )}
                </span>
              </button>
              {showInstructions && (
                <ul className="mt-2.5 space-y-1.5 pt-2 border-t border-primary/10 text-muted-foreground animate-in fade-in-0 duration-200">
                  <li>1. Preencha seus dados na aba <strong>Perfil</strong> (ou importe seu arquivo em PDF, DOC ou DOCX).</li>
                  <li>2. Cole a descrição completa da vaga na aba <strong>Vaga</strong>.</li>
                  <li>3. Clique em <strong>Analisar Compatibilidade</strong> para diagnosticar seu currículo original sem alterar nada.</li>
                  <li>4. Se desejar, clique em <strong>Otimizar com IA</strong> para gerar a versão aprimorada e exportar em PDF ou .DOCX.</li>
                </ul>
              )}
            </div>

            <Tabs value={tab} onValueChange={setTab} className="w-full">
              <TabsList className="grid w-full grid-cols-4 text-xs sm:text-sm">
                <TabsTrigger value="profile">1. Perfil</TabsTrigger>
                <TabsTrigger value="job">2. Vaga</TabsTrigger>
                <TabsTrigger value="analysis" disabled={!analysisResult && !result}>
                  3. Análise
                </TabsTrigger>
                <TabsTrigger value="optimization" disabled={!result}>
                  4. Otimização
                </TabsTrigger>
              </TabsList>

              {/* ABA 1: Perfil */}
              <TabsContent value="profile" className="mt-4 space-y-4">
                <ProfileTab
                  profile={profile}
                  setProfile={setProfile}
                  onImportClick={() => fileInputRef.current?.click()}
                  importing={importing}
                  progressPercent={progressPercent}
                  progressPhaseText={progressPhaseText}
                  progressTitle={progressTitle}
                  showLinkedInInfo={showLinkedInInfo}
                  setShowLinkedInInfo={setShowLinkedInInfo}
                  showInstructions={showInstructions}
                  setShowInstructions={setShowInstructions}
                  onNext={() => setTab("job")}
                  fileInputRef={fileInputRef}
                  onFileImportChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handlePdfImport(file);
                  }}
                />
              </TabsContent>

              {/* ABA 2: Vaga */}
              <TabsContent value="job" className="mt-4 space-y-4">
                <JobTab
                  jobTitle={jobTitle}
                  setJobTitle={setJobTitle}
                  jobDescription={jobDescription}
                  setJobDescription={setJobDescription}
                  onAnalyze={runAnalysis}
                  analyzing={analyzing}
                  loading={loading}
                  isFormValid={isFormValid}
                />
              </TabsContent>

              {/* ABA 3: Análise Inicial do Currículo Original */}
              <TabsContent value="analysis" className="mt-4 space-y-4">
                <AnalysisTab
                  analyzing={analyzing}
                  progressTitle={progressTitle}
                  progressPhaseText={progressPhaseText}
                  progressPercent={progressPercent}
                  analysisResult={analysisResult}
                  result={result}
                  tab={tab}
                  onRemoveKeyword={handleRemoveKeyword}
                  onOptimize={runOptimization}
                  loading={loading}
                  isFormValid={isFormValid}
                  showCreativeOption={showCreativeOption}
                  setShowCreativeOption={setShowCreativeOption}
                  allowCreativeAdaptation={allowCreativeAdaptation}
                  setAllowCreativeAdaptation={setAllowCreativeAdaptation}
                />
              </TabsContent>

              {/* ABA 4: Currículo Otimizado por IA */}
              <TabsContent value="optimization" className="mt-4 space-y-4">
                <OptimizationTab
                  loading={loading}
                  progressTitle={progressTitle}
                  progressPhaseText={progressPhaseText}
                  progressPercent={progressPercent}
                  result={result}
                  onRemoveKeyword={handleRemoveKeyword}
                  onExportPdf={handleExportPdf}
                  onExportDocx={handleExportDocx}
                  showReoptimizeOption={showReoptimizeOption}
                  setShowReoptimizeOption={setShowReoptimizeOption}
                  allowCreativeAdaptation={allowCreativeAdaptation}
                  setAllowCreativeAdaptation={setAllowCreativeAdaptation}
                  onOptimize={runOptimization}
                  isFormValid={isFormValid}
                />
              </TabsContent>
            </Tabs>
          </div>

          {/* RIGHT — Preview */}
          <PreviewColumn
            profile={profile}
            result={result}
            analysisResult={analysisResult}
            previewRef={previewRef}
            correctionPrompt={correctionPrompt}
            setCorrectionPrompt={setCorrectionPrompt}
            correcting={correcting}
            showCorrectionBox={showCorrectionBox}
            setShowCorrectionBox={setShowCorrectionBox}
            onApplyCorrection={handleApplyCorrection}
          />
        </div>

        {/* Rodapé Discreto */}
        <footer className="mt-12 border-t border-border/40 py-4 text-center text-xs text-muted-foreground opacity-60 hover:opacity-100 transition-opacity no-print">
          <a
            href="https://carlossoares.dev"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-primary transition-colors"
          >
            carlossoares.dev
          </a>
        </footer>
      </main>
    </div>
  );
}
