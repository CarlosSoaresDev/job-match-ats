import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Plus, Trash2, Info } from "lucide-react";
import type { Profile, Education, Certification } from "@/lib/resume-types";

interface Props {
  profile: Profile;
  onChange: (p: Profile) => void;
}

export function ProfileForm({ profile, onChange }: Props) {
  const [showLocationInfo, setShowLocationInfo] = useState(false);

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
      }))
    : [];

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

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Dados pessoais
        </h3>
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
        <Field label="Resumo profissional">
          <Textarea
            rows={3}
            placeholder="Breve descrição do seu perfil (a IA irá reformular)."
            value={profile.summary}
            onChange={(e) => update("summary", e.target.value)}
          />
        </Field>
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
          <Card key={i} className="space-y-3 border-border/60 bg-secondary/30 p-4">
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
            <Field label="Descrição e conquistas">
              <Textarea
                rows={4}
                placeholder="Descreva responsabilidades, tecnologias e resultados quantificáveis."
                value={exp.description}
                onChange={(e) => updateExp(i, { description: e.target.value })}
              />
            </Field>
            {profile.experiences.length > 1 && (
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() =>
                    onChange({
                      ...profile,
                      experiences: profile.experiences.filter((_, idx) => idx !== i),
                    })
                  }
                >
                  <Trash2 className="mr-1 h-4 w-4" /> Remover
                </Button>
              </div>
            )}
          </Card>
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
          <Card key={i} className="space-y-3 border-border/60 bg-secondary/30 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Instituição de ensino">
                <Input
                  placeholder="Ex.: USP, Universidade de São Paulo"
                  value={edu.institution}
                  onChange={(e) => updateEdu(i, { institution: e.target.value })}
                />
              </Field>
              <Field label="Diploma">
                <Input
                  placeholder="Ex.: Bacharelado em Ciências Exatas"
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
            {educationsList.length > 1 && (
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() =>
                    onChange({
                      ...profile,
                      education: educationsList.filter((_, idx) => idx !== i),
                    })
                  }
                >
                  <Trash2 className="mr-1 h-4 w-4" /> Remover
                </Button>
              </div>
            )}
          </Card>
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
            <Card key={i} className="space-y-3 border-border/60 bg-secondary/30 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Nome *">
                  <Input
                    placeholder="Ex.: diretor de segurança da Microsoft"
                    value={cert.name}
                    onChange={(e) => updateCert(i, { name: e.target.value })}
                  />
                </Field>
                <Field label="Organização emissora">
                  <Input
                    placeholder="Ex.: Microsoft"
                    value={cert.issuer || ""}
                    onChange={(e) => updateCert(i, { issuer: e.target.value })}
                  />
                </Field>
                <Field label="Data de emissão">
                  <Input
                    placeholder="Ex.: Mês/Ano (ex: Jan 2024)"
                    value={cert.issueDate || ""}
                    onChange={(e) => updateCert(i, { issueDate: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Descrição">
                <Textarea
                  rows={2}
                  placeholder="Detalhes ou credencial de verificação..."
                  value={cert.description || ""}
                  onChange={(e) => updateCert(i, { description: e.target.value })}
                />
              </Field>
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() =>
                    onChange({
                      ...profile,
                      certifications: certificationsList.filter((_, idx) => idx !== i),
                    })
                  }
                >
                  <Trash2 className="mr-1 h-4 w-4" /> Remover
                </Button>
              </div>
            </Card>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Competências
        </h3>
        <Field label="Competências (Hard & Soft Skills) *">
          <Textarea
            rows={3}
            placeholder="Ex.: React, TypeScript, Node.js, PostgreSQL, AWS, liderança técnica..."
            value={profile.skills}
            onChange={(e) => update("skills", e.target.value)}
          />
        </Field>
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
