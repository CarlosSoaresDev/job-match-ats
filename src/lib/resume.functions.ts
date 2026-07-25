import { createServerFn } from "@tanstack/react-start";
import { generateText } from "ai";
import { z } from "zod";
import { createLovableAiGatewayProvider } from "./ai-gateway.server";

function extractJson(text: string): unknown | null {
  if (!text) return null;
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function firstValue(source: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    const direct = source[key];
    if (direct !== undefined && direct !== null) return direct;
    const found = Object.entries(source).find(
      ([entryKey, entryValue]) =>
        entryKey.toLowerCase() === key.toLowerCase() && entryValue !== undefined && entryValue !== null,
    );
    if (found) return found[1];
  }
  return undefined;
}

function toText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join("\n");
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).map(toText).filter(Boolean).join("\n");
  }
  return "";
}

function toTextArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(toText).filter(Boolean);
  const text = toText(value);
  if (!text) return [];
  return text
    .split(/\n|;|,(?=\s*[A-ZÀ-Úa-zà-ú0-9])/)
    .map((item) => item.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
}

function normalizeUrl(value: unknown): string {
  const text = toText(value);
  if (!text) return "";
  return text.replace(/^https?:\/\//i, "").trim();
}

function normalizeExperience(value: unknown): z.infer<typeof ExperienceSchema> {
  const exp = asRecord(value);
  const description =
    toText(firstValue(exp, ["description", "descrição", "descricao", "summary", "resumo"])) ||
    toText(firstValue(exp, ["bullets", "bulletPoints", "responsibilities", "responsabilidades", "achievements", "conquistas", "atividades"]));

  return {
    company: toText(firstValue(exp, ["company", "empresa", "organization", "organização", "employer"])),
    role: toText(firstValue(exp, ["role", "cargo", "title", "posição", "posicao", "position"])),
    period: toText(firstValue(exp, ["period", "período", "periodo", "date", "dates", "duration", "duração", "duracao"])),
    description,
  };
}

function normalizeProfile(value: unknown): z.infer<typeof ProfileSchema> {
  const root = asRecord(value);
  const profileRoot = asRecord(firstValue(root, ["profile", "perfil", "personal", "personalInfo", "dadosPessoais"]));
  const source = Object.keys(profileRoot).length > 0 ? { ...root, ...profileRoot } : root;
  const contact = asRecord(firstValue(source, ["contact", "contato", "contactInfo", "dadosContato"]));
  const merged = { ...source, ...contact };

  const experiencesValue = firstValue(merged, [
    "experiences",
    "experience",
    "experiência",
    "experiencias",
    "professionalExperience",
    "workExperience",
    "positions",
    "cargos",
  ]);
  const experiences = Array.isArray(experiencesValue)
    ? experiencesValue.map(normalizeExperience).filter((exp) => exp.company || exp.role || exp.description)
    : [];

  return {
    name: toText(firstValue(merged, ["name", "nome", "fullName", "nomeCompleto"])),
    email: toText(firstValue(merged, ["email", "e-mail", "mail"])),
    phone: toText(firstValue(merged, ["phone", "telefone", "celular", "mobile", "whatsapp"])),
    linkedin: normalizeUrl(firstValue(merged, ["linkedin", "linkedIn", "linkedinUrl", "linkedinURL", "profileUrl", "perfilLinkedin"])),
    portfolio: normalizeUrl(firstValue(merged, ["portfolio", "portfólio", "github", "website", "site", "url", "personalWebsite"])),
    location: toText(firstValue(merged, ["location", "localização", "localizacao", "address", "endereço", "endereco"])),
    summary: toText(firstValue(merged, ["summary", "resumo", "about", "sobre", "headline", "título", "titulo"])),
    experiences,
    education: toText(firstValue(merged, ["education", "educação", "educacao", "formação", "formacao", "academic"])),
    certifications: toText(firstValue(merged, ["certifications", "certificações", "certificacoes", "licenses", "licenças", "licencas"])),
    skills: toText(firstValue(merged, ["skills", "competências", "competencias", "habilidades", "technologies", "tecnologias"])),
  };
}

function normalizeForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const STOP_WORDS = new Set([
  "para", "com", "uma", "por", "das", "dos", "que", "de", "em", "do", "da", "no", "na", "os", "as", "ao", "aos",
  "the", "and", "for", "with", "from", "this", "that", "you", "are", "will", "job", "role",
]);

function extractKeywords(jobDescription: string, profileText: string) {
  const normalizedJob = normalizeForSearch(jobDescription);
  const normalizedProfile = normalizeForSearch(profileText);
  const candidates = Array.from(new Set(normalizedJob.match(/[a-z0-9+#.][a-z0-9+#.\-/]{2,}/g) ?? []))
    .filter((word) => !STOP_WORDS.has(word) && !/^\d+$/.test(word))
    .slice(0, 40);
  const matchedKeywords = candidates.filter((word) => normalizedProfile.includes(word));
  const missingKeywords = candidates.filter((word) => !normalizedProfile.includes(word));
  const total = matchedKeywords.length + missingKeywords.length;
  const matchScore = total > 0 ? Math.round((matchedKeywords.length / total) * 100) : 0;
  return { matchedKeywords, missingKeywords, matchScore };
}

function splitBullets(description: string): string[] {
  const bullets = description
    .split(/\n|•/)
    .map((line) => line.replace(/^[-*]\s*/, "").trim())
    .filter(Boolean);
  return bullets.length > 0 ? bullets : description ? [description] : [];
}

function normalizeOptimizedResume(
  value: unknown,
  profile: z.infer<typeof ProfileSchema>,
  jobDescription: string,
): OptimizedResume {
  const raw = asRecord(value);
  const keywordFallback = extractKeywords(jobDescription, JSON.stringify(profile));
  const rawScore = Number(firstValue(raw, ["matchScore", "score", "atsScore", "pontuacao", "pontuação"]));
  const matchScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(100, Math.round(rawScore)))
    : keywordFallback.matchScore;

  const rawExperiences = firstValue(raw, ["optimizedExperiences", "experiences", "experiencias", "experience"]);
  const optimizedExperiences = (Array.isArray(rawExperiences) ? rawExperiences : profile.experiences).map((item) => {
    const source = asRecord(item);
    const fallback = normalizeExperience(item);
    const description = fallback.description || toText(firstValue(source, ["description", "descrição", "descricao"]));
    const bullets = toTextArray(firstValue(source, ["bullets", "bulletPoints", "responsibilities", "responsabilidades", "achievements", "conquistas"])) || [];
    return {
      company: toText(firstValue(source, ["company", "empresa"])) || fallback.company,
      role: toText(firstValue(source, ["role", "cargo", "title", "position"])) || fallback.role,
      period: toText(firstValue(source, ["period", "período", "periodo", "date", "dates"])) || fallback.period,
      bullets: bullets.length > 0 ? bullets : splitBullets(description),
    };
  }).filter((exp) => exp.company || exp.role || exp.bullets.length > 0);

  return {
    matchScore,
    matchedKeywords: toTextArray(firstValue(raw, ["matchedKeywords", "keywordsEncontradas", "palavrasChaveEncontradas"])).length > 0
      ? toTextArray(firstValue(raw, ["matchedKeywords", "keywordsEncontradas", "palavrasChaveEncontradas"]))
      : keywordFallback.matchedKeywords,
    missingKeywords: toTextArray(firstValue(raw, ["missingKeywords", "keywordsAusentes", "palavrasChaveAusentes"])).length > 0
      ? toTextArray(firstValue(raw, ["missingKeywords", "keywordsAusentes", "palavrasChaveAusentes"]))
      : keywordFallback.missingKeywords,
    optimizedSummary:
      toText(firstValue(raw, ["optimizedSummary", "summary", "resumoOtimizado", "resumo"])) || profile.summary,
    optimizedExperiences,
    prioritizedSkills: toTextArray(firstValue(raw, ["prioritizedSkills", "skills", "competências", "competencias", "habilidades"])).length > 0
      ? toTextArray(firstValue(raw, ["prioritizedSkills", "skills", "competências", "competencias", "habilidades"]))
      : toTextArray(profile.skills),
    recommendations: toTextArray(firstValue(raw, ["recommendations", "recomendações", "recomendacoes", "sugestoes", "sugestões"])),
  };
}

function schemaInstruction(schemaName: "profile" | "optimized") {
  if (schemaName === "profile") {
    return `Retorne SOMENTE JSON válido, sem markdown, no formato:
{
  "name": "", "email": "", "phone": "", "linkedin": "", "portfolio": "", "location": "", "summary": "",
  "experiences": [{ "company": "", "role": "", "period": "", "description": "" }],
  "education": "", "certifications": "", "skills": ""
}`;
  }
  return `Retorne SOMENTE JSON válido, sem markdown, no formato:
{
  "matchScore": 0,
  "matchedKeywords": [],
  "missingKeywords": [],
  "optimizedSummary": "",
  "optimizedExperiences": [{ "company": "", "role": "", "period": "", "bullets": [] }],
  "prioritizedSkills": [],
  "recommendations": []
}`;
}

const ExperienceSchema = z.object({
  company: z.string(),
  role: z.string(),
  period: z.string(),
  description: z.string(),
});

const ProfileSchema = z.object({
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  linkedin: z.string(),
  portfolio: z.string(),
  location: z.string(),
  summary: z.string(),
  experiences: z.array(ExperienceSchema),
  education: z.string(),
  certifications: z.string(),
  skills: z.string(),
});

const InputSchema = z.object({
  profile: ProfileSchema,
  jobDescription: z.string().min(20),
});

const OutputSchema = z.object({
  matchScore: z.number(),
  matchedKeywords: z.array(z.string()),
  missingKeywords: z.array(z.string()),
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

export const optimizeResume = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("Missing LOVABLE_API_KEY");

    const gateway = createLovableAiGatewayProvider(key);

    const system = `Você é um especialista em otimização de currículos para sistemas ATS (Applicant Tracking System).

REGRAS INVIOLÁVEIS:
1. NUNCA invente informações. Use APENAS os fatos fornecidos pelo usuário.
2. Você pode reescrever, reordenar e enfatizar, mas nunca adicionar experiências, empresas, cargos, datas, formações ou habilidades que não foram informadas.
3. Reescreva bullet points usando verbos de ação fortes em português (Liderei, Desenvolvi, Implementei, Otimizei, Reduzi, Aumentei, etc).
4. Priorize e destaque termos técnicos e palavras-chave da vaga que existem na experiência real do usuário.
5. Se uma skill não está nas informações do usuário, NÃO a adicione (ela deve aparecer em missingKeywords).
6. O matchScore reflete a % de keywords essenciais da vaga presentes no perfil real do usuário.
7. optimizedSummary: 2-4 frases, sempre baseado no perfil real.
8. Cada experiência deve ter 3-5 bullets curtos, quantificados quando possível (usando apenas números fornecidos).
9. Responda tudo em português brasileiro.`;

    const prompt = `PERFIL DO USUÁRIO (fatos reais):
${JSON.stringify(data.profile, null, 2)}

DESCRIÇÃO DA VAGA:
${data.jobDescription}

Analise e otimize o currículo alinhando à vaga sem inventar dados.

${schemaInstruction("optimized")}`;

    const { text } = await generateText({
      model: gateway("google/gemini-2.5-flash"),
      system,
      prompt,
    });

    return normalizeOptimizedResume(extractJson(text), data.profile, data.jobDescription);
  });

const ImportInputSchema = z.object({
  pdfBase64: z.string().min(100),
});

export const importLinkedInPdf = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => ImportInputSchema.parse(data))
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("Missing LOVABLE_API_KEY");

    const gateway = createLovableAiGatewayProvider(key);

    const system = `Você extrai dados de um PDF exportado do perfil do LinkedIn e retorna um JSON estruturado.
REGRAS:
1. NUNCA invente informações. Se um campo não existir no PDF, retorne string vazia.
2. Extraia TODAS as experiências profissionais listadas.
3. "description" de cada experiência deve conter as bullets/responsabilidades exatamente como no PDF (uma por linha).
4. "skills" deve ser uma lista separada por vírgulas das competências listadas.
5. "education" e "certifications" devem preservar múltiplas linhas com quebras \\n.
6. "period" no formato original do LinkedIn (ex: "jan/2022 - o momento").
7. Responda em português brasileiro quando aplicável.`;

    const { text } = await generateText({
      model: gateway("google/gemini-2.5-flash"),
      system,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Leia o PDF inteiro do LinkedIn, incluindo cabeçalho, seção de contato, links, resumo, experiências, formação, certificações e competências.

Prioridades de extração:
- E-mail, telefone, link do LinkedIn e portfólio/GitHub/site, quando aparecerem no texto ou em links do PDF.
- TODAS as experiências profissionais. Para cada experiência, preserve empresa, cargo, período e todo o texto de responsabilidades/conquistas em "description", com uma linha por item.
- Não resuma omitindo experiências.

${schemaInstruction("profile")}`,
            },
            {
              type: "file",
              data: { type: "data", data: data.pdfBase64 },
              filename: "linkedin-profile.pdf",
              mediaType: "application/pdf",
            },
          ],
        },
      ],
    });

    return normalizeProfile(extractJson(text));
  });

