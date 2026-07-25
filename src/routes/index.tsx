import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Sparkles,
  Download,
  Save,
  FileText,
  Target,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Linkedin,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Toaster } from "@/components/ui/sonner";

import { ProfileForm } from "@/components/ProfileForm";
import { ResumeDocument } from "@/components/ResumeDocument";
import { EMPTY_PROFILE, type Profile, type OptimizedResume } from "@/lib/resume-types";
import { optimizeResume, importLinkedInPdf } from "@/lib/resume.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ATS Resume Builder — Currículos otimizados por IA" },
      {
        name: "description",
        content:
          "Gere currículos ATS-friendly em segundos. Cole uma vaga, insira sua experiência real e receba um currículo otimizado para aprovação automática.",
      },
      { property: "og:title", content: "ATS Resume Builder — Currículos otimizados por IA" },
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

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setProfile(JSON.parse(raw));
    } catch {
      // ignore
    }
  }, []);

  const saveProfile = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      toast.success("Perfil salvo no navegador");
    } catch {
      toast.error("Não foi possível salvar");
    }
  };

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
      const output = await optimize({ data: { profile, jobDescription } });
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

  const exportPdf = async () => {
    if (!previewRef.current) {
      toast.error("Nada para exportar ainda.");
      return;
    }
    try {
      const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
        import("jspdf"),
        import("html2canvas"),
      ]);
      const el = previewRef.current;
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
      });
      const img = canvas.toDataURL("image/jpeg", 0.98);
      const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const imgH = (canvas.height * pageW) / canvas.width;
      let heightLeft = imgH;
      let position = 0;
      pdf.addImage(img, "JPEG", 0, position, pageW, imgH);
      heightLeft -= pageH;
      while (heightLeft > 0) {
        position = heightLeft - imgH;
        pdf.addPage();
        pdf.addImage(img, "JPEG", 0, position, pageW, imgH);
        heightLeft -= pageH;
      }
      const filename = `${profile.name || "curriculo"}-ATS.pdf`.replace(/\s+/g, "_");
      pdf.save(filename);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast.error("Falha ao exportar PDF: " + msg);
      console.error("PDF export error:", e);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Toaster theme="dark" richColors />
      <header className="border-b border-border/60 bg-card/40 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/30">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold tracking-tight">
                ATS Resume Builder
              </h1>
              <p className="hidden text-xs text-muted-foreground sm:block">
                Currículos otimizados para sistemas de triagem automática
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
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
            <Button
              size="sm"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="border-primary/40 text-primary hover:bg-primary/10 hover:text-primary"
            >
              {importing ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Linkedin className="mr-1 h-4 w-4" />
              )}
              <span className="hidden sm:inline">
                {importing ? "Importando..." : "Importar LinkedIn PDF"}
              </span>
            </Button>
            <Button size="sm" variant="secondary" onClick={saveProfile}>
              <Save className="mr-1 h-4 w-4" /> <span className="hidden sm:inline">Salvar</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* LEFT — Inputs */}
          <div className="min-w-0">
            <Tabs value={tab} onValueChange={setTab} className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="profile">1. Perfil</TabsTrigger>
                <TabsTrigger value="job">2. Vaga</TabsTrigger>
                <TabsTrigger value="result" disabled={!result}>
                  3. Resultado
                </TabsTrigger>
              </TabsList>

              <TabsContent value="profile" className="mt-4">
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

            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <Button
                onClick={analyze}
                disabled={loading}
                className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
                size="lg"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Analisando...
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-4 w-4" />
                    Analisar e Otimizar Currículo
                  </>
                )}
              </Button>
              <Button
                onClick={exportPdf}
                disabled={!result}
                variant="secondary"
                size="lg"
                className="sm:w-auto"
              >
                <Download className="mr-2 h-4 w-4" />
                Exportar PDF
              </Button>
            </div>
          </div>

          {/* RIGHT — Preview */}
          <div className="min-w-0">
            <div className="sticky top-6">
              <div className="mb-3 flex items-center justify-between">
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
              <div className="max-h-[calc(100vh-10rem)] overflow-auto rounded-lg border border-border/60 bg-muted/40 p-4 shadow-inner">
                {result ? (
                  <ResumeDocument ref={previewRef} profile={profile} result={result} />
                ) : (
                  <EmptyPreview />
                )}
              </div>
            </div>
          </div>
        </div>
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
  return (
    <Card className="space-y-5 border-border/60 bg-card/60 p-5">
      <div>
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Pontuação ATS
          </span>
          <span className="text-3xl font-bold text-primary">{result.matchScore}%</span>
        </div>
        <Progress value={result.matchScore} className="mt-2 h-2" />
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
