import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus, Trash2, Info, GripVertical, Sparkles, Loader2, Undo2 } from "lucide-react";
import type { Profile, Education, Certification, Language } from "@/lib/resume-types";
import { polishFieldWithAi } from "@/lib/resume.functions";

import { exportDocx, exportPdf } from "@/lib/export.utils";
import { Download, FileText } from "lucide-react";

interface Props {
  profile: Profile;
  onChange: (p: Profile) => void;
}

export function ProfileForm({ profile, onChange }: Props) {
  const [showLocationInfo, setShowLocationInfo] = useState(false);

  const handleExportBaseDocx = async () => {
    await exportDocx(profile, "Currículo Base Completo", null);
  };

  const handleExportBasePdf = () => {
    // Cria um iframe oculto isolado para realizar a impressão sem reutilizar regras de preview do app
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";

    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) return;

    const rawName = profile.name || "Seu Nome";

    const contactLine = [profile.location, profile.phone, profile.email].filter(Boolean).join(" • ");
    const linksLine = [profile.linkedin, profile.portfolio].filter(Boolean).join(" • ");

    let experiencesHtml = "";
    if (Array.isArray(profile.experiences) && profile.experiences.length > 0) {
      experiencesHtml = `
        <h2 style="font-size: 12pt; font-weight: 700; text-transform: uppercase; border-bottom: 1.5px solid #111827; padding-bottom: 4px; margin: 20px 0 10px;">Experiência Profissional</h2>
        ${profile.experiences
          .map((exp) => {
            const bullets = (exp.description || "")
              .split("\n")
              .map((b) => b.replace(/^[\s•*-]+/, "").replace(/^[.\s]+/, "").trim())
              .filter(Boolean)
              .map((b) => `<li style="margin-bottom: 3px;">${b}</li>`)
              .join("");

            return `
              <div style="margin-bottom: 12px;">
                <h3 style="font-size: 11.5pt; font-weight: 700; margin: 10px 0 2px;">${exp.role}${exp.company ? ` — ${exp.company}` : ""}</h3>
                ${exp.period ? `<p style="margin: 0 0 4px; font-style: italic; font-size: 10pt; color: #4b5563;">${exp.period}</p>` : ""}
                ${bullets ? `<ul style="margin: 4px 0 0; padding-left: 18px; list-style: disc;">${bullets}</ul>` : ""}
              </div>
            `;
          })
          .join("")}
      `;
    }

    let educationHtml = "";
    if ((Array.isArray(profile.education) && profile.education.length > 0) || (typeof profile.education === "string" && profile.education.trim())) {
      let eduItems = "";
      if (Array.isArray(profile.education)) {
        eduItems = profile.education
          .map((edu) => {
            const title = [edu.degree, edu.fieldOfStudy].filter(Boolean).join(", ");
            const header = [title, edu.institution].filter(Boolean).join(" — ");
            return `
              <div style="margin-bottom: 6px;">
                <p style="margin: 0; font-weight: bold;">${header || "Formação"}</p>
                ${edu.period ? `<p style="margin: 0; font-style: italic; font-size: 10pt; color: #4b5563;">${edu.period}</p>` : ""}
              </div>
            `;
          })
          .join("");
      } else {
        eduItems = profile.education
          .split("\n")
          .filter(Boolean)
          .map((l) => `<p style="margin: 2px 0;">${l}</p>`)
          .join("");
      }

      educationHtml = `
        <h2 style="font-size: 12pt; font-weight: 700; text-transform: uppercase; border-bottom: 1.5px solid #111827; padding-bottom: 4px; margin: 20px 0 10px;">Formação Acadêmica</h2>
        ${eduItems}
      `;
    }

    let certsHtml = "";
    const certsList = Array.isArray(profile.certifications)
      ? profile.certifications
      : typeof profile.certifications === "string" && profile.certifications.trim()
      ? profile.certifications.split("\n").map((line) => ({ name: line.trim(), issuer: "", issueDate: "", description: "" }))
      : [];

    const validCerts = certsList.filter((c) => (c.name && c.name.trim()) || (c.description && c.description.trim()));
    if (validCerts.length > 0) {
      certsHtml = `
        <h2 style="font-size: 12pt; font-weight: 700; text-transform: uppercase; border-bottom: 1.5px solid #111827; padding-bottom: 4px; margin: 20px 0 10px;">Certificações</h2>
        ${validCerts
          .map((cert) => {
            const restParts = [cert.issuer, cert.workload].filter(Boolean).join(" — ");
            const restWithDate = [restParts, cert.issueDate ? `(${cert.issueDate})` : ""].filter(Boolean).join(" ");
            return `
              <div style="margin-bottom: 4px;">
                <p style="margin: 0;">
                  <span style="font-weight: bold;">${cert.name || "Certificação"}</span>
                  ${restWithDate ? ` — ${restWithDate}` : ""}
                </p>
                ${cert.description ? `<p style="margin: 1px 0 0 0; font-size: 10pt; color: #4b5563;">${cert.description}</p>` : ""}
              </div>
            `;
          })
          .join("")}
      `;
    }

    let langsHtml = "";
    if (Array.isArray(profile.languages) && profile.languages.filter((l) => l.language || l.level).length > 0) {
      langsHtml = `
        <h2 style="font-size: 12pt; font-weight: 700; text-transform: uppercase; border-bottom: 1.5px solid #111827; padding-bottom: 4px; margin: 20px 0 10px;">Idiomas</h2>
        ${profile.languages
          .filter((l) => l.language || l.level)
          .map((l) => `<p style="margin: 2px 0;">${[l.language, l.level].filter(Boolean).join(" — ")}</p>`)
          .join("")}
      `;
    }

    let skillsHtml = "";
    if (profile.skills && profile.skills.trim()) {
      skillsHtml = `
        <h2 style="font-size: 12pt; font-weight: 700; text-transform: uppercase; border-bottom: 1.5px solid #111827; padding-bottom: 4px; margin: 20px 0 10px;">Competências</h2>
        <p style="margin: 0;">${profile.skills.split(/,\s*|\n/).filter(Boolean).join(" • ")}</p>
      `;
    }

    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>curriculo_${rawName.toLowerCase().replace(/\s+/g, "_")}</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 1.2cm 1.5cm;
            }
            body {
              font-family: "Helvetica", "Arial", "Inter", sans-serif;
              font-size: 11pt;
              line-height: 1.45;
              color: #111827;
              background: #ffffff;
              margin: 0;
              padding: 0;
            }
            h1 {
              font-size: 22pt;
              font-weight: 700;
              margin: 0 0 4px;
              letter-spacing: -0.01em;
            }
            p {
              color: #374151;
              font-size: 10.5pt;
              margin: 0 0 4px;
            }
            h2, h3, div, p, ul, li {
              page-break-inside: avoid;
              break-inside: avoid;
            }
          </style>
        </head>
        <body>
          <h1>${rawName}</h1>
          ${contactLine ? `<p style="margin-bottom: 4px;">${contactLine}</p>` : ""}
          ${linksLine ? `<p style="margin-bottom: 12px; color: #1d4ed8;">${linksLine}</p>` : ""}
          ${profile.summary ? `<h2 style="font-size: 12pt; font-weight: 700; text-transform: uppercase; border-bottom: 1.5px solid #111827; padding-bottom: 4px; margin: 20px 0 10px;">Resumo Profissional</h2><p>${profile.summary}</p>` : ""}
          ${experiencesHtml}
          ${educationHtml}
          ${certsHtml}
          ${langsHtml}
          ${skillsHtml}
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 2000);
    }, 300);
  };

  // Garante que education e certifications sejam arrays para edição estruturada
  const educationsList: Education[] = Array.isArray(profile.education)
    ? profile.education
    : typeof profile.education === "string" && profile.education.trim()
    ? profile.education.split("\n").map((line) => ({
        institution: "",
        degree: line,
        fieldOfStudy: "",
        period: "",
      }))
    : [{ institution: "", degree: "", fieldOfStudy: "", period: "" }];

  const certificationsList: Certification[] = Array.isArray(profile.certifications)
    ? profile.certifications
    : typeof profile.certifications === "string" && profile.certifications.trim()
    ? profile.certifications.split("\n").map((line) => ({
        name: line,
        issuer: "",
        issueDate: "",
        description: "",
        workload: "",
      }))
    : [];

  const languagesList: Language[] = Array.isArray(profile.languages) ? profile.languages : [];

  const update = <K extends keyof Profile>(k: K, v: Profile[K]) =>
    onChange({ ...profile, [k]: v });



  const updateExp = (i: number, patch: Partial<Profile["experiences"][number]>) => {
    const experiences = profile.experiences.map((e, idx) =>
      idx === i ? { ...e, ...patch } : e,
    );
    onChange({ ...profile, experiences });
  };

  const updateEdu = (i: number, patch: Partial<Education>) => {
    const education = educationsList.map((e, idx) =>
      idx === i ? { ...e, ...patch } : e,
    );
    onChange({ ...profile, education });
  };

  const updateCert = (i: number, patch: Partial<Certification>) => {
    const certifications = certificationsList.map((c, idx) =>
      idx === i ? { ...c, ...patch } : c,
    );
    onChange({ ...profile, certifications });
  };

  const updateLang = (i: number, patch: Partial<Language>) => {
    const languages = languagesList.map((l, idx) =>
      idx === i ? { ...l, ...patch } : l,
    );
    onChange({ ...profile, languages });
  };



  const [draggedExpIndex, setDraggedExpIndex] = useState<number | null>(null);
  const [dragOverExpIndex, setDragOverExpIndex] = useState<number | null>(null);

  const [draggedEduIndex, setDraggedEduIndex] = useState<number | null>(null);
  const [dragOverEduIndex, setDragOverEduIndex] = useState<number | null>(null);

  const [draggedCertIndex, setDraggedCertIndex] = useState<number | null>(null);
  const [dragOverCertIndex, setDragOverCertIndex] = useState<number | null>(null);

  const [draggedLangIndex, setDraggedLangIndex] = useState<number | null>(null);
  const [dragOverLangIndex, setDragOverLangIndex] = useState<number | null>(null);

  const polishFn = useServerFn(polishFieldWithAi);
  const [polishingField, setPolishingField] = useState<string | null>(null);
  const [originalHistory, setOriginalHistory] = useState<Record<string, string>>({});

  const handlePolishField = async (
    fieldType: "summary" | "experience" | "certification" | "skills",
    currentText: string,
    fieldId: string,
    context?: any
  ) => {
    if (!currentText.trim() && fieldType !== "summary" && fieldType !== "skills") {
      toast.error("Preencha o campo antes de solicitar a melhoria com IA.");
      return;
    }

    // Salva o texto original APENAS na primeira vez — cliques subsequentes
    // não sobrescrevem o original real, garantindo que "Desfazer IA" sempre
    // restaure o texto verdadeiramente original.
    setOriginalHistory((prev) => {
      if (prev[fieldId] !== undefined) return prev;
      return { ...prev, [fieldId]: currentText };
    });

    setPolishingField(fieldId);
    toast.info(fieldType === "skills" ? "Extraindo competências reais do perfil com IA..." : "Polindo e aprimorando o texto com IA...");

    try {
      const res = await polishFn({
        data: {
          fieldType,
          currentText,
          context: fieldType === "summary" || fieldType === "skills" ? { fullProfile: profile } : context,
        },
      });

      if (res?.polishedText) {
        if (fieldType === "summary") {
          update("summary", res.polishedText);
        } else if (fieldType === "skills") {
          update("skills", res.polishedText);
        } else if (fieldType === "experience" && typeof context?.index === "number") {
          updateExp(context.index, { description: res.polishedText });
        } else if (fieldType === "certification" && typeof context?.index === "number") {
          updateCert(context.index, { description: res.polishedText });
        }
        toast.success(fieldType === "skills" ? "Competências extraídas com sucesso pela IA! ✨" : "Texto aprimorado com sucesso pela IA! ✨");
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erro ao comunicar com a IA.";
      toast.error("Falha ao polir texto: " + msg);
    } finally {
      setPolishingField(null);
    }
  };

  const handleUndoField = (
    fieldType: "summary" | "experience" | "certification" | "skills",
    fieldId: string,
    context?: any
  ) => {
    const previousText = originalHistory[fieldId];
    if (previousText === undefined) return;

    if (fieldType === "summary") {
      update("summary", previousText);
    } else if (fieldType === "skills") {
      update("skills", previousText);
    } else if (fieldType === "experience" && typeof context?.index === "number") {
      updateExp(context.index, { description: previousText });
    } else if (fieldType === "certification" && typeof context?.index === "number") {
      updateCert(context.index, { description: previousText });
    }

    // Remove do histórico para desabilitar o botão desfazer
    setOriginalHistory((prev) => {
      const next = { ...prev };
      delete next[fieldId];
      return next;
    });

    toast.info("Texto original restaurado.");
  };

  const reorderList = <T,>(list: T[], from: number, to: number): T[] => {
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
    const result = [...list];
    const [removed] = result.splice(from, 1);
    result.splice(to, 0, removed);
    return result;
  };

  const isProfileEmpty = !Boolean(
    profile.name?.trim() ||
    profile.email?.trim() ||
    profile.summary?.trim() ||
    profile.skills?.trim() ||
    profile.experiences?.some((e) => e.role?.trim() || e.company?.trim() || e.description?.trim())
  );

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Dados pessoais
          </h3>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProfileEmpty}
              onClick={handleExportBasePdf}
              className="h-7 px-2.5 text-[11px] font-medium gap-1.5 border-border/60 hover:bg-secondary cursor-pointer text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              title="Exporta em PDF a versão completa do seu perfil base com todas as experiências e dados cadastrados (ideal para cadastro em bancos de talentos ATS)"
            >
              <FileText className="h-3.5 w-3.5 text-primary" />
              <span>Exportar Perfil Base (.pdf)</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProfileEmpty}
              onClick={handleExportBaseDocx}
              className="h-7 px-2.5 text-[11px] font-medium gap-1.5 border-border/60 hover:bg-secondary cursor-pointer text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              title="Exporta em Word (.docx) a versão completa do seu perfil base com todos os metadados e dados cadastrados"
            >
              <Download className="h-3.5 w-3.5 text-primary" />
              <span>Exportar Perfil Base (.docx)</span>
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Nome completo *">
            <Input
              placeholder="Ex.: Seu nome"
              value={profile.name}
              onChange={(e) => update("name", e.target.value)}
            />
          </Field>
          
          <div className="space-y-1.5">
            <div className="flex items-center justify-between relative">
              <div className="flex items-center gap-1.5">
                <Label className="text-xs font-medium text-muted-foreground">Localização</Label>
                
                {/* Ícone i de informação com tooltip/popover */}
                <div className="relative inline-block">
                  <button
                    type="button"
                    onClick={() => setShowLocationInfo(!showLocationInfo)}
                    onMouseEnter={() => setShowLocationInfo(true)}
                    onMouseLeave={() => setShowLocationInfo(false)}
                    className="text-muted-foreground hover:text-primary transition-colors p-0.5 rounded-full inline-flex items-center justify-center cursor-pointer"
                    aria-label="Informações sobre o campo de localização"
                  >
                    <Info className="h-3.5 w-3.5" />
                  </button>

                  {showLocationInfo && (
                    <div className="absolute left-0 top-6 z-50 w-64 rounded-md border border-primary/20 bg-popover p-2.5 text-[11px] leading-snug text-popover-foreground shadow-xl animate-in fade-in-0 zoom-in-95">
                      <p className="font-semibold text-primary mb-1">Dica de Privacidade:</p>
                      Não informe seu endereço completo como rua, número ou complemento. Informe apenas <strong>Bairro, Cidade e Estado</strong> (ex: <em>Bairro, Cidade - UF</em> ou <em>São Paulo, SP</em>).
                    </div>
                  )}
                </div>
              </div>
            </div>
            <Input
              placeholder="Ex: Pinheiros, São Paulo - SP"
              value={profile.location}
              onChange={(e) => update("location", e.target.value)}
            />
          </div>

          <Field label="E-mail *">
            <Input
              type="email"
              placeholder="Ex.: seu.nome@email.com"
              value={profile.email}
              onChange={(e) => update("email", e.target.value)}
            />
          </Field>
          <Field label="Telefone">
            <Input
              placeholder="Ex.: (11) 98765-4321"
              value={profile.phone}
              onChange={(e) => update("phone", e.target.value)}
            />
          </Field>
          <Field label="LinkedIn">
            <Input
              placeholder="linkedin.com/in/seu-nome"
              value={profile.linkedin}
              onChange={(e) => update("linkedin", e.target.value)}
            />
          </Field>
          <Field label="GitHub / Portfólio">
            <Input
              placeholder="github.com/seu-nome"
              value={profile.portfolio}
              onChange={(e) => update("portfolio", e.target.value)}
            />
          </Field>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium text-muted-foreground">Resumo profissional</Label>
            <div className="flex items-center gap-1.5">
              {originalHistory["summary"] !== undefined && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleUndoField("summary", "summary")}
                  className="h-7 px-2 text-[11px] font-medium gap-1 border-border/60 hover:bg-background/80 cursor-pointer"
                  title="Restaurar o texto original do resumo profissional antes do polimento com IA"
                >
                  <Undo2 className="h-3 w-3 text-muted-foreground" />
                  <span>Desfazer IA</span>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={polishingField === "summary" || !profile.summary?.trim()}
                onClick={() => handlePolishField("summary", profile.summary, "summary")}
                className="h-7 px-2 text-[11px] font-medium gap-1 text-primary border-primary/30 hover:bg-primary/10 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                title="Gera um resumo profissional polido usando todo o histórico do seu perfil com IA"
              >
                {polishingField === "summary" ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin text-primary" />
                    <span>Polindo...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3 w-3 text-primary" />
                    <span>Melhorar com IA</span>
                  </>
                )}
              </Button>
            </div>
          </div>
          <div className="relative">
            <Textarea
              rows={3}
              placeholder="Breve descrição do seu perfil (clique em 'Melhorar com IA' para polir)."
              value={profile.summary}
              maxLength={2000}
              className={`pb-6 transition-colors ${(profile.summary || "").length >= 2000 ? "border-destructive focus-visible:ring-destructive" : ""}`}
              onChange={(e) => update("summary", e.target.value)}
            />
            <span className={`absolute bottom-2 left-3 text-[10px] font-mono pointer-events-none transition-colors ${(profile.summary || "").length >= 2000 ? "text-destructive font-semibold" : "text-muted-foreground/60"}`}>
              {(profile.summary || "").length}/2000{(profile.summary || "").length >= 2000 ? " (limite máximo atingido)" : ""}
            </span>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Experiências
          </h3>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              onChange({
                ...profile,
                experiences: [
                  { company: "", role: "", period: "", description: "" },
                  ...profile.experiences,
                ],
              })
            }
          >
            <Plus className="mr-1 h-4 w-4" /> Adicionar
          </Button>
        </div>

        {profile.experiences.map((exp, i) => (
          <div key={i} className="relative group">
            {/* Linha colorida de indicação de posição ao arrastar por cima */}
            {dragOverExpIndex === i && draggedExpIndex !== i && (
              <div
                className={`absolute left-0 right-0 h-1 bg-emerald-500 shadow-[0_0_8px_#10b981] z-20 pointer-events-none transition-all ${
                  draggedExpIndex !== null && draggedExpIndex > i ? "-top-2" : "-bottom-2"
                }`}
              />
            )}
            <Card
              onDragOver={(e) => {
                e.preventDefault();
                if (draggedExpIndex !== null && draggedExpIndex !== i) {
                  e.dataTransfer.dropEffect = "move";
                  setDragOverExpIndex(i);
                }
              }}
              onDragLeave={() => setDragOverExpIndex(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedExpIndex !== null && draggedExpIndex !== i) {
                  const newExps = reorderList(profile.experiences, draggedExpIndex, i);
                  onChange({ ...profile, experiences: newExps });
                }
                setDraggedExpIndex(null);
                setDragOverExpIndex(null);
              }}
              className={`space-y-3 border-border/60 bg-secondary/30 p-4 transition-all duration-150 ${
                draggedExpIndex === i ? "opacity-40 scale-[0.99] border-dashed border-primary" : ""
              }`}
            >
              <div className="flex items-center justify-between border-b border-border/40 pb-2 mb-1">
                <div
                  draggable
                  onDragStart={(e) => {
                    setDraggedExpIndex(i);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", `exp-${i}`);
                  }}
                  onDragEnd={() => {
                    setDraggedExpIndex(null);
                    setDragOverExpIndex(null);
                  }}
                  className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground cursor-grab active:cursor-grabbing hover:text-primary transition-colors select-none py-1 px-1 -ml-1 rounded hover:bg-secondary/60"
                  title="Clique e arraste este ícone para reordenar a experiência"
                >
                  <GripVertical className="h-4 w-4 text-primary pointer-events-none" />
                  <span>Experiência {i + 1}</span>
                </div>
                {profile.experiences.length > 1 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive h-7 px-2 text-xs cursor-pointer"
                    onClick={() =>
                      onChange({
                        ...profile,
                        experiences: profile.experiences.filter((_, idx) => idx !== i),
                      })
                    }
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" /> Remover
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Empresa">
                  <Input
                    placeholder="Ex.: Google, Tech Solutions..."
                    value={exp.company}
                    onChange={(e) => updateExp(i, { company: e.target.value })}
                  />
                </Field>
                <Field label="Cargo">
                  <Input
                    placeholder="Ex.: Desenvolvedor Software Senior"
                    value={exp.role}
                    onChange={(e) => updateExp(i, { role: e.target.value })}
                  />
                </Field>
                <Field label="Período">
                  <Input
                    placeholder="Ex.: Jan/2022 – Presente"
                    value={exp.period}
                    onChange={(e) => updateExp(i, { period: e.target.value })}
                  />
                </Field>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium text-muted-foreground">Descrição e conquistas</Label>
                  <div className="flex items-center gap-1.5">
                    {originalHistory[`exp-${i}`] !== undefined && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleUndoField("experience", `exp-${i}`, { index: i })}
                        className="h-7 px-2 text-[11px] font-medium gap-1 border-border/60 hover:bg-background/80 cursor-pointer"
                        title="Restaurar o texto original desta experiência antes do polimento com IA"
                      >
                        <Undo2 className="h-3 w-3 text-muted-foreground" />
                        <span>Desfazer IA</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={polishingField === `exp-${i}` || !exp.description?.trim()}
                      onClick={() =>
                        handlePolishField("experience", exp.description, `exp-${i}`, {
                          index: i,
                          role: exp.role,
                          company: exp.company,
                          period: exp.period,
                        })
                      }
                      className="h-7 px-2 text-[11px] font-medium gap-1 text-primary border-primary/30 hover:bg-primary/10 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Aprimora a descrição desta experiência mantendo a veracidade dos fatos"
                    >
                      {polishingField === `exp-${i}` ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin text-primary" />
                          <span>Polindo...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3 w-3 text-primary" />
                          <span>Melhorar com IA</span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
                <div className="relative">
                  <Textarea
                    rows={4}
                    placeholder="Descreva responsabilidades, tecnologias e resultados quantificáveis."
                    value={exp.description}
                    maxLength={2000}
                    className={`pb-6 transition-colors ${(exp.description || "").length >= 2000 ? "border-destructive focus-visible:ring-destructive" : ""}`}
                    onChange={(e) => updateExp(i, { description: e.target.value })}
                  />
                  <span className={`absolute bottom-2 left-3 text-[10px] font-mono pointer-events-none transition-colors ${(exp.description || "").length >= 2000 ? "text-destructive font-semibold" : "text-muted-foreground/60"}`}>
                    {(exp.description || "").length}/2000{(exp.description || "").length >= 2000 ? " (limite máximo atingido)" : ""}
                  </span>
                </div>
              </div>
            </Card>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Formação acadêmica
          </h3>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              onChange({
                ...profile,
                education: [
                  { institution: "", degree: "", fieldOfStudy: "", period: "" },
                  ...educationsList,
                ],
              })
            }
          >
            <Plus className="mr-1 h-4 w-4" /> Adicionar
          </Button>
        </div>

        {educationsList.map((edu, i) => (
          <div key={i} className="relative group">
            {/* Linha colorida de indicação de posição ao arrastar por cima */}
            {dragOverEduIndex === i && draggedEduIndex !== i && (
              <div
                className={`absolute left-0 right-0 h-1 bg-emerald-500 shadow-[0_0_8px_#10b981] z-20 pointer-events-none transition-all ${
                  draggedEduIndex !== null && draggedEduIndex > i ? "-top-2" : "-bottom-2"
                }`}
              />
            )}
            <Card
              onDragOver={(e) => {
                e.preventDefault();
                if (draggedEduIndex !== null && draggedEduIndex !== i) {
                  e.dataTransfer.dropEffect = "move";
                  setDragOverEduIndex(i);
                }
              }}
              onDragLeave={() => setDragOverEduIndex(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedEduIndex !== null && draggedEduIndex !== i) {
                  const newEdu = reorderList(educationsList, draggedEduIndex, i);
                  onChange({ ...profile, education: newEdu });
                }
                setDraggedEduIndex(null);
                setDragOverEduIndex(null);
              }}
              className={`space-y-3 border-border/60 bg-secondary/30 p-4 transition-all duration-150 ${
                draggedEduIndex === i ? "opacity-40 scale-[0.99] border-dashed border-primary" : ""
              }`}
            >
              <div className="flex items-center justify-between border-b border-border/40 pb-2 mb-1">
                <div
                  draggable
                  onDragStart={(e) => {
                    setDraggedEduIndex(i);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", `edu-${i}`);
                  }}
                  onDragEnd={() => {
                    setDraggedEduIndex(null);
                    setDragOverEduIndex(null);
                  }}
                  className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground cursor-grab active:cursor-grabbing hover:text-primary transition-colors select-none py-1 px-1 -ml-1 rounded hover:bg-secondary/60"
                  title="Clique e arraste este ícone para reordenar a formação"
                >
                  <GripVertical className="h-4 w-4 text-primary pointer-events-none" />
                  <span>Formação {i + 1}</span>
                </div>
                {educationsList.length > 1 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive h-7 px-2 text-xs cursor-pointer"
                    onClick={() =>
                      onChange({
                        ...profile,
                        education: educationsList.filter((_, idx) => idx !== i),
                      })
                    }
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" /> Remover
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Instituição de ensino">
                  <Input
                    placeholder="Ex.: USP, Universidade de São Paulo"
                    value={edu.institution}
                    onChange={(e) => updateEdu(i, { institution: e.target.value })}
                  />
                </Field>
                <Field label="Curso">
                  <Input
                    placeholder="Ex.: Bacharelado em Engenharia de Computação"
                    value={edu.degree}
                    onChange={(e) => updateEdu(i, { degree: e.target.value })}
                  />
                </Field>
                <Field label="Área de estudo">
                  <Input
                    placeholder="Ex.: Administração"
                    value={edu.fieldOfStudy}
                    onChange={(e) => updateEdu(i, { fieldOfStudy: e.target.value })}
                  />
                </Field>
                <Field label="Período">
                  <Input
                    placeholder="Ex.: 2018 – 2022"
                    value={edu.period}
                    onChange={(e) => updateEdu(i, { period: e.target.value })}
                  />
                </Field>
              </div>
            </Card>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Certificações
          </h3>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              onChange({
                ...profile,
                certifications: [
                  { name: "", issuer: "", issueDate: "", description: "" },
                  ...certificationsList,
                ],
              })
            }
          >
            <Plus className="mr-1 h-4 w-4" /> Adicionar
          </Button>
        </div>

        {certificationsList.length === 0 ? (
          <div className="rounded-md border border-dashed border-border/70 p-4 text-center text-xs text-muted-foreground">
            Nenhuma certificação cadastrada. Clique no botão "Adicionar" acima para incluir.
          </div>
        ) : (
          certificationsList.map((cert, i) => (
            <div key={i} className="relative group">
              {/* Linha colorida de indicação de posição ao arrastar por cima */}
              {dragOverCertIndex === i && draggedCertIndex !== i && (
                <div
                  className={`absolute left-0 right-0 h-1 bg-emerald-500 shadow-[0_0_8px_#10b981] z-20 pointer-events-none transition-all ${
                    draggedCertIndex !== null && draggedCertIndex > i ? "-top-2" : "-bottom-2"
                  }`}
                />
              )}
              <Card
                onDragOver={(e) => {
                  e.preventDefault();
                  if (draggedCertIndex !== null && draggedCertIndex !== i) {
                    e.dataTransfer.dropEffect = "move";
                    setDragOverCertIndex(i);
                  }
                }}
                onDragLeave={() => setDragOverCertIndex(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedCertIndex !== null && draggedCertIndex !== i) {
                    const newCerts = reorderList(certificationsList, draggedCertIndex, i);
                    onChange({ ...profile, certifications: newCerts });
                  }
                  setDraggedCertIndex(null);
                  setDragOverCertIndex(null);
                }}
                className={`space-y-3 border-border/60 bg-secondary/30 p-4 transition-all duration-150 ${
                  draggedCertIndex === i ? "opacity-40 scale-[0.99] border-dashed border-primary" : ""
                }`}
              >
                <div className="flex items-center justify-between border-b border-border/40 pb-2 mb-1">
                  <div
                    draggable
                    onDragStart={(e) => {
                      setDraggedCertIndex(i);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", `cert-${i}`);
                    }}
                    onDragEnd={() => {
                      setDraggedCertIndex(null);
                      setDragOverCertIndex(null);
                    }}
                    className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground cursor-grab active:cursor-grabbing hover:text-primary transition-colors select-none py-1 px-1 -ml-1 rounded hover:bg-secondary/60"
                    title="Clique e arraste este ícone para reordenar a certificação"
                  >
                    <GripVertical className="h-4 w-4 text-primary pointer-events-none" />
                    <span>Certificação {i + 1}</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive h-7 px-2 text-xs cursor-pointer"
                    onClick={() =>
                      onChange({
                        ...profile,
                        certifications: certificationsList.filter((_, idx) => idx !== i),
                      })
                    }
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" /> Remover
                  </Button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Nome">
                    <Input
                      placeholder="Ex.: diretor de segurança da Microsoft"
                      value={cert.name}
                      maxLength={120}
                      onChange={(e) => updateCert(i, { name: e.target.value })}
                    />
                  </Field>
                  <Field label="Organização emissora">
                    <Input
                      placeholder="Ex.: Microsoft"
                      value={cert.issuer || ""}
                      maxLength={100}
                      onChange={(e) => updateCert(i, { issuer: e.target.value })}
                    />
                  </Field>
                  <Field label="Data de emissão">
                    <Input
                      placeholder="Ex.: Mês/Ano (ex: Jan 2024)"
                      value={cert.issueDate || ""}
                      maxLength={30}
                      onChange={(e) => updateCert(i, { issueDate: e.target.value })}
                    />
                  </Field>
                  <Field label="Carga horária">
                    <Input
                      placeholder="Ex.: 40h"
                      value={cert.workload || ""}
                      maxLength={20}
                      onChange={(e) => updateCert(i, { workload: e.target.value })}
                    />
                  </Field>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-medium text-muted-foreground">Descrição</Label>
                    <div className="flex items-center gap-1.5">
                      {originalHistory[`cert-${i}`] !== undefined && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleUndoField("certification", `cert-${i}`, { index: i })}
                          className="h-7 px-2 text-[11px] font-medium gap-1 border-border/60 hover:bg-background/80 cursor-pointer"
                          title="Restaurar o texto original desta certificação antes do polimento com IA"
                        >
                          <Undo2 className="h-3 w-3 text-muted-foreground" />
                          <span>Desfazer IA</span>
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={polishingField === `cert-${i}` || !cert.description?.trim()}
                        onClick={() =>
                          handlePolishField("certification", cert.description || "", `cert-${i}`, {
                            index: i,
                            name: cert.name,
                            issuer: cert.issuer,
                            issueDate: cert.issueDate,
                          })
                        }
                        className="h-7 px-2 text-[11px] font-medium gap-1 text-primary border-primary/30 hover:bg-primary/10 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Aprimora a descrição desta certificação mantendo a veracidade das informações"
                      >
                        {polishingField === `cert-${i}` ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin text-primary" />
                            <span>Polindo...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3 w-3 text-primary" />
                            <span>Melhorar com IA</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                  <div className="relative">
                    <Textarea
                      rows={2}
                      placeholder="Detalhes ou credencial de verificação..."
                      value={cert.description || ""}
                      maxLength={200}
                      className={`pb-6 transition-colors ${(cert.description || "").length >= 200 ? "border-destructive focus-visible:ring-destructive" : ""}`}
                      onChange={(e) => updateCert(i, { description: e.target.value })}
                    />
                    <span className={`absolute bottom-2 left-3 text-[10px] font-mono pointer-events-none transition-colors ${(cert.description || "").length >= 200 ? "text-destructive font-semibold" : "text-muted-foreground/60"}`}>
                      {(cert.description || "").length}/200{(cert.description || "").length >= 200 ? " (limite máximo atingido)" : ""}
                    </span>
                  </div>
                </div>
              </Card>
            </div>
          ))
        )}
      </section>

      {/* Seção de Idiomas */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Idiomas
          </h3>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              onChange({
                ...profile,
                languages: [
                  ...languagesList,
                  { language: "", level: "" },
                ],
              })
            }
          >
            <Plus className="mr-1 h-4 w-4" /> Adicionar
          </Button>
        </div>

        {languagesList.length === 0 ? (
          <div className="rounded-md border border-dashed border-border/70 p-4 text-center text-xs text-muted-foreground">
            Nenhum idioma cadastrado. Clique em "Adicionar" para incluir.
          </div>
        ) : (
          languagesList.map((lang, i) => (
            <div key={i} className="relative group">
              {dragOverLangIndex === i && draggedLangIndex !== i && (
                <div
                  className={`absolute left-0 right-0 h-1 bg-emerald-500 shadow-[0_0_8px_#10b981] z-20 pointer-events-none transition-all ${
                    draggedLangIndex !== null && draggedLangIndex > i ? "-top-2" : "-bottom-2"
                  }`}
                />
              )}
              <Card
                onDragOver={(e) => {
                  e.preventDefault();
                  if (draggedLangIndex !== null && draggedLangIndex !== i) {
                    e.dataTransfer.dropEffect = "move";
                    setDragOverLangIndex(i);
                  }
                }}
                onDragLeave={() => setDragOverLangIndex(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedLangIndex !== null && draggedLangIndex !== i) {
                    const newLangs = reorderList(languagesList, draggedLangIndex, i);
                    onChange({ ...profile, languages: newLangs });
                  }
                  setDraggedLangIndex(null);
                  setDragOverLangIndex(null);
                }}
                className={`space-y-3 border-border/60 bg-secondary/30 p-4 transition-all duration-150 ${
                  draggedLangIndex === i ? "opacity-40 scale-[0.99] border-dashed border-primary" : ""
                }`}
              >
                <div className="flex items-center justify-between border-b border-border/40 pb-2 mb-1">
                  <div
                    draggable
                    onDragStart={(e) => {
                      setDraggedLangIndex(i);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", `lang-${i}`);
                    }}
                    onDragEnd={() => {
                      setDraggedLangIndex(null);
                      setDragOverLangIndex(null);
                    }}
                    className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground cursor-grab active:cursor-grabbing hover:text-primary transition-colors select-none py-1 px-1 -ml-1 rounded hover:bg-secondary/60"
                    title="Clique e arraste para reordenar"
                  >
                    <GripVertical className="h-4 w-4 text-primary pointer-events-none" />
                    <span>Idioma {i + 1}</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive h-7 px-2 text-xs cursor-pointer"
                    onClick={() =>
                      onChange({
                        ...profile,
                        languages: languagesList.filter((_, idx) => idx !== i),
                      })
                    }
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" /> Remover
                  </Button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Idioma">
                    <Input
                      placeholder="Ex.: Inglês"
                      value={lang.language}
                      maxLength={60}
                      onChange={(e) => updateLang(i, { language: e.target.value })}
                    />
                  </Field>
                  <Field label="Nível">
                    <Input
                      placeholder="Ex.: Avançado"
                      value={lang.level}
                      maxLength={60}
                      onChange={(e) => updateLang(i, { level: e.target.value })}
                    />
                  </Field>
                </div>
              </Card>
            </div>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Competências
        </h3>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium text-muted-foreground">Competências (Hard & Soft Skills) *</Label>
            <div className="flex items-center gap-1.5">
              {originalHistory["skills"] !== undefined && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleUndoField("skills", "skills")}
                  className="h-7 px-2 text-[11px] font-medium gap-1 border-border/60 hover:bg-background/80 cursor-pointer"
                  title="Restaurar o texto original das competências antes da extração com IA"
                >
                  <Undo2 className="h-3 w-3 text-muted-foreground" />
                  <span>Desfazer IA</span>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={polishingField === "skills" || isProfileEmpty}
                onClick={() => handlePolishField("skills", profile.skills, "skills")}
                className="h-7 px-2 text-[11px] font-medium gap-1 text-primary border-primary/30 hover:bg-primary/10 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                title="Extrai e lista as principais competências reais (Hard e Soft Skills) comprovadas no seu currículo com IA"
              >
                {polishingField === "skills" ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin text-primary" />
                    <span>Extraindo...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3 w-3 text-primary" />
                    <span>Extrair com IA</span>
                  </>
                )}
              </Button>
            </div>
          </div>
          <div className="relative">
            <Textarea
              rows={3}
              placeholder="Ex.: React, TypeScript, Node.js, PostgreSQL, AWS, liderança técnica (clique em 'Extrair com IA' para preencher automaticamente)."
              value={profile.skills}
              maxLength={1000}
              className={`pb-6 transition-colors ${(profile.skills || "").length >= 1000 ? "border-destructive focus-visible:ring-destructive" : ""}`}
              onChange={(e) => update("skills", e.target.value)}
            />
            <span className={`absolute bottom-2 left-3 text-[10px] font-mono pointer-events-none transition-colors ${(profile.skills || "").length >= 1000 ? "text-destructive font-semibold" : "text-muted-foreground/60"}`}>
              {(profile.skills || "").length}/1000{(profile.skills || "").length >= 1000 ? " (limite máximo atingido)" : ""}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
