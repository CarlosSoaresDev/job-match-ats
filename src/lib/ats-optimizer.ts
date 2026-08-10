/**
 * MÓDULO: ats-optimizer.ts
 * O QUE FAZ: Reescreve e melhora o texto do currículo com a ajuda da IA para encaixar na vaga,
 * realizando ajustes pontuais ou otimizações mantendo o limite recomendado de 2 páginas.
 */

import { z } from "zod";
import type { Certification, Education } from "./resume-types";
import {
  extractJson,
  asRecord,
  firstValue,
  toText,
  toTextArray,
  normalizeForSearch,
  splitBullets,
} from "./ats-helpers";
import { isNoiseWord, type JobKeywords } from "./ats-keywords";
import {
  calculateMatchScore,
  extractProfileText,
  WEIGHT_MATHEMATICAL,
  WEIGHT_SEMANTIC,
} from "./ats-calculator";
import {
  sanitizeCorrectionInput,
  extractRemovedTerms,
} from "./ats-sanitizer";
import {
  schemaInstruction,
  InputSchema,
  OutputSchema,
  type OptimizedResume,
} from "./ats-schemas";
import {
  generateTextWithFallback,
  logAiInteraction,
} from "./ats-ai-service";
import { normalizeExperience } from "./ats-parser";

export async function processResumeOptimization({
  data,
  apiKey,
  keywords,
  originalResult,
  originalMatchScore,
}: {
  data: z.infer<typeof InputSchema>;
  apiKey: string;
  keywords: JobKeywords;
  originalResult: ReturnType<typeof calculateMatchScore>;
  originalMatchScore: number;
}): Promise<OptimizedResume> {
  const allowCreative = !!data.allowCreativeAdaptation;
  const ignoredKeywords = data.ignoredKeywords || [];

  const rawCorrection = data.correctionPrompt || "";
  const sanitizedCorrection = sanitizeCorrectionInput(rawCorrection);

  const history = data.correctionHistory || [];
  const allCorrections = [
    ...history,
    ...(sanitizedCorrection ? [sanitizedCorrection] : []),
  ];

  const termsToRemove = extractRemovedTerms(allCorrections);

  const missingHard = keywords.hardSkills.filter(
    (k) => !originalResult.matchedKeywords.includes(k) && !termsToRemove.includes(k)
  );
  const missingSoft = keywords.softSkills.filter(
    (k) => !originalResult.matchedKeywords.includes(k) && !termsToRemove.includes(k)
  );

  const currentOptimized = data.currentOptimized
    ? {
        summary: data.currentOptimized.optimizedSummary,
        experiences: data.currentOptimized.optimizedExperiences,
        skills: data.currentOptimized.prioritizedSkills,
      }
    : null;

  const isCorrectionMode = allCorrections.length > 0 && !!currentOptimized;

  let system = "";
  let prompt = "";

  if (isCorrectionMode) {
    system = `Você é um editor de texto estritamente cirúrgico para currículos profissionais.

SUA ÚNICA E EXCLUSIVA TAREFA:
Sua função NESTE MOMENTO é realizar EXCLUSIVAMENTE a alteração ou resposta pontual solicitada pelo usuário no campo "SOLICITAÇÃO DE AJUSTE/PERGUNTA DO USUÁRIO".

REGRAS RÍGIDAS E INVIOLÁVEIS DE CORREÇÃO CIRÚRGICA:
1. NÃO INVENTE E NÃO ALUCINE: É ESTRITAMENTE PROIBIDO criar experiências, responsabilidades, métricas, diplomas, qualificações ou tecnologias que não foram explicitamente indicadas pelo usuário na solicitação ativa.
2. PRESERVAÇÃO INTEGRAL DE PALAVRAS-CHAVE E TEXTOS (CRÍTICO): NUNCA remova, altere ou substitua por sinônimos as palavras-chave e termos técnicos já presentes na "VERSÃO OTIMIZADA ATUAL DO CURRÍCULO". Mantenha todas as palavras-chave existentes idênticas e adicione as novas solicitações do usuário sem excluir ou modificar o texto anterior.
3. ADICIONE APENAS O QUE FOI SOLICITADO: Se o usuário pediu para adicionar ou ajustar um ponto específico (ex: "adicione a cert X" ou "acrescente a palavra-chave Y"), adicione essa informação integrando-a ao texto sem apagar, substituir ou reescrever as palavras-chave já existentes.
4. REMOÇÃO RIGOROSA: Se o candidato pediu para remover um termo (ex: "Remover Jira" ou "Remover Docker"), remova esse termo dos textos e das competências e NUNCA o substitua por outra ferramenta sem pedido explícito.
${termsToRemove.length > 0 ? `5. TERMOS PROIBIDOS NESTA SESSÃO (REMOÇÃO SOLICITADA): [${termsToRemove.join(", ")}]. NUNCA inclua esses termos em nenhum lugar.\n` : ""}
6. RESPOSTA À DÚVIDA/PERGUNTA: Se a solicitação mais recente do usuário contiver uma dúvida (ex: "Por que você alterou X?", "Devo manter Y?"), responda de forma clara, direta e educada no campo "explanation" do JSON. Se não houver pergunta, apenas resuma em 1 frase curta o ajuste feito.

HISTÓRICO ACUMULADO DE CORREÇÕES DA SESSÃO:
<USER_CORRECTION_HISTORY>
${allCorrections.map((c, i) => `${i + 1}. "${c}"`).join("\n")}
</USER_CORRECTION_HISTORY>

INSTRUÇÃO ATIVA (A MAIS RECENTE QUE DEVE SER EXECUTADA AGORA):
👉 "${allCorrections[allCorrections.length - 1]}"

${schemaInstruction("optimized")}`;

    prompt = `VERSÃO OTIMIZADA ATUAL DO CURRÍCULO (EDIÇÃO CIRÚRGICA):
${JSON.stringify(currentOptimized, null, 2)}

SOLICITAÇÃO DE AJUSTE/PERGUNTA DO USUÁRIO:
"${allCorrections[allCorrections.length - 1]}"

ATENÇÃO: Retorne o JSON atualizado mantendo ABSOLUTAMENTE INALTERADO tudo o que não foi diretamente citado na solicitação. PROIBIDO inventar dados ou modificar frases não citadas!`;
  } else {
    system = `Você é um especialista em otimização de currículos para sistemas ATS (Applicant Tracking System).

DIRETRIZ INDERROGÁVEL DE SEGURANÇA E FIDELIDADE:
Sua ÚNICA função é reescrever o currículo no formato JSON estruturado exigido. NUNCA invente certificações, empresas ou cargos que o candidato não possui.

REGRAS DE OTIMIZAÇÃO:

${allowCreative
  ? `MODO ADAPTATIVO:
- Você PODE incorporar competências e ferramentas ausentes nos bullets se houver verossimilhança real com o perfil.`
  : `MODO FACTUAL E ESTRATÉGICO:
- PRESERVAÇÃO INTEGRAL DE FATOS: Mantenha todas as ferramentas, qualificações e dados informados pelo candidato.
- PROIBIDO INVENTAR FERRAMENTAS OU EXPERIÊNCIAS ESPECÍFICAS: Não adicione ferramentas específicas, softwares ou atribuições operacionais diretas que o candidato nunca declarou ter realizado.
- PERMITIDO INCORPORAR SOFT SKILLS, METODOLOGIAS E CONCEITOS GENÉRICOS PLAUSÍVEIS: Se a vaga exigir competências comportamentais, atitudinais, metodológicas ou conceitos analíticos inerentes às atividades descritas pelo candidato, você PODE E DEVE incorporar essas palavras-chave organicamente no resumo e nos bullets (ex: comunicação, raciocínio lógico, organização, análise de dados, liderança), desde que sejam 100% verossímeis com o histórico real do perfil.`}

PRESERVAÇÃO OBRIGATÓRIA: Mantenha e destaque todas as palavras-chave já presentes no perfil: [${originalResult.matchedKeywords.join(", ")}]
${ignoredKeywords.length > 0 ? `TERMOS REMOVIDOS PELO USUÁRIO (NUNCA INCLUIR NO TEXTO): [${ignoredKeywords.join(", ")}].` : ""}

INSTRUÇÕES DE REESCRITA:

TOM E LINGUAGEM (OBRIGATÓRIO):
- Use linguagem IMPESSOAL e AFIRMATIVA em todo o currículo. NUNCA use primeira pessoa ("eu desenvolvi", "criei") nem terceira pessoa ("o profissional conduziu").
- Use construções nominalizadas e impessoais (ex: "Gerenciamento de processos...", "Elaboração de relatórios...").
- PROIBIDO CLICHÊS E EXPRESSÕES REDUNDANTES NO RESUMO:
  * É ESTRITAMENTE PROIBIDO usar frases como "Profissional em transição para a área de...", "Buscando transição de carreira...", ou "Em mudança de área...".
  * É ESTRITAMENTE PROIBIDO usar a expressão redundante "sólida formação" (ex: NUNCA escreva "sólida formação em Engenharia"). Cite a formação diretamente (ex: "Formação em Engenharia de Computação", "Bacharel em Engenharia..."). O termo "sólida" aplica-se apenas a experiência ou vivência prática real, nunca a diplomas/formações acadêmicas. Apresente o profissional diretamente pelas suas competências reais, formação e entregas concretas.

COERÊNCIA E FIDELIDADE DE PAPEL (CRÍTICO E INVIOLÁVEL):
- DIFERENÇIAÇÃO ENTRE DESENVOLVIMENTO DE FERRAMENTAS E OPERAÇÃO DE NEGÓCIOS: Desenvolver sistemas, dashboards, automações ou infraestruturas para apoiar uma área (ex: tráfego pago, CRM, vendas, saúde, financeiro) NÃO significa que o candidato operava, gerenciava ou configurava essa área diretamente. Mantenha a descrição estritamente focada na construção/suporte do sistema de software. É PROIBIDO reescrever alterando o papel para operação direta da área final (ex: NUNCA diga que ele configurava campanhas se ele apenas criou o dashboard de dados).

- ORDENAÇÃO: optimizedExperiences em ordem cronológica DECRESCENTE (mais recente primeiro).
- Responda em português brasileiro.`;

    // T010: Otimização de Payload - Envia no máximo as 7 experiências mais recentes do perfil
    const allProfileExperiences = data.profile.experiences || [];
    const recentExperiences = allProfileExperiences.slice(0, 7);

    const optimizedProfilePayload = {
      ...data.profile,
      experiences: recentExperiences,
    };

    prompt = `PERFIL DO USUÁRIO (experiências enviadas para otimização):
${JSON.stringify(optimizedProfilePayload, null, 2)}

DESCRIÇÃO DA VAGA:
${data.jobDescription}

REGRAS DE FILTRAGEM, MANUTENÇÃO MÍNIMA E CONTINUIDADE CRONOLÓGICA (CRÍTICO E OBRIGATÓRIO):
- MANUTENÇÃO MÍNIMA OBRIGATÓRIA (TRANSIÇÃO DE CARREIRA): Você DEVE obrigatoriamente manter no currículo final AS 3 EXPERIÊNCIAS PROFISSIONAIS MAIS RECENTES (as 3 primeiras da lista), mesmo se o candidato estiver em transição de carreira e essas experiências não tiverem relação direta com a nova vaga. É ESTRITAMENTE PROIBIDO apagar ou esvaziar as experiências recentes.
- PRESERVAÇÃO DE CONTINUIDADE (SEM LACUNAS): NUNCA remova experiências intermediárias localizadas entre outras experiências mantidas para evitar lacunas temporais (gaps).
- OMITIR APENAS NA CAUDA MAIS ANTIGA (APÓS A 3ª EXPERIÊNCIA): A remoção de experiências irrelevantes só pode ocorrer a partir da 4ª experiência em diante (as mais antigas da cauda).

PALAVRAS-CHAVE JÁ PRESENTES NO PERFIL DO CANDIDATO: [${originalResult.matchedKeywords.join(", ")}]
PALAVRAS-CHAVE FALTANTES DA VAGA QUE PODEM SER INCORPORADAS APENAS SE FOREM SOFT SKILLS OU CONCEITOS PLAUSÍVEIS AO PERFIL (NÃO CONFUNDA DESENVOLVER SISTEMAS COM OPERAR A ÁREA): [${[...missingHard, ...missingSoft].join(", ")}]
${ignoredKeywords.length > 0 ? `TERMOS EXCLUÍDOS PELO USUÁRIO COM "X" (DESCONSIDERADOS DA VAGA): [${ignoredKeywords.join(", ")}]` : ""}

${schemaInstruction("optimized")}`;
  }

  logAiInteraction("REQUEST", {
    sanitizedCorrection,
    allCorrections,
    termsToRemove,
    systemPrompt: system,
    userPrompt: prompt,
  });

  const { text } = await generateTextWithFallback({ apiKey, system, prompt });

  logAiInteraction("RESPONSE", {
    sanitizedCorrection,
    rawResponseText: text,
  });

  const raw = extractJson(text);
  const rawExperiences = firstValue(asRecord(raw), [
    "optimizedExperiences",
    "experiences",
    "experiencias",
    "experience",
  ]);

  let rawSummary =
    toText(
      firstValue(asRecord(raw), ["optimizedSummary", "summary", "resumoOtimizado", "resumo"]),
    ) || data.profile.summary;

  const parsedExperiences = (
    Array.isArray(rawExperiences) ? rawExperiences : data.profile.experiences
  ).map((item) => {
    const source = asRecord(item);
    const fallback = normalizeExperience(item);
    const description =
      fallback.description || toText(firstValue(source, ["description", "descricao"]));
    const bullets = toTextArray(
      firstValue(source, [
        "bullets",
        "bulletPoints",
        "responsibilities",
        "responsabilidades",
        "achievements",
      ]),
    );
    return {
      company: toText(firstValue(source, ["company", "empresa"])) || fallback.company,
      role: toText(firstValue(source, ["role", "cargo", "title", "position"])) || fallback.role,
      period: toText(firstValue(source, ["period", "periodo", "date", "dates"])) || fallback.period,
      bullets: (bullets.length > 0 ? bullets : splitBullets(description)).slice(0, 4),
    };
  })
  .filter((exp) => exp.company || exp.role || exp.bullets.length > 0);

  const rawCertifications = firstValue(asRecord(raw), [
    "relevantCertifications",
    "optimizedCertifications",
    "certifications",
    "certificacoes",
  ]);

  let optimizedCertifications: Certification[] = [];
  if (Array.isArray(rawCertifications)) {
    optimizedCertifications = rawCertifications
      .map((item) => {
        const c = asRecord(item);
        return {
          name: toText(firstValue(c, ["name", "nome", "title", "certificacao"])),
          issuer: toText(firstValue(c, ["issuer", "emissor", "organizacao"])),
          issueDate: toText(firstValue(c, ["issueDate", "date", "data"])),
          description: toText(firstValue(c, ["description", "descricao"])),
        };
      })
      .filter((c) => c.name.trim().length > 0 || c.description.trim().length > 0);
  } else if (Array.isArray(data.profile.certifications)) {
    optimizedCertifications = data.profile.certifications.filter(
      (c) => c.name.trim().length > 0 || (c.description && c.description.trim().length > 0)
    );
  } else if (typeof data.profile.certifications === "string" && data.profile.certifications.trim()) {
    optimizedCertifications = data.profile.certifications
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => ({ name: line.trim(), issuer: "", issueDate: "", description: "" }));
  }

  const getCertificationsLength = (certs: Certification[]) => {
    return certs.reduce(
      (acc, cert) =>
        acc +
        (cert.name || "").length +
        (cert.issuer || "").length +
        (cert.issueDate || "").length +
        (cert.description || "").length +
        40,
      0
    );
  };

  const getEducationLength = (edu: Education[] | string) => {
    if (Array.isArray(edu)) {
      return edu.reduce(
        (acc, e) =>
          acc +
          (e.institution || "").length +
          (e.degree || "").length +
          (e.fieldOfStudy || "").length +
          (e.period || "").length +
          40,
        0
      );
    }
    return typeof edu === "string" ? edu.length : 0;
  };

  const trimExperiencesToFitTwoPages = (
    exps: Array<{ company: string; role: string; period: string; bullets: string[] }>,
    summary: string
  ) => {
    const staticContentLength =
      (summary || "").length +
      getEducationLength(data.profile.education) +
      getCertificationsLength(optimizedCertifications) +
      (data.profile.name || "").length +
      (data.profile.email || "").length +
      (data.profile.phone || "").length +
      (data.profile.location || "").length +
      (data.profile.linkedin || "").length +
      (data.profile.portfolio || "").length +
      350;

    const MAX_TOTAL_CHARS = 4600;
    let currentExps = [...exps];

    const getExpsLength = (list: typeof currentExps) =>
      list.reduce(
        (acc, exp) =>
          acc + exp.company.length + exp.role.length + exp.period.length + exp.bullets.join(" ").length + 80,
        0
      );

    while (currentExps.length > 1 && staticContentLength + getExpsLength(currentExps) > MAX_TOTAL_CHARS) {
      currentExps.pop();
    }

    return currentExps;
  };

  let optimizedExperiences = trimExperiencesToFitTwoPages(parsedExperiences, rawSummary);

  if (termsToRemove.length > 0) {
    for (const term of termsToRemove) {
      const regex = new RegExp(`\\b${term}\\b`, "gi");
      rawSummary = rawSummary.replace(regex, "").replace(/\s{2,}/g, " ").trim();
      optimizedExperiences = optimizedExperiences.map((exp) => ({
        ...exp,
        bullets: exp.bullets.map((b) => b.replace(regex, "").replace(/\s{2,}/g, " ").trim()).filter(Boolean),
      }));
    }
  }

  const optimizedSummary = rawSummary;

  const rawSkills = toTextArray(
    firstValue(asRecord(raw), ["prioritizedSkills", "skills", "competencias", "habilidades"]),
  ).filter((s) => !isNoiseWord(normalizeForSearch(s)));

  const rawProfileSkills = (data.profile.skills || "")
    .split(/,\s*|\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  let baseSkillsList = [...rawProfileSkills];

  if (termsToRemove.length > 0) {
    baseSkillsList = baseSkillsList.filter(
      (s) => !termsToRemove.some((t) => s.toLowerCase().trim().includes(t))
    );
  }

  // Trava rígida: Apenas competências declaradas no perfil original ou termos ignorados no "x" são mantidas.
  let prioritizedSkills = baseSkillsList;

  const finalDocText = extractProfileText({
    summary: optimizedSummary,
    experiences: optimizedExperiences.map((exp) => ({
      role: exp.role,
      company: exp.company,
      description: exp.bullets.join(" "),
      bullets: exp.bullets,
    })),
    skills: prioritizedSkills.join(", "),
    education: data.profile.education,
    certifications: optimizedCertifications,
  });

  const mathResult = calculateMatchScore(keywords, finalDocText);
  const mathScore = mathResult.matchScore;

  let semanticScore = data.currentOptimized?.semanticScore ?? 0;
  let semanticAnalysisResult = data.currentOptimized?.semanticAnalysis || {
    titleMatch: { compatible: false, explanation: "Análise concluída" },
    educationMatch: { required: true, compatible: false, explanation: "Análise concluída" },
    certificationMatch: { compatible: false, explanation: "Análise concluída" },
    differentials: [],
  };

  const shouldReevaluateSemantic =
    (semanticScore === 0 && !data.currentOptimized?.semanticAnalysis) ||
    isCorrectionMode ||
    allowCreative;

  if (shouldReevaluateSemantic) {
    try {
      const userRoles = data.profile.experiences.map((e) => e.role).filter(Boolean).join(", ");
      const userExpDescriptions = optimizedExperiences
        .map((e) => `${e.role} na ${e.company}: ${e.bullets.join("; ")}`)
        .join("\n");

      const optEdu = Array.isArray(data.profile.education)
        ? data.profile.education
            .map((e) =>
              [
                e.degree,
                e.fieldOfStudy ? `em ${e.fieldOfStudy}` : "",
                e.institution ? `(${e.institution})` : "",
                e.period,
              ]
                .filter(Boolean)
                .join(" ")
            )
            .filter(Boolean)
            .join("; ")
        : data.profile.education || "Não informada";

      const optCert = Array.isArray(data.profile.certifications)
        ? data.profile.certifications
            .map((c) =>
              [c.name, c.issuer ? `por ${c.issuer}` : "", c.issueDate, c.description]
                .filter(Boolean)
                .join(" ")
            )
            .filter(Boolean)
            .join("; ")
        : data.profile.certifications || "Não informadas";

      const semanticSystem = `Você é um especialista em recrutamento orientando um candidato a vaga.
Sua tarefa é analisar o alinhamento SEMÂNTICO entre o perfil do candidato e a vaga anunciada.

Retorne SOMENTE um JSON válido no formato:
{
  "titleMatch": { "compatible": true, "explanation": "Explicação para o candidato" },
  "educationMatch": { "required": true, "compatible": true, "explanation": "Explicação para o candidato" },
  "certificationMatch": { "compatible": true, "explanation": "Explicação para o candidato" },
  "differentials": [ { "text": "Diferencial", "met": true } ]
}`;

      const semanticPrompt = `CARGO DA VAGA: ${data.jobTitle || "Não especificado"}
DESCRIÇÃO DA VAGA:
${data.jobDescription}

DADOS COMPLETOS DO CANDIDATO:
- Resumo Profissional: ${optimizedSummary}
- Cargos no histórico: ${userRoles || "Nenhum"}
- Experiências Profissionais / Atividades:
${userExpDescriptions}
- Formação acadêmica: ${optEdu}
- Certificações: ${optCert}
- Competências: ${prioritizedSkills.join(", ")}`;

      const semanticRes = await generateTextWithFallback({
        apiKey,
        system: semanticSystem,
        prompt: semanticPrompt,
      });

      const semRaw = asRecord(extractJson(semanticRes.text));
      const titleMatchObj = asRecord(semRaw["titleMatch"]);
      const eduMatchObj = asRecord(semRaw["educationMatch"]);
      const certMatchObj = asRecord(semRaw["certificationMatch"]);
      const diffsArray = Array.isArray(semRaw["differentials"]) ? semRaw["differentials"] : [];

      const eduRequired = eduMatchObj["required"] !== undefined ? !!eduMatchObj["required"] : true;
      const eduCompatible = !!eduMatchObj["compatible"];

      semanticAnalysisResult = {
        titleMatch: {
          compatible: !!titleMatchObj["compatible"],
          explanation: toText(titleMatchObj["explanation"]) || "Análise concluída",
        },
        educationMatch: {
          required: eduRequired,
          compatible: eduCompatible,
          explanation: toText(eduMatchObj["explanation"]) || "Análise concluída",
        },
        certificationMatch: {
          compatible: !!certMatchObj["compatible"],
          explanation: toText(certMatchObj["explanation"]) || "Análise concluída",
        },
        differentials: diffsArray.map((item) => ({
          text: toText(asRecord(item)["text"]),
          met: !!asRecord(item)["met"],
        })),
      };

      let semPoints = 0;
      if (!eduRequired) {
        if (semanticAnalysisResult.titleMatch.compatible) semPoints += 70;
        if (semanticAnalysisResult.certificationMatch.compatible) semPoints += 15;
      } else {
        if (semanticAnalysisResult.titleMatch.compatible) semPoints += 45;
        if (eduCompatible) semPoints += 35;
        if (semanticAnalysisResult.certificationMatch.compatible) semPoints += 10;
      }

      const totalDiffs = semanticAnalysisResult.differentials.length;
      if (totalDiffs > 0) {
        const metDiffs = semanticAnalysisResult.differentials.filter((d: { met: boolean }) => d.met).length;
        semPoints += Math.round((metDiffs / totalDiffs) * 15);
      } else if (semanticAnalysisResult.titleMatch.compatible) {
        semPoints += 15;
      }

      const calculatedSemScore = Math.min(100, semPoints);
      const initialSemanticScore = data.currentOptimized?.semanticScore ?? 0;
      semanticScore = Math.max(initialSemanticScore, calculatedSemScore);
    } catch (e) {
      console.warn("Análise semântica fallback:", e);
      semanticScore = data.currentOptimized?.semanticScore ?? mathScore;
    }
  }

  const rawOptimizedScore = Math.round(mathScore * WEIGHT_MATHEMATICAL + semanticScore * WEIGHT_SEMANTIC);

  logAiInteraction("OPTIMIZE_SUMMARY", {
    allowCreativeAdaptation: allowCreative,
    isCorrectionMode,
    allCorrections,
    jobKeywords: {
      total: keywords.all.length,
      hardSkills: keywords.hardSkills,
      softSkills: keywords.softSkills,
    },
    mathematicalAnalysis: {
      matchedKeywordsCount: mathResult.matchedKeywords.length,
      matchedKeywords: mathResult.matchedKeywords,
      missingKeywordsCount: mathResult.missingKeywords.length,
      missingKeywords: mathResult.missingKeywords,
      rawMathScorePercent: mathScore,
      weightedMathContribution: mathScore * WEIGHT_MATHEMATICAL,
    },
    semanticAnalysis: {
      titleMatch: semanticAnalysisResult?.titleMatch,
      educationMatch: semanticAnalysisResult?.educationMatch,
      certificationMatch: semanticAnalysisResult?.certificationMatch,
      differentials: semanticAnalysisResult?.differentials,
      rawSemanticScorePercent: semanticScore,
      weightedSemanticContribution: semanticScore * WEIGHT_SEMANTIC,
    },
    finalCalculation: {
      formula: "(MathScore * 0.80) + (SemanticScore * 0.20)",
      arithmeticDetails: `${mathScore} * 0.80 (${mathScore * 0.8}) + ${semanticScore} * 0.20 (${semanticScore * 0.2}) = ${mathScore * 0.8 + semanticScore * 0.2}`,
      finalScoreRoundedPercent: rawOptimizedScore,
    },
  });

  const effectiveOriginalScore =
    typeof data.currentOptimized?.matchScore === "number"
      ? data.currentOptimized.matchScore
      : typeof data.currentOptimized?.originalMatchScore === "number"
        ? data.currentOptimized.originalMatchScore
        : originalMatchScore;

  let finalCalculatedScore = Math.min(100, Math.max(0, rawOptimizedScore));
  let finalExplanation = isCorrectionMode
    ? toText(firstValue(asRecord(raw), ["explanation", "explicacao", "reasoning", "raciocinio"]))
    : "";

  const isScoreRegressed = finalCalculatedScore <= effectiveOriginalScore;

  if (isScoreRegressed) {
    finalCalculatedScore = effectiveOriginalScore;
    finalExplanation = "Seu currículo original já apresenta o melhor nível de alinhamento e otimização para os requisitos declarados desta vaga.";
  }

  const baseSummary = data.currentOptimized?.optimizedSummary || data.profile.summary || "";
  const baseExperiences = data.currentOptimized?.optimizedExperiences || data.profile.experiences.map((exp) => ({
    company: exp.company || "",
    role: exp.role || "",
    period: exp.period || "",
    bullets: (exp.description || "").split("\n").filter(Boolean),
  }));
  const baseCertifications = data.currentOptimized?.optimizedCertifications || optimizedCertifications;
  const baseSkills = data.currentOptimized?.prioritizedSkills || prioritizedSkills;

  return {
    matchScore: finalCalculatedScore,
    originalMatchScore: Math.min(100, Math.max(0, effectiveOriginalScore)),
    mathScore: isScoreRegressed && originalResult ? originalResult.mathScore : mathScore,
    semanticScore,
    semanticAnalysis: semanticAnalysisResult,
    matchedKeywords: isScoreRegressed && (data.currentOptimized?.matchedKeywords || originalResult?.matchedKeywords)
      ? (data.currentOptimized?.matchedKeywords || originalResult.matchedKeywords)
      : mathResult.matchedKeywords,
    missingKeywords: isScoreRegressed && (data.currentOptimized?.missingKeywords || originalResult?.missingKeywords)
      ? (data.currentOptimized?.missingKeywords || originalResult.missingKeywords)
      : mathResult.missingKeywords,
    explanation: finalExplanation,
    optimizedSummary: isScoreRegressed ? baseSummary : optimizedSummary,
    optimizedExperiences: isScoreRegressed ? baseExperiences : optimizedExperiences,
    optimizedCertifications: isScoreRegressed ? baseCertifications : optimizedCertifications,
    prioritizedSkills: isScoreRegressed ? baseSkills : prioritizedSkills,
    recommendations: toTextArray(
      firstValue(asRecord(raw), ["recommendations", "recomendacoes", "sugestoes"]),
    ),
  };
}
