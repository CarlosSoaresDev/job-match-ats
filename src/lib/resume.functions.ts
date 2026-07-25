import { createServerFn } from "@tanstack/react-start";
import { generateText, Output } from "ai";
import { z } from "zod";
import { createLovableAiGatewayProvider } from "./ai-gateway.server";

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
  matchScore: z.number().min(0).max(100),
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

    const { experimental_output } = await generateText({
      model: gateway("google/gemini-2.5-flash"),
      system,
      prompt,
      experimental_output: Output.object({ schema: OutputSchema }),
    });

    return experimental_output;
  });
