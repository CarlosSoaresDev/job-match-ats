/**
 * MÓDULO: ats-schemas.ts
 * O QUE FAZ: Define os formatos aceitos pelo sistema para as informações do candidato e da vaga,
 * além de montar as regras de resposta em formato JSON para a inteligência artificial.
 */

import { z } from "zod";

export function schemaInstruction(schemaName: "profile" | "optimized") {
  if (schemaName === "profile") {
    return `Retorne SOMENTE JSON valido, sem markdown, no formato:
{
  "name": "", "email": "", "phone": "", "linkedin": "", "portfolio": "", "location": "", "summary": "",
  "experiences": [{ "company": "", "role": "", "period": "", "description": "" }],
  "education": [{ "institution": "", "degree": "", "fieldOfStudy": "", "period": "" }],
  "certifications": [{ "name": "", "issuer": "", "issueDate": "", "description": "" }],
  "skills": ""
}

INSTRUÇÕES CRÍTICAS DE EXTRAÇÃO PARA EDUCAÇÃO E CERTIFICAÇÕES (ESPECIALMENTE LINKEDIN):
- Em "education" (Formação Acadêmica):
  * "institution": Nome da universidade ou faculdade (ex: "Universidade de Exemplo", "Faculdade X").
  * "degree": Título completo ou grau da formação obtida (ex: "Bacharelado em Engenharia de Software", "Bacharelado em Administração", "Tecnólogo em Redes").
  * "fieldOfStudy": Especificação do curso, especialização ou área de estudo (ex: "Software Engineering", "Administração de Empresas", "Sistemas de Informação"). NUNCA junte com o campo degree nem repita o título grau!
  * "period": O período de realização ou conclusão (ex: "2015 - 2019" ou "janeiro de 2018 - dezembro de 2022"). NÃO inclua no campo degree ou fieldOfStudy!
- Em "certifications" (Certificações):
  * "name": Nome da certificação/licença (ex: "AWS Certified Solutions Architect").
  * "issuer": Organização emissora (ex: "Microsoft", "Amazon Web Services").
  * "issueDate": Data de emissão ou validade se houver.
  * "description": Credencial ou detalhes adicionais.`;
  }
  return `Retorne SOMENTE JSON valido, sem markdown, no formato:
{
  "explanation": "RESPOSTA DIRETA AO USUÁRIO: Se a ÚLTIMA solicitação/pergunta ativa enviada pelo candidato contiver uma dúvida ou questionamento (ex: 'Por que o score caiu?', 'Devo colocar X?'), VOCÊ DEVE RESPONDER EXCLUSIVAMENTE E DIRETO AO PONTO À ESSA ÚLTIMA PERGUNTA AQUI. PROIBIDO fazer resumos gerais do histórico, PROIBIDO responder perguntas antigas que já passaram e PROIBIDO fazer relatórios repetitivos do que você alterou.",
  "optimizedSummary": "",
  "optimizedExperiences": [{ "company": "", "role": "", "period": "", "bullets": [] }],
  "relevantCertifications": [{ "name": "", "issuer": "", "issueDate": "", "description": "" }],
  "prioritizedSkills": [],
  "recommendations": []
}

REGRAS RIGOROSAS PARA CERTIFICAÇÕES RELEVANTES (relevantCertifications):
- Selecione EXCLUSIVAMENTE as certificações informadas no perfil do candidato que sejam DIRETAMENTE RELEVANTES para a vaga descrita.
- OMITA todas as certificações irrelevantes que não façam sentido para a oportunidade.
- Se NENHUMA certificação for relevante para a vaga ou se o candidato não possuir nenhuma certificação no perfil, retorne uma lista VAZIA [] para relevantCertifications.
- NUNCA invente certificações que não constam no perfil original do candidato.`;
}

export const ExperienceSchema = z.object({
  company: z.string(),
  role: z.string(),
  period: z.string(),
  description: z.string(),
});

export const EducationSchema = z.object({
  institution: z.string(),
  degree: z.string(),
  fieldOfStudy: z.string(),
  period: z.string(),
});

export const CertificationSchema = z.object({
  name: z.string(),
  issuer: z.string().optional(),
  issueDate: z.string().optional(),
  description: z.string().optional(),
});

export const ProfileSchema = z.object({
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  linkedin: z.string(),
  portfolio: z.string(),
  location: z.string(),
  summary: z.string(),
  experiences: z.array(ExperienceSchema),
  education: z.union([z.array(EducationSchema), z.string()]),
  certifications: z.union([z.array(CertificationSchema), z.string()]),
  skills: z.string(),
});

export const InputSchema = z.object({
  profile: ProfileSchema,
  jobTitle: z.string().optional(),
  jobDescription: z.string().min(20),
  allowCreativeAdaptation: z.boolean().optional(),
  correctionPrompt: z.string().optional(),
  correctionHistory: z.array(z.string()).optional(),
  ignoredKeywords: z.array(z.string()).optional(),
  currentOptimized: z.any().optional(),
});

export const OutputSchema = z.object({
  matchScore: z.number(),
  originalMatchScore: z.number().optional(),
  mathScore: z.number().optional(),
  semanticScore: z.number().optional(),
  semanticAnalysis: z.object({
    titleMatch: z.object({ compatible: z.boolean(), explanation: z.string() }),
    educationMatch: z.object({ compatible: z.boolean(), explanation: z.string() }),
    certificationMatch: z.object({ compatible: z.boolean(), explanation: z.string() }),
    differentials: z.array(z.object({ text: z.string(), met: z.boolean() })),
  }).optional(),
  matchedKeywords: z.array(z.string()),
  missingKeywords: z.array(z.string()),
  explanation: z.string().optional(),
  optimizedSummary: z.string(),
  optimizedExperiences: z.array(
    z.object({
      company: z.string(),
      role: z.string(),
      period: z.string(),
      bullets: z.array(z.string()),
    }),
  ),
  prioritizedSkills: z.array(z.string()),
  recommendations: z.array(z.string()),
});

export type OptimizedResume = z.infer<typeof OutputSchema>;
