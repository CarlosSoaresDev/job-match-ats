import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Sparkles,
  Download,
  FileCheck2,
  FileText,
  FileEdit,
  Target,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Linkedin,
  Info,
  ChevronDown,
  ChevronUp,
  Trophy,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Toaster } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

import { ProfileForm } from "@/components/ProfileForm";
import { ResumeDocument } from "@/components/ResumeDocument";
import { EMPTY_PROFILE, type Profile, type OptimizedResume } from "@/lib/resume-types";
import { optimizeResume, importLinkedInPdf } from "@/lib/resume.functions";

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

const STORAGE_KEY = "ats-resume-profile-v1";

function Home() {
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  const [jobDescription, setJobDescription] = useState("");
  const [result, setResult] = useState<OptimizedResume | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("profile");
  const [importing, setImporting] = useState(false);
  const [allowCreativeAdaptation, setAllowCreativeAdaptation] = useState(false);
  const [showLinkedInInfo, setShowLinkedInInfo] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const optimize = useServerFn(optimizeResume);
  const importPdf = useServerFn(importLinkedInPdf);

  const handlePdfImport = async (file: File) => {
    if (file.type !== "application/pdf") {
      toast.error("Envie um arquivo PDF.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Arquivo muito grande (máx 10MB).");
      return;
    }
    setImporting(true);
    try {
      const buf = await file.arrayBuffer();
      let binary = "";
      const bytes = new Uint8Array(buf);
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      const pdfBase64 = btoa(binary);
      const extracted = await importPdf({ data: { pdfBase64 } });
      setProfile({
        ...extracted,
        experiences:
          extracted.experiences.length > 0
            ? extracted.experiences
            : EMPTY_PROFILE.experiences,
      });
      setTab("profile");
      toast.success("Perfil importado — revise e edite antes de otimizar.");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erro desconhecido";
      toast.error("Falha ao importar PDF: " + msg);
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Carrega os dados persistidos no LocalStorage ao montar a página
  useEffect(() => {
    try {
      const rawProfile = localStorage.getItem(STORAGE_KEY);
      if (rawProfile) setProfile(JSON.parse(rawProfile));
      
      const rawJob = localStorage.getItem("ats-resume-job-v1");
      if (rawJob) setJobDescription(rawJob);
      
      const rawResult = localStorage.getItem("ats-resume-result-v1");
      if (rawResult) setResult(JSON.parse(rawResult));

      const rawTab = localStorage.getItem("ats-resume-tab-v1");
      if (rawTab) setTab(rawTab);
    } catch {
      // ignore
    }
  }, []);

  // Salva automaticamente o perfil quando houver alterações
  useEffect(() => {
    if (profile && profile !== EMPTY_PROFILE) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      } catch {
        // ignore
      }
    }
  }, [profile]);

  // Salva automaticamente o job description quando houver alterações
  useEffect(() => {
    try {
      localStorage.setItem("ats-resume-job-v1", jobDescription);
    } catch {
      // ignore
    }
  }, [jobDescription]);

  // Salva automaticamente o resultado da otimização quando houver alterações
  useEffect(() => {
    try {
      if (result) {
        localStorage.setItem("ats-resume-result-v1", JSON.stringify(result));
      }
    } catch {
      // ignore
    }
  }, [result]);

  // Salva automaticamente a tab selecionada quando houver alterações
  useEffect(() => {
    try {
      localStorage.setItem("ats-resume-tab-v1", tab);
    } catch {
      // ignore
    }
  }, [tab]);

  const validate = (): string | null => {
    if (!profile.name.trim()) return "Informe seu nome.";
    if (!profile.email.trim()) return "Informe seu e-mail.";
    if (!profile.skills.trim()) return "Liste ao menos algumas competências.";
    const hasExp = profile.experiences.some(
      (e) => e.role.trim() && e.company.trim() && e.description.trim(),
    );
    if (!hasExp) return "Adicione pelo menos uma experiência completa.";
    if (jobDescription.trim().length < 40)
      return "Cole a descrição da vaga (mínimo ~40 caracteres).";
    return null;
  };

  const analyze = async () => {
    const err = validate();
    if (err) {
      toast.error(err);
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const output = await optimize({ data: { profile, jobDescription, allowCreativeAdaptation } });
      setResult(output);
      setTab("result");
      toast.success(`Currículo otimizado — Match ${output.matchScore}%`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erro desconhecido";
      if (/429/.test(msg))
        toast.error("Limite de uso atingido. Tente novamente em instantes.");
      else if (/402/.test(msg))
        toast.error("Créditos de IA esgotados. Adicione créditos ao workspace.");
      else toast.error("Falha ao otimizar: " + msg);
    } finally {
      setLoading(false);
    }
  };

  const exportPdf = () => {
    if (!previewRef.current) {
      toast.error("Nada para exportar ainda.");
      return;
    }
    const originalTitle = document.title;
    
    // Formata o nome limpo: "curriculo_nome_sobrenome"
    const rawName = profile?.name ? profile.name.trim() : "";
    const formattedName = rawName
      ? `curriculo_${rawName.toLowerCase().replace(/\s+/g, "_")}`
      : "curriculo";

    document.title = formattedName;
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 1000);
  };

  const exportDocx = () => {
    if (!profile || !result) {
      toast.error("Nada para exportar ainda.");
      return;
    }

    const rawName = profile?.name ? profile.name.trim() : "";
    const formattedName = rawName
      ? `curriculo_${rawName.toLowerCase().replace(/\s+/g, "_")}.doc`
      : "curriculo.doc";

    const contactParts = [profile.location, profile.phone, profile.email]
      .filter(Boolean)
      .join("   •   ");
    const linksParts = [profile.linkedin, profile.portfolio]
      .filter(Boolean)
      .join("   •   ");

    const experiencesHtml = result.optimizedExperiences
      .map(
        (exp) => `
      <div style="margin-top: 6pt; margin-bottom: 6pt;">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 2pt;">
          <tr>
            <td align="left" style="font-size: 10.5pt; font-weight: bold; color: #111827;">
              ${exp.role}${exp.company ? ` &mdash; ${exp.company}` : ""}
            </td>
            ${exp.period ? `<td align="right" style="font-size: 9pt; font-style: italic; color: #4b5563;">${exp.period}</td>` : ""}
          </tr>
        </table>
        <ul style="margin-top: 2pt; margin-bottom: 4pt; padding-left: 16pt;">
          ${exp.bullets.map((b) => `<li style="font-size: 10pt; color: #1f2937; margin-bottom: 2pt; text-align: justify;">${b}</li>`).join("")}
        </ul>
      </div>`
      )
      .join("");

    const educationHtml = profile.education
      ? profile.education
          .split("\n")
          .filter((l) => l.trim())
          .map((l) => `<p style="font-size: 10pt; color: #1f2937; margin-bottom: 2pt;">${l}</p>`)
          .join("")
      : "";

    const certsHtml = profile.certifications
      ? profile.certifications
          .split("\n")
          .filter((l) => l.trim())
          .map((l) => `<p style="font-size: 10pt; color: #1f2937; margin-bottom: 2pt;">${l}</p>`)
          .join("")
      : "";

    const docContent = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
<head>
<meta charset='utf-8'>
<title>${profile.name || "Currículo"}</title>
<!--[if gte mso 9]>
<xml>
 <w:WordDocument>
  <w:View>Print</w:View>
  <w:Zoom>100</w:Zoom>
  <w:DoNotOptimizeForBrowser/>
 </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page { size: A4; margin: 20mm 18mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10pt; color: #1f2937; line-height: 1.45; }
  h1 { font-size: 20pt; font-weight: bold; text-align: center; color: #111827; margin-bottom: 4pt; }
  .contact { font-size: 9.5pt; text-align: center; color: #374151; margin-bottom: 2pt; }
  .section-title { font-size: 10.5pt; font-weight: bold; text-transform: uppercase; color: #111827; margin-top: 14pt; margin-bottom: 2pt; border-bottom: 1.5pt solid #111827; padding-bottom: 2pt; }
  p, li { font-size: 10pt; color: #1f2937; text-align: justify; }
</style>
</head>
<body>
  <h1>${profile.name || "Seu Nome"}</h1>
  ${contactParts ? `<div class="contact">${contactParts}</div>` : ""}
  ${linksParts ? `<div class="contact">${linksParts}</div>` : ""}

  ${result.optimizedSummary ? `
  <div class="section-title">Resumo Profissional</div>
  <p style="margin-top: 4pt; margin-bottom: 6pt;">${result.optimizedSummary.replace(/\n/g, "<br/>")}</p>` : ""}

  ${result.optimizedExperiences.length > 0 ? `
  <div class="section-title">Experiência Profissional</div>
  ${experiencesHtml}` : ""}

  ${educationHtml ? `
  <div class="section-title">Formação Acadêmica</div>
  ${educationHtml}` : ""}

  ${certsHtml ? `
  <div class="section-title">Certificações</div>
  ${certsHtml}` : ""}

  ${result.prioritizedSkills.length > 0 ? `
  <div class="section-title">Competências</div>
  <p style="margin-top: 4pt;">${result.prioritizedSkills.join("   •   ")}</p>` : ""}
</body>
</html>`;

    const blob = new Blob(["\ufeff", docContent], {
      type: "application/msword;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = formattedName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Download do arquivo editável (.doc/.docx) concluído!");
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Toaster theme="dark" richColors />
      
      {/* Input oculto para importação do LinkedIn */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handlePdfImport(f);
        }}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        <div className="print-grid grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* LEFT — Inputs */}
          <div className="min-w-0 no-print">
            
            {/* Título com ícone de documento verde alinhado com o Preview */}
            <div className="mb-3 flex items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/30">
                <FileCheck2 className="h-5 w-5 text-primary" />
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

            {/* Banner simples com instruções rápidas (Mostrar / Recolher) */}
            <div className="mb-4 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground transition-all">
              <button
                type="button"
                onClick={() => setShowInstructions(!showInstructions)}
                className="flex w-full items-center justify-between font-semibold text-primary cursor-pointer hover:opacity-80 transition-opacity"
              >
                <span>Como usar:</span>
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
                  <li>1. Preencha seus dados (ou importe do LinkedIn)</li>
                  <li>2. Cole a descrição da vaga na aba Vaga</li>
                  <li>3. Clique em "Analisar e Otimizar"</li>
                  <li>4. Veja o resultado, exporte em PDF ou baixe em formato editável (.doc)</li>
                </ul>
              )}
            </div>

            <Tabs value={tab} onValueChange={setTab} className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="profile">1. Perfil</TabsTrigger>
                <TabsTrigger value="job">2. Vaga</TabsTrigger>
                <TabsTrigger value="result" disabled={!result}>
                  3. Resultado
                </TabsTrigger>
              </TabsList>

              <TabsContent value="profile" className="mt-4 space-y-4">
                <Card className="border-border/60 bg-card/60 p-4 sm:p-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/30">
                      <FileText className="h-5 w-5 text-primary" />
                    </div>
                    <div className="min-w-0 relative">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-foreground">Importar Currículo (PDF)</span>
                        
                        {/* Ícone de informação (i) com popover ao passar o mouse ou clicar */}
                        <div className="relative inline-block">
                          <button
                            type="button"
                            onClick={() => setShowLinkedInInfo(!showLinkedInInfo)}
                            onMouseEnter={() => setShowLinkedInInfo(true)}
                            onMouseLeave={() => setShowLinkedInInfo(false)}
                            className="text-muted-foreground hover:text-primary transition-colors p-0.5 rounded-full inline-flex items-center justify-center cursor-pointer"
                            aria-label="Informações sobre a importação de PDF"
                          >
                            <Info className="h-4 w-4" />
                          </button>

                          {showLinkedInInfo && (
                            <div className="absolute left-0 top-full mt-2 z-50 w-80 rounded-lg border border-border/80 bg-popover p-3.5 text-xs text-popover-foreground shadow-xl space-y-2 animate-in fade-in-0 zoom-in-95">
                              <div>
                                <p className="font-semibold text-primary mb-1">💡 Importação de PDF:</p>
                                <p className="text-muted-foreground leading-relaxed">
                                  Você pode importar qualquer currículo em formato PDF ou o perfil exportado do <strong>LinkedIn</strong>.
                                </p>
                              </div>

                              <div className="pt-1.5 border-t border-border/60">
                                <p className="font-semibold text-foreground mb-1">Como exportar do LinkedIn:</p>
                                <ol className="list-decimal pl-4 space-y-0.5 text-muted-foreground">
                                  <li>Acesse seu perfil no <strong>LinkedIn</strong>.</li>
                                  <li>Clique em <strong>"Mais"</strong> (ou <strong>...</strong>).</li>
                                  <li>Escolha <strong>"Salvar como PDF"</strong>.</li>
                                </ol>
                              </div>

                              <div className="pt-1.5 border-t border-border/60 text-[11px] text-amber-500/90 font-medium">
                                ⚠️ <strong>Atenção:</strong> Sempre revise os dados preenchidos após a importação, pois alguns campos do PDF podem vir incompletos ou formatados de forma diferente.
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        Suporta arquivos do LinkedIn ou currículos em PDF. Revise após importar.
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={importing}
                    className="border-primary/40 text-primary hover:bg-primary/10 hover:text-primary shrink-0 font-medium"
                  >
                    {importing ? (
                      <>
                        <Loader2 className="mr-1.5 h-4 w-4 animate-spin shrink-0" />
                        Importando...
                      </>
                    ) : (
                      <>
                        <Download className="mr-1.5 h-4 w-4 shrink-0 rotate-180" />
                        Importar PDF
                      </>
                    )}
                  </Button>
                </Card>

                <Card className="border-border/60 bg-card/60 p-5">
                  <ProfileForm profile={profile} onChange={setProfile} />
                </Card>
              </TabsContent>

              <TabsContent value="job" className="mt-4">
                <Card className="space-y-4 border-border/60 bg-card/60 p-5">
                  <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                      Descrição da vaga
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Cole o texto completo do job description. Quanto mais detalhado, melhor o
                      alinhamento.
                    </p>
                  </div>
                  <Textarea
                    rows={18}
                    placeholder="Cole aqui a descrição completa da vaga..."
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    className="font-mono text-sm"
                  />
                  <div className="text-xs text-muted-foreground">
                    {jobDescription.length.toLocaleString("pt-BR")} caracteres
                  </div>
                </Card>
              </TabsContent>

              <TabsContent value="result" className="mt-4">
                {result ? (
                  <MatchPanel result={result} />
                ) : (
                  <Card className="border-border/60 bg-card/60 p-8 text-center text-sm text-muted-foreground">
                    Execute a análise para ver o score de match.
                  </Card>
                )}
              </TabsContent>
            </Tabs>

            <div className="mt-4 rounded-lg border border-border/60 bg-card/60 p-4 flex items-center justify-between">
              <div className="space-y-0.5 pr-4">
                <Label htmlFor="creative-mode" className="text-sm font-semibold flex items-center gap-1.5 cursor-pointer text-foreground">
                  <Sparkles className="h-4 w-4 text-primary animate-pulse" />
                  Permitir que a IA minta no seu currículo 🤫
                </Label>
                <p className="text-xs text-muted-foreground">
                  ⚠️ Modo avançado para quem se garante: permite que a IA adapte descrições, expanda escopos e crie correspondências convincentes. Use apenas se você tiver lábia suficiente na entrevista para manter a mentira até o fim!
                </p>
              </div>
              <Switch
                id="creative-mode"
                checked={allowCreativeAdaptation}
                onCheckedChange={setAllowCreativeAdaptation}
              />
            </div>

            <div className="mt-5 space-y-2.5">
              {/* Botão Principal de Ação (CTA) */}
              <Button
                onClick={analyze}
                disabled={loading}
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90 text-base font-semibold h-12 shadow-lg shadow-primary/25 transition-all cursor-pointer"
                size="lg"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    <span>Analisando e Otimizando...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-5 w-5" />
                    <span>Analisar e Otimizar Currículo</span>
                  </>
                )}
              </Button>

              {/* Botões Secundários de Exportação */}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  onClick={exportPdf}
                  disabled={!result || loading}
                  variant="secondary"
                  className="text-xs sm:text-sm h-10 font-medium shrink min-w-0"
                  size="default"
                  title="Abre a janela de exportação/impressão para salvar em PDF"
                >
                  <Download className="mr-1.5 h-4 w-4 shrink-0" />
                  <span className="truncate">Exportar PDF</span>
                </Button>
                <Button
                  onClick={exportDocx}
                  disabled={!result || loading}
                  variant="outline"
                  className="border-primary/40 text-primary hover:bg-primary/10 hover:text-primary text-xs sm:text-sm h-10 font-medium shrink min-w-0"
                  size="default"
                  title="Baixa um arquivo editável no Word (.doc/.docx) com todas as seções"
                >
                  <FileEdit className="mr-1.5 h-4 w-4 shrink-0" />
                  <span className="truncate">Baixar editável</span>
                </Button>
              </div>
            </div>
          </div>

          {/* RIGHT — Preview */}
          <div className="min-w-0">
            <div className="sticky top-6">
              <div className="mb-3 flex items-center justify-between no-print">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Preview do currículo
                </h2>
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
                {result ? (
                  <ResumeDocument ref={previewRef} profile={profile} result={result} />
                ) : (
                  <EmptyPreview />
                )}
              </div>
            </div>
          </div>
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

function MatchPanel({ result }: { result: OptimizedResume }) {
  const original = result.originalMatchScore ?? 0;
  const optimized = result.matchScore;
  const gain = Math.max(0, optimized - original);
  const alreadyOptimized = original === optimized && original > 0;

  return (
    <Card className="space-y-5 border-border/60 bg-card/60 p-5">
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground text-center">
          Impacto da Otimização IA
        </div>

        {alreadyOptimized ? (
          /* Currículo já está no nível máximo possível — exibe parabéns */
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/15 ring-2 ring-primary/40">
              <Trophy className="h-7 w-7 text-primary" />
            </div>
            <div className="text-center space-y-1">
              <p className="text-base font-bold text-primary">Parabéns! Currículo já otimizado 🎉</p>
              <p className="text-xs text-muted-foreground max-w-xs">
                Este currículo já está no nível máximo de correspondência possível para esta vaga
                com base nas suas experiências reais. Não há ganho adicional a obter.
              </p>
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

      <Section title="Palavras-chave encontradas" icon={<CheckCircle2 className="h-4 w-4" />}>
        <div className="flex flex-wrap gap-1.5">
          {result.matchedKeywords.length === 0 && (
            <span className="text-xs text-muted-foreground">Nenhuma detectada</span>
          )}
          {result.matchedKeywords.map((k) => (
            <Badge
              key={k}
              variant="secondary"
              className="bg-primary/15 text-primary ring-1 ring-primary/30"
            >
              {k}
            </Badge>
          ))}
        </div>
      </Section>

      <Section title="Palavras-chave ausentes" icon={<AlertCircle className="h-4 w-4" />}>
        <div className="flex flex-wrap gap-1.5">
          {result.missingKeywords.length === 0 && (
            <span className="text-xs text-muted-foreground">Nenhuma — cobertura total 🎉</span>
          )}
          {result.missingKeywords.map((k) => (
            <Badge key={k} variant="outline" className="border-destructive/40 text-destructive">
              {k}
            </Badge>
          ))}
        </div>
      </Section>

      {result.recommendations.length > 0 && (
        <Section title="Recomendações">
          <ul className="space-y-1.5 text-sm text-muted-foreground">
            {result.recommendations.map((r, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-primary">•</span>
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Card>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {icon}
        {title}
      </h4>
      {children}
    </div>
  );
}
