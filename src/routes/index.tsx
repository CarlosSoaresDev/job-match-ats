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
  Wand2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Toaster } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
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
  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [result, setResult] = useState<OptimizedResume | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("profile");
  const [importing, setImporting] = useState(false);
  const [allowCreativeAdaptation, setAllowCreativeAdaptation] = useState(false);
  const [showLinkedInInfo, setShowLinkedInInfo] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [showScoreTip, setShowScoreTip] = useState(false);
  const [correctionPrompt, setCorrectionPrompt] = useState("");
  const [correctionHistory, setCorrectionHistory] = useState<string[]>([]);
  const [correcting, setCorrecting] = useState(false);
  const [showCorrectionBox, setShowCorrectionBox] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const optimize = useServerFn(optimizeResume);
  const importPdf = useServerFn(importLinkedInPdf);

  const handleApplyCorrection = async () => {
    const trimmedPrompt = correctionPrompt.trim();
    if (!trimmedPrompt) {
      toast.error("Digite o que deseja corrigir antes de enviar.");
      return;
    }

    let updatedHistory = [...correctionHistory];
    if (!updatedHistory.includes(trimmedPrompt)) {
      updatedHistory.push(trimmedPrompt);
    }
    updatedHistory = updatedHistory.slice(-10);

    setCorrecting(true);
    toast.info("Reanalisando e aplicando correções...");
    try {
      const res = await optimize({
        data: {
          profile,
          jobTitle,
          jobDescription,
          allowCreativeAdaptation,
          correctionPrompt: trimmedPrompt,
          correctionHistory: updatedHistory,
          currentOptimized: result,
        },
      });
      setResult(res);
      setCorrectionHistory(updatedHistory);
      toast.success("Currículo corrigido e reanalisado com sucesso! 🎉");
      setCorrectionPrompt("");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erro desconhecido";
      toast.error("Falha ao reanalisar: " + msg);
    } finally {
      setCorrecting(false);
    }
  };

  const handlePdfImport = async (file: File) => {
    const validExtensions = [".pdf", ".doc", ".docx"];
    const validMimes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];

    const hasValidExt = validExtensions.some((ext) =>
      file.name.toLowerCase().endsWith(ext)
    );

    if (!hasValidExt && !validMimes.includes(file.type)) {
      toast.error("Envie um arquivo em formato PDF, DOC ou DOCX.");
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
      const fileBase64 = btoa(binary);
      const extracted = await importPdf({
        data: {
          fileBase64,
          pdfBase64: fileBase64,
          fileName: file.name,
          fileType: file.type,
        },
      });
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
      toast.error("Falha ao importar arquivo: " + msg);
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

      const rawTitle = localStorage.getItem("ats-resume-title-v1");
      if (rawTitle) setJobTitle(rawTitle);
      
      const rawJob = localStorage.getItem("ats-resume-job-v1");
      if (rawJob) setJobDescription(rawJob);
      
      const rawResult = localStorage.getItem("ats-resume-result-v1");
      if (rawResult) {
        const parsed = JSON.parse(rawResult);
        if (parsed && typeof parsed === "object" && typeof parsed.matchScore === "number") {
          setResult(parsed);
        }
      }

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

  // Salva automaticamente o título da vaga
  useEffect(() => {
    try {
      localStorage.setItem("ats-resume-title-v1", jobTitle);
    } catch {
      // ignore
    }
  }, [jobTitle]);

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

  const isFormValid = Boolean(
    profile?.name?.trim() &&
    profile?.email?.trim() &&
    jobDescription?.trim()?.length >= 10
  );

  const validate = (): string | null => {
    if (!profile.name.trim()) return "Informe seu nome.";
    if (!profile.email.trim()) return "Informe seu e-mail.";
    if (!profile.skills.trim()) return "Liste ao menos algumas competências.";
    const hasExp = profile.experiences.some(
      (e) => e.role.trim() && e.company.trim() && e.description.trim(),
    );
    if (!hasExp) return "Adicione pelo menos uma experiência completa.";
    if (jobDescription.trim().length < 10)
      return "Cole a descrição da vaga.";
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
    setCorrectionHistory([]);
    try {
      const output = await optimize({ data: { profile, jobTitle, jobDescription, allowCreativeAdaptation } });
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
    
    // Metadados solicitados
    const metaTitle = jobTitle ? jobTitle.trim() : (profile.experiences[0]?.role || "Currículo");
    const metaCreator = profile.name ? profile.name.trim() : "";
    const metaKeywords = result ? result.prioritizedSkills.join(", ") : profile.skills;
    const metaDescription = result?.optimizedSummary
      ? result.optimizedSummary.split(".")[0] + "."
      : profile.summary;
    const metaCategory = "curriculo";

    // Formata o nome limpo para o arquivo salvo: "curriculo_nome_sobrenome"
    const rawName = profile?.name ? profile.name.trim() : "";
    const formattedName = rawName
      ? `curriculo_${rawName.toLowerCase().replace(/\s+/g, "_")}`
      : "curriculo";

    // Injeta o nome do arquivo padrão para a caixa "Salvar como PDF" do navegador
    document.title = formattedName;

    // Helper para criar ou atualizar tag meta
    const setMetaTag = (name: string, content: string) => {
      let element = document.querySelector(`meta[name="${name}"]`);
      if (!element) {
        element = document.createElement("meta");
        element.setAttribute("name", name);
        document.head.appendChild(element);
      }
      element.setAttribute("content", content);
    };

    setMetaTag("author", metaCreator);
    setMetaTag("creator", metaCreator);
    setMetaTag("keywords", metaKeywords);
    setMetaTag("description", metaDescription);
    setMetaTag("category", metaCategory);

    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 1000);
  };

  const exportDocx = async () => {
    if (!profile || !result) {
      toast.error("Nada para exportar ainda.");
      return;
    }

    const {
      Document,
      Packer,
      Paragraph,
      TextRun,
      HeadingLevel,
      AlignmentType,
      BorderStyle,
      ExternalHyperlink,
    } = await import("docx");

    const ensureUrl = (url: string) => {
      if (!url) return "";
      const trimmed = url.trim();
      return trimmed.startsWith("http://") || trimmed.startsWith("https://")
        ? trimmed
        : `https://${trimmed}`;
    };

    const rawName = profile?.name ? profile.name.trim() : "";
    const fileName = rawName
      ? `curriculo_${rawName.toLowerCase().replace(/\s+/g, "_")}.docx`
      : "curriculo.docx";

    // Metadados solicitados gravados no cabeçalho binário nativo OpenXML (docProps/core.xml)
    const metaTitle = jobTitle ? jobTitle.trim() : (profile.experiences[0]?.role || "Currículo");
    const metaCreator = profile.name ? profile.name.trim() : "";
    const metaKeywords = result.prioritizedSkills.join(", ");
    const metaDescription = result.optimizedSummary
      ? result.optimizedSummary.split(".")[0] + "."
      : profile.summary;
    const metaCategory = "curriculo";

    const contactParts = [profile.location, profile.phone, profile.email]
      .filter(Boolean)
      .join("   •   ");

    const sectionTitleStyle = {
      border: {
        bottom: { color: "111827", space: 6, style: BorderStyle.SINGLE, size: 12 },
      },
      spacing: { before: 400, after: 160 }, // 20pt antes, 8pt depois
    };

    const children: any[] = [];

    // Nome
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: profile.name || "Seu Nome",
            bold: true,
            size: 44, // 22pt
            color: "111827",
            font: "Arial",
          }),
        ],
      })
    );

    // Contatos e Links
    if (contactParts) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { after: 60 },
          children: [
            new TextRun({
              text: contactParts,
              size: 21, // 10.5pt
              color: "374151",
              font: "Arial",
            }),
          ],
        })
      );
    }
    if (profile.linkedin || profile.portfolio) {
      const linkRuns: any[] = [];

      if (profile.linkedin) {
        linkRuns.push(
          new ExternalHyperlink({
            link: ensureUrl(profile.linkedin),
            children: [
              new TextRun({
                text: profile.linkedin,
                size: 21,
                color: "1D4ED8", // Azul para indicar link clicável
                underline: { type: "single" },
                font: "Arial",
              }),
            ],
          })
        );
      }

      if (profile.linkedin && profile.portfolio) {
        linkRuns.push(
          new TextRun({
            text: "   •   ",
            size: 21,
            color: "374151",
            font: "Arial",
          })
        );
      }

      if (profile.portfolio) {
        linkRuns.push(
          new ExternalHyperlink({
            link: ensureUrl(profile.portfolio),
            children: [
              new TextRun({
                text: profile.portfolio,
                size: 21,
                color: "1D4ED8",
                underline: { type: "single" },
                font: "Arial",
              }),
            ],
          })
        );
      }

      children.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { after: 240 },
          children: linkRuns,
        })
      );
    }

    // Resumo Profissional
    if (result.optimizedSummary) {
      children.push(
        new Paragraph({
          ...sectionTitleStyle,
          children: [
            new TextRun({
              text: "RESUMO PROFISSIONAL",
              bold: true,
              size: 24, // 12pt
              color: "111827",
              font: "Arial",
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { before: 100, after: 240, line: 320 }, // line: 320 = 1.33x altura da linha
          children: [
            new TextRun({
              text: result.optimizedSummary,
              size: 21, // 10.5pt
              color: "374151",
              font: "Arial",
            }),
          ],
        })
      );
    }

    // Experiência Profissional
    if (result.optimizedExperiences.length > 0) {
      children.push(
        new Paragraph({
          ...sectionTitleStyle,
          children: [
            new TextRun({
              text: "EXPERIÊNCIA PROFISSIONAL",
              bold: true,
              size: 24, // 12pt
              color: "111827",
              font: "Arial",
            }),
          ],
        })
      );

      for (const exp of result.optimizedExperiences) {
        // Cargo e Empresa
        children.push(
          new Paragraph({
            spacing: { before: 240, after: 60 },
            children: [
              new TextRun({
                text: `${exp.role}${exp.company ? ` — ${exp.company}` : ""}`,
                bold: true,
                size: 23, // 11.5pt
                color: "111827",
                font: "Arial",
              }),
            ],
          })
        );

        // Período
        if (exp.period) {
          children.push(
            new Paragraph({
              spacing: { after: 120 },
              children: [
                new TextRun({
                  text: exp.period,
                  italics: true,
                  size: 20, // 10pt
                  color: "4B5563",
                  font: "Arial",
                }),
              ],
            })
          );
        }

        // Bullets
        for (const bullet of exp.bullets) {
          children.push(
            new Paragraph({
              bullet: { level: 0 },
              alignment: AlignmentType.JUSTIFIED,
              spacing: { before: 40, after: 160, line: 320 },
              children: [
                new TextRun({
                  text: bullet,
                  size: 21, // 10.5pt
                  color: "1F2937",
                  font: "Arial",
                }),
              ],
            })
          );
        }
      }
    }

    // Formação Acadêmica
    if (profile.education) {
      children.push(
        new Paragraph({
          ...sectionTitleStyle,
          children: [
            new TextRun({
              text: "FORMAÇÃO ACADÊMICA",
              bold: true,
              size: 24,
              color: "111827",
              font: "Arial",
            }),
          ],
        })
      );
      for (const line of profile.education.split("\n").filter((l) => l.trim())) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { before: 60, after: 160, line: 320 },
            children: [
              new TextRun({
                text: line,
                size: 21,
                color: "374151",
                font: "Arial",
              }),
            ],
          })
        );
      }
    }

    // Certificações
    if (profile.certifications) {
      children.push(
        new Paragraph({
          ...sectionTitleStyle,
          children: [
            new TextRun({
              text: "CERTIFICAÇÕES",
              bold: true,
              size: 24,
              color: "111827",
              font: "Arial",
            }),
          ],
        })
      );
      for (const line of profile.certifications.split("\n").filter((l) => l.trim())) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { before: 60, after: 160, line: 320 },
            children: [
              new TextRun({
                text: line,
                size: 21,
                color: "374151",
                font: "Arial",
              }),
            ],
          })
        );
      }
    }

    // Competências
    if (result.prioritizedSkills.length > 0) {
      children.push(
        new Paragraph({
          ...sectionTitleStyle,
          children: [
            new TextRun({
              text: "COMPETÊNCIAS",
              bold: true,
              size: 24,
              color: "111827",
              font: "Arial",
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { before: 80, after: 200, line: 320 },
          children: [
            new TextRun({
              text: result.prioritizedSkills.join(" • "),
              size: 21,
              color: "374151",
              font: "Arial",
            }),
          ],
        })
      );
    }

    // Cria o documento binário nativo .docx com os metadados exatamente nos campos do OpenXML
    const doc = new Document({
      title: metaTitle,
      creator: metaCreator,
      description: metaDescription,
      keywords: metaKeywords,
      category: metaCategory,
      sections: [
        {
          properties: {
            page: {
              margin: {
                top: 1134, // ~20mm
                right: 1020, // ~18mm
                bottom: 1134,
                left: 1020,
              },
            },
          },
          children,
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Download do arquivo editável (.docx) com metadados concluído!");
  };



  return (
    <div className="min-h-screen bg-background text-foreground">
      <Toaster theme="dark" richColors />
      
      {/* Input oculto para importação de currículos (PDF, DOC e DOCX) */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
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
                  <li>1. Preencha seus dados na aba Perfil (ou importe seu currículo em PDF, DOC ou DOCX)</li>
                  <li>2. Cole a descrição da vaga na aba Vaga</li>
                  <li>3. Clique no botão "Analisar e Otimizar Currículo"</li>
                  <li>4. Veja o resultado do match, exporte em PDF ou baixe o arquivo editável (.docx)</li>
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
                        <span className="text-sm font-semibold text-foreground">Importar Currículo (PDF, DOC, DOCX)</span>
                        
                        {/* Ícone de informação (i) com popover ao passar o mouse ou clicar */}
                        <div className="relative inline-block">
                          <button
                            type="button"
                            onClick={() => setShowLinkedInInfo(!showLinkedInInfo)}
                            onMouseEnter={() => setShowLinkedInInfo(true)}
                            onMouseLeave={() => setShowLinkedInInfo(false)}
                            className="text-muted-foreground hover:text-primary transition-colors p-0.5 rounded-full inline-flex items-center justify-center cursor-pointer"
                            aria-label="Informações sobre a importação de currículos"
                          >
                            <Info className="h-4 w-4" />
                          </button>

                          {showLinkedInInfo && (
                            <div className="absolute left-0 top-full mt-2 z-50 w-80 rounded-lg border border-border/80 bg-popover p-3.5 text-xs text-popover-foreground shadow-xl space-y-2 animate-in fade-in-0 zoom-in-95">
                              <div>
                                <p className="font-semibold text-primary mb-1">💡 Importação de Currículos:</p>
                                <p className="text-muted-foreground leading-relaxed">
                                  Você pode importar currículos nos formatos <strong>PDF, DOC ou DOCX</strong> (incluindo versões editadas baixadas anteriormente) ou o perfil exportado do <strong>LinkedIn</strong>.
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
                                ⚠️ <strong>Atenção:</strong> Sempre revise os dados preenchidos após a importação para garantir total fidelidade.
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        Suporta arquivos em PDF, DOC, DOCX ou do LinkedIn. Revise após importar.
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
                        Importar Arquivo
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
                  <div className="space-y-2">
                    <Label htmlFor="job-title" className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                      Cargo da Vaga
                    </Label>
                    <Input
                      id="job-title"
                      placeholder="Ex: Desenvolvedor Full Stack, Analista de Sistemas..."
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      className="bg-background/50"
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
                  <Textarea
                    rows={16}
                    placeholder="Cole aqui a descrição completa da vaga (obrigatório)..."
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    className="font-mono text-sm"
                  />
                  <div className="text-xs text-muted-foreground flex items-center justify-between">
                    <span>{jobDescription.length.toLocaleString("pt-BR")} caracteres</span>
                    {!jobDescription.trim() && (
                      <span className="text-destructive font-medium">Campo obrigatório</span>
                    )}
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
                disabled={loading || !isFormValid}
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed text-base font-semibold h-12 shadow-lg shadow-primary/25 transition-all cursor-pointer"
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

              {!isFormValid && !loading && (
                <p className="text-center text-xs text-destructive/90 font-medium">
                  {!jobDescription.trim()
                    ? "Cole a Descrição da Vaga na aba Vaga para habilitar a análise."
                    : "Preencha seu Nome e E-mail no Perfil para analisar."}
                </p>
              )}

              {/* Botões Secundários de Exportação */}
              <div className="grid grid-cols-2 gap-2 pt-1">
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
                {result ? (
                  <ResumeDocument ref={previewRef} profile={profile} result={result} />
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
                      {result?.explanation && (
                        <div className="p-2.5 rounded-md bg-muted/60 border border-border/40 space-y-1">
                          <p className="text-[11px] font-semibold text-foreground flex items-center gap-1.5">
                            💬 <span>Resposta da IA:</span>
                          </p>
                          <p className="text-[11px] text-muted-foreground whitespace-pre-line leading-relaxed">
                            {result.explanation}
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
                              handleApplyCorrection();
                            }
                          }}
                          placeholder="Instrução de correção para a IA..."
                          maxLength={300}
                          className="text-xs h-9 bg-background/60 border-border/60"
                          disabled={correcting}
                        />
                        <Button
                          type="button"
                          onClick={handleApplyCorrection}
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
  const [showDetails, setShowDetails] = useState(false);
  const [showScoreTip, setShowScoreTip] = useState(false);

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
                        🚀 <strong>Última alternativa:</strong> Ative a opção <em>"Permitir que a IA minta no seu currículo"</em> para gerar correspondências automáticas sem restrições.
                      </p>
                      <p className="text-amber-500 font-medium text-[10.5px]">
                        ⚠️ <strong>Risco:</strong> Pode adicionar competências não possuídas. Garanta que conseguirá sustentá-las na entrevista!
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

      <Section title="Palavras-chave encontradas" icon={<CheckCircle2 className="h-4 w-4 text-emerald-500" />}>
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

      <Section title="Palavras-chave ausentes" icon={<AlertCircle className="h-4 w-4 text-destructive" />}>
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

      {/* Análise Semântica retrátil: Mais detalhes */}
      {result.semanticAnalysis && (
        <div className="rounded-xl border border-border/60 bg-background/20 overflow-hidden">
          <Button
            variant="ghost"
            onClick={() => setShowDetails(!showDetails)}
            className="w-full flex items-center justify-between p-3.5 text-xs font-semibold text-foreground hover:bg-card/40"
          >
            <span className="flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              Mais detalhes (Alinhamento Semântico e Diferenciais)
            </span>
            {showDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>

          {showDetails && (
            <div className="p-3.5 pt-0 space-y-2.5 border-t border-border/40 text-xs text-muted-foreground">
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
