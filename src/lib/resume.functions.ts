import { createServerFn } from "@tanstack/react-start";
import { generateText, Output, NoObjectGeneratedError } from "ai";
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

Analise e otimize o currículo alinhando à vaga sem inventar dados.`;

    const { output } = await generateText({
      model: gateway("google/gemini-2.5-flash"),
      system,
      prompt,
      output: Output.object({ schema: OutputSchema }),
    });

    return output;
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

    const emptyProfile = {
      name: "", email: "", phone: "", linkedin: "", portfolio: "",
      location: "", summary: "", experiences: [], education: "",
      certifications: "", skills: "",
    };

    try {
      const { output } = await generateText({
        model: gateway("google/gemini-2.5-flash"),
        system,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Extraia os dados do perfil deste PDF do LinkedIn e retorne no schema fornecido.",
              },
              {
                type: "file",
                data: data.pdfBase64,
                mediaType: "application/pdf",
              },
            ],
          },
        ],
        output: Output.object({ schema: ProfileSchema }),
      });
      return output;
    } catch (error) {
      if (NoObjectGeneratedError.isInstance(error)) {
        const parsed = extractJson(error.text ?? "");
        const safe = ProfileSchema.safeParse(parsed);
        if (safe.success) return safe.data;
        // Merge partial into empty profile
        if (parsed && typeof parsed === "object") {
          return { ...emptyProfile, ...(parsed as Record<string, unknown>) } as z.infer<typeof ProfileSchema>;
        }
        return emptyProfile;
      }
      throw error;
    }
  });

