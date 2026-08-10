/**
 * MÓDULO: resume.functions.ts
 * O QUE FAZ: Ponto de entrada do backend para a aplicação frontend.
 * Recebe os pedidos de análise, otimização e leitura de arquivos e direciona para os módulos especializados.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { extractJson, toText } from "./ats-helpers";
import { extractJobKeywords } from "./ats-keywords";
import { calculateMatchScore, extractProfileText, WEIGHT_MATHEMATICAL, WEIGHT_SEMANTIC } from "./ats-calculator";
import {
  ProfileSchema,
  InputSchema,
} from "./ats-schemas";
import {
  logAiInteraction,
  generateTextWithFallback,
  getOrRefineKeywords,
  clearKeywordsCache,
} from "./ats-ai-service";
import { parseResumeFileContent } from "./ats-parser";
import { sanitizeCorrectionInput, extractRemovedTerms, validateApiKey } from "./ats-sanitizer";
import { processResumeOptimization } from "./ats-optimizer";

// ---------------------------------------------------------------------------
// 1. Server Function: Análise Inicial do Perfil Factual (Sem Otimizar)
// ---------------------------------------------------------------------------

const AnalyzeInputSchema = z.object({
  profile: ProfileSchema,
  jobTitle: z.string().optional(),
  jobDescription: z.string().min(20),
  ignoredKeywords: z.array(z.string()).optional(),
});

export const analyzeOriginalResume = createServerFn({ method: "POST" })
  .validator((data: unknown) => AnalyzeInputSchema.parse(data))
  .handler(async ({ data }) => {
    const key = validateApiKey(process.env.GEMINI_API_KEY);

    clearKeywordsCache();

    const ignoredKeywords = data.ignoredKeywords || [];

    const rawKeywords = extractJobKeywords(data.jobDescription, ignoredKeywords);
    const keywords = await getOrRefineKeywords(data.jobDescription, rawKeywords, ignoredKeywords, key);

    const originalProfileText = extractProfileText({
      summary: data.profile.summary,
      experiences: data.profile.experiences,
      skills: data.profile.skills,
      education: data.profile.education,
      certifications: data.profile.certifications,
    });
    const mathResult = calculateMatchScore(keywords, originalProfileText);
    const mathScore = mathResult.matchScore;

    let semanticScore = mathScore;
    let semanticAnalysisResult = undefined;

    try {
      const semanticSystem = `Você é um avaliador técnico ATS especializado em alinhamento de perfis profissionais a requisitos de vagas.
Sua função é comparar o perfil profissional do candidato com os requisitos da vaga e emitir uma avaliação estruturada sobre:
1. Alinhamento do Título/Cargo
2. Formação Acadêmica (ATENÇÃO: Se o período tiver data inicial e final como "2015 - 2019" ou "2018 - 2022", o candidato JÁ CONCLUIU a formação. NUNCA diga que ele "cursa" ou "está cursando").
3. Requisitos Diferenciais/Desejáveis
4. Dicas e recomendações práticas para o candidato melhorar seu currículo

Retorne SOMENTE JSON no formato:
{
  "titleMatch": { "compatible": true/false, "explanation": "justificativa curta em 1 frase" },
  "educationMatch": { "required": true/false, "compatible": true/false, "explanation": "justificativa curta em 1 frase" },
  "certificationMatch": { "compatible": true/false, "explanation": "justificativa curta em 1 frase" },
  "differentials": [ { "text": "nome do diferencial", "met": true/false } ],
  "recommendations": [ "dica prática 1", "dica prática 2", "dica prática 3" ]
}`;

      const formattedEdu = Array.isArray(data.profile.education)
        ? data.profile.education
            .map((e) => [e.degree, e.fieldOfStudy ? `, ${e.fieldOfStudy}` : "", e.institution ? `(${e.institution})` : "", e.period].filter(Boolean).join(" "))
            .filter(Boolean)
            .join("; ")
        : data.profile.education || "Não informada";

      const formattedCert = Array.isArray(data.profile.certifications)
        ? data.profile.certifications
            .map((c) => [c.name, c.issuer ? `por ${c.issuer}` : "", c.issueDate, c.description].filter(Boolean).join(" "))
            .filter(Boolean)
            .join("; ")
        : data.profile.certifications || "Não informadas";

      const semanticPrompt = `PERFIL DO CANDIDATO:
- Cargo principal / Experiências: ${data.profile.experiences.map((e) => `${e.role} na ${e.company}`).join("; ")}
- Resumo: ${data.profile.summary}
- Formação Acadêmica: ${formattedEdu}
- Certificações: ${formattedCert}
- Competências: ${data.profile.skills}

DESCRIÇÃO DA VAGA:
${data.jobDescription}`;

      logAiInteraction("ANALYZE_ORIGINAL_REQUEST", {
        systemPrompt: semanticSystem,
        userPrompt: semanticPrompt,
      });

      const { text: semText } = await generateTextWithFallback({
        apiKey: key,
        system: semanticSystem,
        prompt: semanticPrompt,
      });

      logAiInteraction("ANALYZE_ORIGINAL_RESPONSE", {
        rawText: semText,
      });

      const semRaw = extractJson(semText) as any;
      if (semRaw) {
        semanticAnalysisResult = {
          titleMatch: {
            compatible: Boolean(semRaw.titleMatch?.compatible),
            explanation: toText(semRaw.titleMatch?.explanation) || "Análise de cargo concluída.",
          },
          educationMatch: {
            required: semRaw.educationMatch?.required !== false,
            compatible: Boolean(semRaw.educationMatch?.compatible),
            explanation: toText(semRaw.educationMatch?.explanation) || "Análise de formação concluída.",
          },
          certificationMatch: {
            compatible: Boolean(semRaw.certificationMatch?.compatible),
            explanation: toText(semRaw.certificationMatch?.explanation) || "Análise de certificações concluída.",
          },
          differentials: Array.isArray(semRaw.differentials)
            ? semRaw.differentials.map((d: any) => ({
                text: toText(d.text),
                met: Boolean(d.met),
              }))
            : [],
        };

        let semPoints = 0;
        if (!semanticAnalysisResult.educationMatch.required) {
          if (semanticAnalysisResult.titleMatch.compatible) semPoints += 70;
          if (semanticAnalysisResult.certificationMatch.compatible) semPoints += 15;
        } else {
          if (semanticAnalysisResult.titleMatch.compatible) semPoints += 45;
          if (semanticAnalysisResult.educationMatch.compatible) semPoints += 35;
          if (semanticAnalysisResult.certificationMatch.compatible) semPoints += 10;
        }

        const totalDiffs = semanticAnalysisResult.differentials.length;
        if (totalDiffs > 0) {
          const metDiffs = semanticAnalysisResult.differentials.filter((d: { met: boolean }) => d.met).length;
          semPoints += Math.round((metDiffs / totalDiffs) * 15);
        } else if (semanticAnalysisResult.titleMatch.compatible) {
          semPoints += 15;
        }
        semanticScore = Math.min(100, semPoints);
      }
    } catch (e) {
      console.warn("Análise semântica falhou na análise original:", e);
    }

    const finalMatchScore = Math.round(
      mathScore * WEIGHT_MATHEMATICAL + semanticScore * WEIGHT_SEMANTIC
    );

    const parsedExperiences = data.profile.experiences.map((exp) => ({
      company: exp.company || "",
      role: exp.role || "",
      period: exp.period || "",
      bullets: (exp.description || "").split("\n").filter(Boolean),
    }));

    return {
      matchScore: Math.min(100, Math.max(0, finalMatchScore)),
      mathScore,
      semanticScore,
      semanticAnalysis: semanticAnalysisResult,
      matchedKeywords: mathResult.matchedKeywords,
      missingKeywords: mathResult.missingKeywords,
      jobKeywords: keywords.all,
      hardSkills: keywords.hardSkills,
      softSkills: keywords.softSkills,
      optimizedSummary: data.profile.summary || "",
      optimizedExperiences: parsedExperiences,
      prioritizedSkills: (data.profile.skills || "").split(/,\s*|\n/).filter(Boolean),
    };
  });

// ---------------------------------------------------------------------------
// 2. Server Function: Otimização e Reescrita do Currículo
// ---------------------------------------------------------------------------

export const optimizeResume = createServerFn({ method: "POST" })
  .validator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }) => {
    const key = validateApiKey(process.env.GEMINI_API_KEY);

    const ignoredKeywords = data.ignoredKeywords || [];

    const rawKeywords = extractJobKeywords(data.jobDescription, ignoredKeywords);
    const keywords = await getOrRefineKeywords(data.jobDescription, rawKeywords, ignoredKeywords, key);

    const originalProfileText = extractProfileText({
      summary: data.profile.summary,
      experiences: data.profile.experiences,
      skills: data.profile.skills,
      education: data.profile.education,
      certifications: data.profile.certifications,
    });
    const originalResult = calculateMatchScore(keywords, originalProfileText);

    let originalSemanticScore = originalResult.matchScore;
    try {
      const semEdu = Array.isArray(data.profile.education)
        ? data.profile.education.map((e) => e.degree).join("; ")
        : data.profile.education || "";
      const semCert = Array.isArray(data.profile.certifications)
        ? data.profile.certifications.map((c) => c.name).join("; ")
        : data.profile.certifications || "";

      const semanticSystem = `Avalie em 1 frase se o cargo (${data.profile.experiences.map((e) => e.role).join(", ")}) e a formação (${semEdu}) são compatíveis com a vaga. Retorne JSON: {"compatible": true/false}`;
      const semanticPrompt = `VAGA: ${data.jobTitle || ""} - ${data.jobDescription.slice(0, 300)}`;

      const semRes = await generateTextWithFallback({
        apiKey: key,
        system: semanticSystem,
        prompt: semanticPrompt,
      });
      const parsed = extractJson(semRes.text) as any;
      if (parsed && typeof parsed.compatible === "boolean") {
        originalSemanticScore = parsed.compatible
          ? Math.min(100, originalResult.matchScore + 25)
          : Math.max(0, originalResult.matchScore - 15);
      }
    } catch {
      // Fallback mantém matchScore
    }

    const effectiveOriginalMatchScore =
      typeof data.currentOptimized?.matchScore === "number"
        ? data.currentOptimized.matchScore
        : typeof data.currentOptimized?.originalMatchScore === "number"
          ? data.currentOptimized.originalMatchScore
          : Math.round(
              originalResult.matchScore * WEIGHT_MATHEMATICAL + originalSemanticScore * WEIGHT_SEMANTIC
            );

    return await processResumeOptimization({
      data,
      apiKey: key,
      keywords,
      originalResult,
      originalMatchScore: effectiveOriginalMatchScore,
    });
  });

// ---------------------------------------------------------------------------
// 3. Server Function: Importação de Currículo (PDF, DOC e DOCX)
// ---------------------------------------------------------------------------

const ImportInputSchema = z.object({
  pdfBase64: z.string().optional(),
  fileBase64: z.string().optional(),
  fileType: z.string().optional(),
  fileName: z.string().optional(),
});

export const importLinkedInPdf = createServerFn({ method: "POST" })
  .validator((data: unknown) => ImportInputSchema.parse(data))
  .handler(async ({ data }) => {
    const key = validateApiKey(process.env.GEMINI_API_KEY);

    const base64Data = data.fileBase64 || data.pdfBase64 || "";
    if (!base64Data || base64Data.length < 50) {
      throw new Error("Arquivo inválido ou vazio.");
    }

    const fileName = data.fileName || "curriculo.pdf";

    return await parseResumeFileContent({
      base64Data,
      fileName,
      fileType: data.fileType,
      apiKey: key,
    });
  });
