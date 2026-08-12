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
  "certifications": [{ "name": "", "issuer": "", "issueDate": "", "workload": "", "description": "" }],
  "languages": [{ "language": "", "level": "" }],
  "skills": ""
}

INSTRUÇÕES CRÍTICAS DE EXTRAÇÃO:
- Em "experiences" (Experiências):
  * Em "description", junte todas as bullets/responsabilidades separadas por DUAS quebras de linha ("\\n\\n") entre cada item. NUNCA junte tudo em um parágrafo contínuo.
- Em "education" (Formação Acadêmica):
  * "institution": Nome da universidade/faculdade (ex: "Universidade de São Paulo", "USP").
  * "degree": O NOME COMPLETO DO CURSO acompanhado do grau se houver (ex: "Bacharelado em Engenharia de Computação", "Bacharelado em Administração", "Pós-Graduação em Gestão de Projetos", "Tecnólogo em Redes de Computadores", "Engenharia de Software"). NUNCA coloque apenas "Bacharelado" nem separe o nome do curso em fieldOfStudy!
  * "fieldOfStudy": A ÁREA GERAL DE ATUAÇÃO/MACROÁREA correspondente (ex: "Tecnologia", "Engenharia", "Finanças", "Saúde", "Administração", "Humanas"). Deixe a IA identificar e categorizar a área macro do conhecimento. NUNCA repita o nome do curso aqui e NUNCA concatene traduções (PROIBIDO: "Engenharia de Computação, Computer Engineering").
  * "period": Período de realização/conclusão (ex: "2018 - 2022").
- Em "certifications" (Certificações):
  * "name": Nome da certificação.
  * "issuer": Organização emissora (ex: "Microsoft", "AWS").
  * "issueDate": Data de emissão se houver.
  * "workload": Carga horária específica se informada no texto (ex: "40h", "20 horas", "60h"). NUNCA coloque a carga horária no campo description se for identificada como carga horária!
  * "description": Credenciais ou detalhes adicionais.
- Em "languages" (Idiomas):
  * "language": Nome do idioma (ex: "Inglês", "Espanhol").
  * "level": Nível de proficiência (ex: "Fluente", "Avançado", "Intermediário", "Básico", "Nativo").`;
  }
  return `Retorne SOMENTE JSON valido, sem markdown, no formato:
{
  "explanation": "Escreva um resumo claro, profissional e direto ao candidato explicando em linguagem natural o que foi aprimorado no currículo (ex: destaques de palavras-chave da vaga, organização de tópicos, alinhamento de competências e formatação concisa). É ESTRITAMENTE PROIBIDO incluir o prefixo 'RELATÓRIO DE AJUSTES DA OTIMIZAÇÃO:' no início da frase. É ESTRITAMENTE PROIBIDO citar termos técnicos do sistema como 'diretrizes obrigatórias', 'regras do prompt', 'filtros ATS' ou 'cauda'. Escreva exclusivamente em tom de feedback amigável ao candidato.",
  "optimizedSummary": "",
  "optimizedExperiences": [{ "company": "", "role": "", "period": "", "bullets": [] }],
  "relevantCertifications": [{ "name": "", "issuer": "", "issueDate": "", "description": "" }],
  "prioritizedSkills": [],
  "recommendations": []
}

REGRAS RIGOROSAS PARA COMPETÊNCIAS PRIORIZADAS (prioritizedSkills):
- Filtre e inclua EXCLUSIVAMENTE as competências (Hard Skills e Soft Skills) do candidato que possuam RELEVÂNCIA DIRETA e relação com as exigências e contexto da vaga anunciada.
- DESCARTE E OMITA rigorosamente todas as competências genéricas, obsoletas ou sem qualquer relação com a vaga (ex: se a vaga for de Desenvolvimento Web/Software, descarte competências de áreas não correlatas como Atendimento Presencial, Vendas de Balcão, etc.).
- Mantenha prioritariamente todas as palavras-chave já compatíveis com a vaga.
- NUNCA invente competências que o candidato não possui no perfil original.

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
  workload: z.string().optional(),
});

export const LanguageSchema = z.object({
  language: z.string(),
  level: z.string(),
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
  languages: z.array(LanguageSchema).optional(),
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
  existingKeywords: z.object({
    hardSkills: z.array(z.string()),
    softSkills: z.array(z.string()),
    all: z.array(z.string()),
  }).optional(),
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
