/**
 * MÓDULO: ats-ai-service.ts
 * O QUE FAZ: Conecta o sistema com a Inteligência Artificial (Gemini), gerenciando
 * o refinamento de termos da vaga e salvando os registros de chamadas nos arquivos de log.
 */

import { generateText } from "ai";
import * as fs from "fs";
import * as path from "path";
import { getGeminiModel } from "./ai-gateway.server";
import { extractJson, toText, normalizeForSearch } from "./ats-helpers";
import type { JobKeywords } from "./ats-keywords";

export function logAiInteraction(type: string, payload: Record<string, unknown>) {
  try {
    const logFilePath = path.join(process.cwd(), "ai_requests.log");
    const timestamp = new Date().toISOString();
    const separator = "\n================================================================================\n";
    const logContent = `${separator}[TIMESTAMP]: ${timestamp} | [TYPE]: ${type}\n${JSON.stringify(payload, null, 2)}\n`;
    fs.appendFileSync(logFilePath, logContent, "utf-8");
  } catch (err) {
    console.error("Erro ao gravar log da IA em ai_requests.log:", err);
  }
}

export async function generateTextWithFallback({
  apiKey,
  system,
  prompt,
  messages,
}: {
  apiKey: string;
  system?: string;
  prompt?: string;
  messages?: any;
}) {
  try {
    return await generateText({
      model: getGeminiModel("gemini-3.5-flash-lite", apiKey),
      system,
      prompt,
      messages,
    });
  } catch (e: any) {
    logAiInteraction("GEMINI_FALLBACK_WARN", {
      message: "Falha com gemini-3.5-flash-lite, executando fallback para gemini-3.1-flash-lite",
      error: e?.message || String(e),
    });
    return await generateText({
      model: getGeminiModel("gemini-3.1-flash-lite", apiKey),
      system,
      prompt,
      messages,
    });
  }
}

export async function refineKeywordsWithAi(
  jobDescription: string,
  rawKeywords: JobKeywords,
  ignoredKeywords: string[],
  apiKey: string
): Promise<JobKeywords> {
  const system = `Você é um analisador ATS especializado em extração de competências e termos técnicos de descrições de vagas.

SUA TAREFA:
Receber a descrição de uma vaga de emprego e uma lista preliminar de termos brutos capturados por Regex.
Você deve refinar essa lista para retornar SOMENTE termos-chave legítimos, combinando palavras soltas em expressões compostas reais quando apropriado (ex: "testes" + "unitários" -> "testes unitários", "bancos" + "relacionais" -> "bancos relacionais", "inteligência" + "artificial" -> "inteligência artificial", "banco" + "dados" -> "banco de dados").

REGRAS RÍGIDAS DE REFINAMENTO:
1. TERMOS COMPOSTOS: Se duas ou mais palavras formam um conceito técnico ou prática comum no mercado (ex: "bancos de dados relacionais", "microsserviços escaláveis", "desenvolvimento web", "ciência de dados"), agrupe-as em uma única palavra-chave composta.
2. REMOÇÃO DE PALAVRAS ISOLADAS SEM SENTIDO: Se a palavra solta só tinha sentido dentro do termo composto (ex: "unitários", "relacionais"), elimine a palavra solta para não haver duplicidade.
3. PRESERVAÇÃO DE TECNOLOGIAS E SIGLAS: Mantenha intactos nomes de ferramentas, linguagens e siglas (ex: "React", "Docker", "AWS", "SQL", "Python", "Node.js").
4. REMOÇÃO DE TERMOS PROIBIDOS/IGNORADOS: NUNCA inclua nenhum dos termos a seguir: [${ignoredKeywords.join(", ")}].
5. SEPARAÇÃO EM DOIS GRUPOS:
   - "hardSkills": Ferramentas, linguagens, frameworks, bancos de dados, cloud, bibliotecas e termos técnicos específicos.
   - "softSkills": Metodologias, práticas (ex: "testes unitários", "código limpo", "metodologias ágeis"), competências comportamentais.

Retorne SOMENTE um JSON válido no formato:
{
  "hardSkills": ["termo 1", "termo 2"],
  "softSkills": ["termo 1", "termo 2"]
}`;

  const prompt = `DESCRIÇÃO DA VAGA:
${jobDescription}

TERMOS BRUTOS CAPTURADOS INICIALMENTE:
- Hard Skills Brutas: [${rawKeywords.hardSkills.join(", ")}]
- Soft/Práticas Brutas: [${rawKeywords.softSkills.join(", ")}]

Analise o contexto da vaga e retorne a lista final refinada com termos compostos unificados.`;

  logAiInteraction("REFINE_KEYWORDS_REQUEST", { jobDescription, rawKeywords, ignoredKeywords });

  try {
    const { text } = await generateTextWithFallback({ apiKey, system, prompt });
    logAiInteraction("REFINE_KEYWORDS_RESPONSE", { rawText: text });
    const parsed = extractJson(text) as any;
    if (parsed && Array.isArray(parsed.hardSkills) && Array.isArray(parsed.softSkills)) {
      const ignoredSet = new Set(ignoredKeywords.map((k) => normalizeForSearch(k)));
      const cleanHard = parsed.hardSkills
        .map((s: string) => toText(s).toLowerCase().trim())
        .filter((s: string) => s && !ignoredSet.has(normalizeForSearch(s)));
      const cleanSoft = parsed.softSkills
        .map((s: string) => toText(s).toLowerCase().trim())
        .filter((s: string) => s && !ignoredSet.has(normalizeForSearch(s)));

      return {
        hardSkills: cleanHard,
        softSkills: cleanSoft,
        all: Array.from(new Set([...cleanHard, ...cleanSoft])),
      };
    }
  } catch (e) {
    console.warn("Falha ao refinar keywords com IA, utilizando extrator bruto:", e);
  }

  return rawKeywords;
}

const keywordsCache = new Map<string, JobKeywords>();

export async function getOrRefineKeywords(
  jobDescription: string,
  rawKeywords: JobKeywords,
  ignoredKeywords: string[],
  apiKey: string
): Promise<JobKeywords> {
  const normIgnored = (ignoredKeywords || [])
    .map((k) => normalizeForSearch(k))
    .sort()
    .join(",");
  const cacheKey = `${jobDescription.trim()}::${normIgnored}`;

  if (keywordsCache.has(cacheKey)) {
    return keywordsCache.get(cacheKey)!;
  }

  const keywords = await refineKeywordsWithAi(jobDescription, rawKeywords, ignoredKeywords, apiKey);
  keywordsCache.set(cacheKey, keywords);
  return keywords;
}

export function clearKeywordsCache() {
  keywordsCache.clear();
}
