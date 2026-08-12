/**
 * MÓDULO: ats-optimizer.ts
 * O QUE FAZ: Reescreve e melhora o texto do currículo com a ajuda da IA para encaixar na vaga,
 * realizando ajustes pontuais ou otimizações mantendo o limite recomendado de 2 páginas.
 */

import { z } from "zod";
import type { Certification, Education, Language } from "./resume-types";
import {
  extractJson,
  asRecord,
  firstValue,
  toText,
  toTextArray,
  normalizeForSearch,
  splitBullets,
  parseDateScore,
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

/**
 * Filtra e ranqueia certificações por relevância para a vaga, carga horária e data.
 * - Mantém apenas as que têm relação semântica com keywords da vaga.
 * - Máximo de 5 certificações.
 * - Saída em ordem cronológica decrescente (mais recente primeiro).
 * - Sem restrição de gap: certificações podem ser removidas livremente.
 */
function filterAndRankCertifications(
  certifications: Certification[],
  keywords: JobKeywords
): Certification[] {
  if (!certifications || certifications.length === 0) return [];

  const allKeywords = keywords.all.map((k) => normalizeForSearch(k));

  const relevant = certifications.filter((cert) => {
    const certText = normalizeForSearch(
      [cert.name, cert.issuer, cert.description].filter(Boolean).join(" ")
    );

    // Helper para buscar palavra inteira (evita que 'git' case dentro de 'digital')
    const matchExactWord = (text: string, kw: string): boolean => {
      const normKw = normalizeForSearch(kw);
      if (!normKw || normKw.length < 3) return false;
      const escaped = normKw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(?:^|[^a-z0-9+#.-])${escaped}(?:$|[^a-z0-9+#.-])`, "i");
      return regex.test(text);
    };

    // 1. Verifica se tem correspondência com alguma palavra-chave técnica/funcional da vaga
    const hasKeyword = keywords.all.some((kw) => matchExactWord(certText, kw));

    if (hasKeyword) return true;

    // 2. Se não tem palavra-chave exata, verifica se tem relação direta com a área técnica da vaga (dev, software, TI, dados, etc.)
    // ATENÇÃO: NUNCA considere "design" puro/isolado como área técnica de dev, a menos que venha com termos de código/web/software.
    const isTechOrDevRelated = /(dev|desenvolv|software|program|codigo|code|web|backend|back-end|frontend|front-end|fullstack|full-stack|banco|dados|data|cloud|aws|docker|git|api|linu|sys|infra|computa|tecnologia)/i.test(certText);

    return isTechOrDevRelated;
  });

  if (relevant.length === 0) return [];

  const parseWorkload = (w?: string): number => {
    if (!w) return 0;
    const num = parseFloat(w.replace(/[^\d.]/g, ""));
    return isNaN(num) ? 0 : num;
  };

  const parseYear = (d?: string): number => {
    if (!d) return 0;
    const match = d.match(/(\d{4})/);
    return match ? parseInt(match[1], 10) : 0;
  };

  const matchExactWordInText = (text: string, kw: string): boolean => {
    const normKw = normalizeForSearch(kw);
    if (!normKw || normKw.length < 3) return false;
    const escaped = normKw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:^|[^a-z0-9+#.-])${escaped}(?:$|[^a-z0-9+#.-])`, "i");
    return regex.test(text);
  };

  const ranked = [...relevant].sort((a, b) => {
    const aText = normalizeForSearch([a.name, a.issuer, a.description].filter(Boolean).join(" "));
    const bText = normalizeForSearch([b.name, b.issuer, b.description].filter(Boolean).join(" "));

    const aMatchCount = keywords.all.filter((kw) => matchExactWordInText(aText, kw)).length;
    const bMatchCount = keywords.all.filter((kw) => matchExactWordInText(bText, kw)).length;

    // Prioridade 1: Maior quantidade de palavras-chave da vaga casadas
    if (bMatchCount !== aMatchCount) {
      return bMatchCount - aMatchCount;
    }

    // Prioridade 2: Carga horária
    const wDiff = parseWorkload(b.workload) - parseWorkload(a.workload);
    if (wDiff !== 0) return wDiff;

    // Prioridade 3: Data mais recente (considerando Mês/Ano e Ano)
    return parseDateScore(b.issueDate) - parseDateScore(a.issueDate);
  });

  const selected = ranked.slice(0, 5);
  const excessCerts = ranked.slice(5);

  // Se houver certificações excedentes que possuem palavras-chave da vaga, extrai os termos para reinjetar em competências
  const excessKeywords: string[] = [];
  for (const cert of excessCerts) {
    const certText = normalizeForSearch([cert.name, cert.issuer, cert.description].filter(Boolean).join(" "));
    for (const kw of keywords.all) {
      if (matchExactWordInText(certText, kw)) {
        if (!excessKeywords.includes(kw)) {
          excessKeywords.push(kw);
        }
      }
    }
  }

  // Reordena as selecionadas para exibição: cronológica decrescente rígida por data de emissão
  const finalSelected = selected.sort((a, b) => parseDateScore(b.issueDate) - parseDateScore(a.issueDate));
  
  // Mapeia justificativas de cada certificação selecionada para registro de auditoria nos logs
  const selectedDetails = finalSelected.map((cert) => {
    const certText = normalizeForSearch([cert.name, cert.issuer, cert.description].filter(Boolean).join(" "));
    const matchedKws: string[] = [];
    for (const kw of keywords.all) {
      if (matchExactWordInText(certText, kw)) {
        if (!matchedKws.includes(kw)) {
          matchedKws.push(kw);
        }
      }
    }
    const workload = parseWorkload(cert.workload);
    const year = parseYear(cert.issueDate);

    let reason = "";
    if (matchedKws.length > 0) {
      reason = `Mantida por conter ${matchedKws.length} palavra(s)-chave da vaga: [${matchedKws.join(", ")}]`;
    } else {
      reason = `Mantida por ter relação técnica direta com a área da vaga`;
    }
    reason += ` | Carga horária: ${workload}h, Ano: ${year}`;

    return {
      name: cert.name,
      issuer: cert.issuer,
      issueDate: cert.issueDate,
      workload: cert.workload,
      matchedKeywords: matchedKws,
      reason,
    };
  });

  // Anexa os termos salvos como propriedade estática no array de resultado
  (finalSelected as any).preservedKeywords = excessKeywords;
  (finalSelected as any).selectedDetails = selectedDetails;

  return finalSelected;
}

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

REGRAS DE EXECUÇÃO DA CORREÇÃO SOLICITADA PELO USUÁRIO:
1. EXECUTE A SOLICITAÇÃO DIRETA: Realize exatamente a alteração, adição, remoção ou reescrita solicitada na instrução ativa do usuário.
2. INCORPORAÇÃO DE TERMOS E SIGLAS: Se o usuário pedir para acrescentar um termo ou sigla (ex: "Docker", "Python" ou "Scrum"), analise o currículo e insira o termo de forma fluida, natural e gramaticalmente correta ONDE FIZER MAIS SENTIDO (seja nos bullets de experiências relevantes, nas competências ou no resumo). NUNCA insira os caracteres de aspas dentro do texto final do currículo.
3. NÃO INVENTE DADOS NÃO SOLICITADOS: Altere apenas o que foi solicitado pelo usuário. Não crie empresas, diplomas ou cargos fictícios sem pedido do usuário.
4. REMOÇÃO DE TERMOS: Se o usuário pediu para remover um termo, remova-o rigorosamente de todos os textos e do array "prioritizedSkills".
5. RESPOSTA AO USUÁRIO: No campo "explanation", descreva de forma amigável e direta qual alteração foi efetuada no currículo em resposta à solicitação.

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

CERTIFICAÇÕES — REGRA ABSOLUTA: É PROIBIDO alterar, reescrever, traduzir ou criar certificações. Retorne-as exatamente como fornecidas no perfil do candidato ou omita-as. O sistema faz a filtragem por relevância automaticamente.

REGRAS DE OTIMIZAÇÃO:

${allowCreative
  ? `MODO ADAPTATIVO:
- Você PODE incorporar competências e ferramentas ausentes nos bullets se houver verossimilhança real com o perfil.`
  : `MODO FACTUAL E ESTRATÉGICO (SEGURANÇA MÁXIMA):
- PRESERVAÇÃO INTEGRAL DE FATOS: Mantenha estritamente as qualificações, ferramentas, metodologias, linguagens e atividades informadas pelo candidato.
- PROIBIDO INVENTAR OU DEDUZIR METODOLOGIAS, FERRAMENTAS OU EXPERIÊNCIAS NÃO DECLARADAS: É ESTRITAMENTE PROIBIDO adicionar metodologias (ex: Metodologias Ágeis, Scrum, Kanban), softwares, linguagens, ferramentas específicas ou atribuições operacionais que o candidato NUNCA declarou ter realizado no perfil original.
- MANTENHA APENAS O QUE CONSTA NO PERFIL: Se a vaga exigir uma metodologia ou competência que não existe no perfil do candidato, NUNCA adicione essa competência no texto do currículo nem na lista "prioritizedSkills". Deixe a palavra-chave constar como ausente.`}

${ignoredKeywords.length > 0 ? `TERMOS REMOVIDOS PELO USUÁRIO (NUNCA INCLUIR NO TEXTO): [${ignoredKeywords.join(", ")}].` : ""}

INSTRUÇÕES DE REESCRITA:

TOM E LINGUAGEM (OBRIGATÓRIO):
- Use linguagem IMPESSOAL e AFIRMATIVA em todo o currículo. NUNCA use primeira pessoa ("eu desenvolvi", "criei") nem terceira pessoa ("o profissional conduziu").
- Use construções nominalizadas e impessoais (ex: "Gerenciamento de processos...", "Elaboração de relatórios...").
- PROIBIDO CLICHÊS E EXPRESSÕES REDUNDANTES NO RESUMO:
  * É ESTRITAMENTE PROIBIDO usar frases como "Profissional em transição para a área de...", "Buscando transição de carreira...", ou "Em mudança de área...".
  * É ESTRITAMENTE PROIBIDO usar a expressão redundante "sólida formação" (ex: NUNCA escreva "sólida formação acadêmica"). Cite a formação diretamente (ex: "Formação em área técnica", "Bacharelado"). O termo "sólida" aplica-se apenas a experiência ou vivência prática real, nunca a diplomas/formações acadêmicas. Apresente o profissional diretamente pelas suas competências reais, formação e entregas concretas.

COERÊNCIA E FIDELIDADE DE PAPEL (CRÍTICO E INVIOLÁVEL):
- DIFERENÇIAÇÃO ENTRE DESENVOLVIMENTO DE FERRAMENTAS E OPERAÇÃO DE NEGÓCIOS: Desenvolver sistemas, dashboards, automações ou infraestruturas para apoiar uma área (ex: tráfego pago, CRM, vendas, saúde, financeiro) NÃO significa que o candidato operava, gerenciava ou configurava essa área diretamente. Mantenha a descrição estritamente focada na construção/suporte do sistema de software. É PROIBIDO reescrever alterando o papel para operação direta da área final (ex: NUNCA diga que ele configurava campanhas se ele apenas criou o dashboard de dados).

CONCISÃO E QUALIDADE DE CONTEÚDO (OBRIGATÓRIO):
- Seja conciso e direto.
- MÁXIMO de 3 a 4 bullets curtos por experiência.
- Resumo profissional com no máximo 4 linhas.
- Priorize qualidade e relevância sobre quantidade. Bullets genéricos ou pouco relevantes para a vaga devem ser omitidos.

- ORDENAÇÃO: optimizedExperiences em ordem cronológica DECRESCENTE (mais recente primeiro).
- Responda em português brasileiro.`;

    // Envia o perfil completo (com todas as experiências cadastradas) para a IA analisar a relevância de cada uma
    const optimizedProfilePayload = {
      ...data.profile,
      experiences: data.profile.experiences || [],
    };

    prompt = `PERFIL DO USUÁRIO (todas as experiências fornecidas):
${JSON.stringify(optimizedProfilePayload, null, 2)}

DESCRIÇÃO DA VAGA:
${data.jobDescription}

REGRAS DE FILTRAGEM E MANUTENÇÃO DE EXPERIÊNCIAS (OBRIGATÓRIO):
- MANUTENÇÃO INTEGRAL DAS 3 PRIMEIRAS EXPERIÊNCIAS (INVIOLÁVEL): As 3 experiências profissionais mais recentes (as 3 primeiras da lista do perfil) DEVEM SER MANTIDAS INTEGRALMENTE, mesmo que sejam concomitantes/simultâneas ou possuam menor relevância técnica direta. É ESTRITAMENTE PROIBIDO omitir qualquer uma das 3 primeiras experiências.
- FILTRAGEM A PARTIR DA 4ª EXPERIÊNCIA: A partir da 4ª experiência profissional em diante (da 4ª em diante do perfil):
  * EXPERIÊNCIAS CONCOMITANTES / SIMULTÂNEAS: Se houver múltiplas experiências ocorrendo no mesmo período de tempo, você PODE OMITIR aquelas que forem irrelevantes para a vaga, desde que mantida pelo menos uma experiência representativa que cubra aquele período temporal.
  * PRESERVAÇÃO DE CONTINUIDADE CRONOLÓGICA (SEM GAPS): NUNCA remova uma experiência a partir da 4ª se a sua omissão deixar um período de tempo totalmente descoberto na linha do tempo.
- RELEVÂNCIA NOS BULLETS: Ajuste os bullets das experiências mantidas para focar nas competências e palavras-chave da vaga.

PALAVRAS-CHAVE DA VAGA A INCORPORAR:
- PALAVRAS-CHAVE JÁ PRESENTES (DESTACAR E MANTER): [${originalResult.matchedKeywords.join(", ")}]
${allowCreative ? `- MODO ADAPTAÇÃO CRIATIVA ATIVO: Você PODE E DEVE incorporar organicamente nos bullets e no resumo as seguintes PALAVRAS-CHAVE AUSENTES DA VAGA: [${missingHard.concat(missingSoft).join(", ")}], expandindo o escopo das entregas e atividades de forma plausível, SEM alterar nomes de cargos ou empresas.` : `- PROIBIDO ADICIONAR NOVAS FERRAMENTAS ESPECÍFICAS: Mantenha apenas as competências declaradas pelo candidato.`}
- FILTRAGEM RIGOROSA DE COMPETÊNCIAS (prioritizedSkills): Na lista de competências priorizadas, inclua SOMENTE as Hard e Soft Skills do candidato que sejam DIRETAMENTE RELEVANTES para a vaga. Descarte e omita qualquer competência declarada no perfil que não tenha relação com o contexto técnico ou funcional da vaga.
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

    const rawExperiencesList = Array.isArray(rawExperiences) ? rawExperiences : [];
    const aiExperiencesMap = new Map<string, { company: string; role: string; period: string; bullets: string[] }>();

    for (const item of rawExperiencesList) {
      const source = asRecord(item);
      const fallback = normalizeExperience(item);
      const company = toText(firstValue(source, ["company", "empresa"])) || fallback.company;
      const role = toText(firstValue(source, ["role", "cargo", "title", "position"])) || fallback.role;
      const period = toText(firstValue(source, ["period", "periodo", "date", "dates"])) || fallback.period;
      const bullets = toTextArray(
        firstValue(source, [
          "bullets",
          "bulletPoints",
          "responsibilities",
          "responsabilidades",
          "achievements",
        ]),
      );
      const isMostRecent = rawExperiencesList.indexOf(item) === 0;
      const rawBullets = bullets.length > 0 ? bullets : splitBullets(description);
      const maxBullets = isMostRecent ? 6 : 4;
      const cleanBullets = rawBullets.slice(0, maxBullets).map((b) => b.replace(/^[\s•*-]+/, "").replace(/^[.\s]+/, "").trim()).filter(Boolean);

      const key = normalizeForSearch(`${role} ${company}`);
      aiExperiencesMap.set(key, { company, role, period, bullets: cleanBullets });
    }

    // Processa TODAS as experiências originais do perfil do usuário para garantir CONTINUIDADE SEM GAPS.
    // Se a IA poliu a experiência, usa a versão polida. Se a IA omitiu uma experiência intermediária, usa a versão original tratada.
    const allProfileExps = (data.profile.experiences || []).map((exp) => {
      const fallback = normalizeExperience(exp);
      const key = normalizeForSearch(`${fallback.role} ${fallback.company}`);
      const aiVersion = aiExperiencesMap.get(key);

      if (aiVersion && (aiVersion.bullets.length > 0 || aiVersion.role || aiVersion.company)) {
        return aiVersion;
      }

      const rawBullets = splitBullets(fallback.description).slice(0, 4);
      const cleanBullets = rawBullets.map((b) => b.replace(/^[\s•*-]+/, "").replace(/^[.\s]+/, "").trim()).filter(Boolean);

      return {
        company: fallback.company,
        role: fallback.role,
        period: fallback.period,
        bullets: cleanBullets,
      };
    }).filter((exp) => exp.company || exp.role || exp.bullets.length > 0);

    const parsedExperiences = allProfileExps;

  const rawCertifications = firstValue(asRecord(raw), [
    "relevantCertifications",
    "optimizedCertifications",
    "certifications",
    "certificacoes",
  ]);

  // A IA não altera certificações — usamos sempre os dados originais do perfil como base.
  // O filtro de relevância e ranking (filterAndRankCertifications) é aplicado de forma determinística.
  let optimizedCertifications: Certification[] = [];
  if (Array.isArray(data.profile.certifications)) {
    optimizedCertifications = data.profile.certifications
      .filter((c) => (c.name && c.name.trim().length > 0) || (c.description && c.description.trim().length > 0))
      .map((c) => ({
        name: c.name || "",
        issuer: c.issuer || "",
        issueDate: c.issueDate || "",
        description: c.description || "",
        workload: c.workload || "",
      }));
  } else if (typeof data.profile.certifications === "string" && data.profile.certifications.trim()) {
    optimizedCertifications = data.profile.certifications
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => ({ name: line.trim(), issuer: "", issueDate: "", description: "", workload: "" }));
  }

  // Aplica filtro inteligente: relevância para a vaga → max 5 → cronológica decrescente
  optimizedCertifications = filterAndRankCertifications(optimizedCertifications, keywords);

  const getCertificationsLength = (certs: Certification[]) => {
    return certs.reduce(
      (acc, cert) =>
        acc +
        (cert.name || "").length +
        (cert.issuer || "").length +
        (cert.issueDate || "").length +
        (cert.workload || "").length +
        (cert.description || "").length +
        40,
      0
    );
  };

  const getLanguagesLength = (languages?: Array<{ language?: string; level?: string }>) => {
    if (!Array.isArray(languages)) return 0;
    return languages.reduce(
      (acc, l) => acc + (l.language || "").length + (l.level || "").length + 10,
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
    summary: string,
    skills: string[]
  ) => {
    const staticContentLength =
      (summary || "").length +
      getEducationLength(data.profile.education) +
      getCertificationsLength(optimizedCertifications) +
      getLanguagesLength(data.profile.languages) +
      skills.join(", ").length +
      (data.profile.name || "").length +
      (data.profile.email || "").length +
      (data.profile.phone || "").length +
      (data.profile.location || "").length +
      (data.profile.linkedin || "").length +
      (data.profile.portfolio || "").length +
      350;

    const MAX_TOTAL_CHARS = 5800;
    let currentExps = [...exps];

    const getExpsLength = (list: typeof currentExps) =>
      list.reduce(
        (acc, exp) =>
          acc + exp.company.length + exp.role.length + exp.period.length + exp.bullets.join(" ").length + 80,
        0
      );

    // Fase 1: Remover experiências mais antigas até caber
    while (currentExps.length > 1 && staticContentLength + getExpsLength(currentExps) > MAX_TOTAL_CHARS) {
      currentExps.pop();
    }

    // Fase 2: Se ainda excede, reduzir bullets das experiências mais antigas (de trás para frente)
    for (let i = currentExps.length - 1; i >= 0 && staticContentLength + getExpsLength(currentExps) > MAX_TOTAL_CHARS; i--) {
      while (currentExps[i].bullets.length > 2 && staticContentLength + getExpsLength(currentExps) > MAX_TOTAL_CHARS) {
        currentExps[i].bullets.pop();
      }
    }

    return currentExps;
  };

  let optimizedExperiences = parsedExperiences;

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

  // Intersecção de Segurança: Mantém competências que a IA selecionou E que existem originalmente no perfil do usuário.
  // No Modo Criativo (allowCreative), também aceita as palavras-chave ausentes que foram incorporadas.
  let prioritizedSkills: string[] = [];

  if (rawSkills.length > 0) {
    const profileNormalizedMap = new Map<string, string>();
    for (const skill of baseSkillsList) {
      profileNormalizedMap.set(normalizeForSearch(skill), skill);
    }

    const selectedSkills = new Set<string>();
    for (const aiSkill of rawSkills) {
      const normAiSkill = normalizeForSearch(aiSkill);
      let matched = false;
      // Busca correspondência exata ou parcial com o perfil original
      for (const [normProfileSkill, originalSkill] of profileNormalizedMap.entries()) {
        if (normProfileSkill === normAiSkill || normProfileSkill.includes(normAiSkill) || normAiSkill.includes(normProfileSkill)) {
          selectedSkills.add(originalSkill);
          matched = true;
        }
      }

      // No modo criativo ou no modo de correção, aceita a habilidade explicitamente retornada/adicionada pela IA
      if (!matched && (allowCreative || isCorrectionMode)) {
        selectedSkills.add(aiSkill);
      }
    }

    prioritizedSkills = Array.from(selectedSkills);
  }

  // Se a IA não retornou nenhuma competência válida ou falhou, usa a lista base limpa como fallback
  if (prioritizedSkills.length === 0) {
    prioritizedSkills = baseSkillsList;
  }

  // Se houver palavras-chave provenientes de certificações excedentes (que não couberam nas 5 exibições), preserva em Competências
  const certPreserved = (optimizedCertifications as any).preservedKeywords;
  if (Array.isArray(certPreserved) && certPreserved.length > 0) {
    for (const kw of certPreserved) {
      if (!prioritizedSkills.some((s) => s.toLowerCase().trim() === kw.toLowerCase().trim())) {
        prioritizedSkills.push(kw);
      }
    }
  }

  // Aplica trim de experiências APÓS calcular skills para considerar o espaço real
  optimizedExperiences = trimExperiencesToFitTwoPages(optimizedExperiences, optimizedSummary, prioritizedSkills);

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
  let semanticAnalysisResult: any = data.currentOptimized?.semanticAnalysis || {
    titleMatch: { compatible: false, explanation: "Análise concluída" },
    educationMatch: { required: true, compatible: false, explanation: "Análise concluída" },
    certificationMatch: { compatible: false, level: "none", explanation: "Análise concluída" },
    languageMatch: { required: false, compatible: false, level: "none", explanation: "Análise concluída" },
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
              [c.name, c.issuer ? `por ${c.issuer}` : "", c.issueDate, c.workload ? c.workload : "", c.description]
                .filter(Boolean)
                .join(" ")
            )
            .filter(Boolean)
            .join("; ")
        : data.profile.certifications || "Não informadas";

      const optLangs = Array.isArray(data.profile.languages) && data.profile.languages.length > 0
        ? data.profile.languages
            .map((l: Language) => [l.language, l.level ? `(${l.level})` : ""].filter(Boolean).join(" "))
            .filter(Boolean)
            .join("; ")
        : "Não informados";

      const semanticSystem = `Você é um especialista em recrutamento orientando um candidato a vaga.
Sua tarefa é analisar o alinhamento SEMÂNTICO entre o perfil do candidato e a vaga anunciada.

Retorne SOMENTE um JSON válido no formato:
{
  "titleMatch": { "compatible": true, "explanation": "Explicação para o candidato" },
  "educationMatch": { "required": true, "compatible": true, "explanation": "Explicação para o candidato" },
  "certificationMatch": {
    "compatible": true,
    "level": "full",
    "explanation": "Explicação para o candidato"
  },
  "languageMatch": {
    "required": true,
    "compatible": true,
    "level": "meets",
    "explanation": "Explicação para o candidato"
  },
  "differentials": [ { "text": "Diferencial", "met": true } ]
}

Valores válidos para certificationMatch.level:
- "none": candidato não possui certificações relacionadas à vaga
- "partial": possui certificações relacionadas, mas não as exigidas especificamente
- "full": possui exatamente as certificações exigidas
- "exceeds": possui as exigidas e outras adicionais relevantes acima do pedido

Valores válidos para languageMatch.level:
- "none": nenhum idioma relevante declarado
- "below": possui o idioma mas em nível inferior ao exigido
- "meets": possui o idioma no nível exigido
- "exceeds": possui o idioma em nível superior ao exigido (ex: vaga pede básico, tem fluente)

Se a vaga não mencionar idioma nenhum, defina languageMatch.required como false e level como "none".
Compare os níveis de idioma usando a escala: básico < intermediário < avançado < fluente < nativo.`;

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
- Idiomas: ${optLangs}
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
      const langMatchObj = asRecord(semRaw["languageMatch"] ?? {});
      const diffsArray = Array.isArray(semRaw["differentials"]) ? semRaw["differentials"] : [];

      const eduRequired = eduMatchObj["required"] !== undefined ? !!eduMatchObj["required"] : true;
      const eduCompatible = !!eduMatchObj["compatible"];
      const langRequired = langMatchObj["required"] !== undefined ? !!langMatchObj["required"] : false;
      const certLevelRaw = toText(certMatchObj["level"]);
      const certLevel = (["none", "partial", "full", "exceeds"] as const).includes(certLevelRaw as any)
        ? (certLevelRaw as "none" | "partial" | "full" | "exceeds")
        : (!!certMatchObj["compatible"] ? "partial" : "none") as "none" | "partial" | "full" | "exceeds";
      const langLevelRaw = toText(langMatchObj["level"]);
      const langLevel = (["none", "below", "meets", "exceeds"] as const).includes(langLevelRaw as any)
        ? (langLevelRaw as "none" | "below" | "meets" | "exceeds")
        : "none" as "none" | "below" | "meets" | "exceeds";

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
          compatible: certLevel !== "none",
          level: certLevel,
          explanation: toText(certMatchObj["explanation"]) || "Análise concluída",
        },
        languageMatch: {
          required: langRequired,
          compatible: langLevel === "meets" || langLevel === "exceeds",
          level: langLevel,
          explanation: toText(langMatchObj["explanation"]) || "Análise concluída",
        },
        differentials: diffsArray.map((item) => ({
          text: toText(asRecord(item)["text"]),
          met: !!asRecord(item)["met"],
        })),
      };

      // Pontuação semântica granular (máx 100, representa 20% da nota final)
      let semPoints = 0;

      const certPts = (level: "none" | "partial" | "full" | "exceeds", eduReq: boolean): number => {
        if (level === "exceeds") return eduReq ? 10 : 15;
        if (level === "full")    return eduReq ?  8 : 12;
        if (level === "partial") return eduReq ?  3 :  5;
        return 0;
      };

      const langPts = (level: "none" | "below" | "meets" | "exceeds", required: boolean): number => {
        if (!required) return 0;
        if (level === "exceeds") return 10;
        if (level === "meets")   return  8;
        return 0;
      };

      if (!eduRequired) {
        if (semanticAnalysisResult.titleMatch.compatible) semPoints += 55;
        semPoints += certPts(semanticAnalysisResult.certificationMatch.level, false);
        semPoints += langPts(semanticAnalysisResult.languageMatch.level, langRequired);
      } else {
        if (semanticAnalysisResult.titleMatch.compatible) semPoints += 35;
        if (eduCompatible) semPoints += 30;
        semPoints += certPts(semanticAnalysisResult.certificationMatch.level, true);
        semPoints += langPts(semanticAnalysisResult.languageMatch.level, langRequired);
      }

      const totalDiffs = semanticAnalysisResult.differentials.length;
      if (totalDiffs > 0) {
        const metDiffs = semanticAnalysisResult.differentials.filter((d: { met: boolean }) => d.met).length;
        const diffMax = !eduRequired ? 20 : 15;
        semPoints += Math.round((metDiffs / totalDiffs) * diffMax);
      } else if (semanticAnalysisResult.titleMatch.compatible) {
        semPoints += !eduRequired ? 20 : 15;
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
    certificationSelectionDetails: (optimizedCertifications as any).selectedDetails || [],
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
  let finalExplanation = toText(firstValue(asRecord(raw), ["explanation", "explicacao", "reasoning", "raciocinio"]));

  const isScoreRegressed = finalCalculatedScore <= effectiveOriginalScore;

  if (isScoreRegressed && !isCorrectionMode) {
    finalCalculatedScore = effectiveOriginalScore;
    finalExplanation = "O perfil original já apresenta o melhor nível de alinhamento com a vaga. Foram aplicados os filtros de relevância e limite de tamanho.";
  } else if (isCorrectionMode) {
    if (!finalExplanation) {
      finalExplanation = "Ajuste cirúrgico realizado conforme solicitado.";
    }
  }

  const baseSummary = data.currentOptimized?.optimizedSummary || data.profile.summary || "";
  
  // T011: Formatação por limite total de caracteres e limite de 4 bullets por experiência no fallback
  const matchedKws = (isScoreRegressed && !isCorrectionMode) && (data.currentOptimized?.matchedKeywords || originalResult?.matchedKeywords)
    ? (data.currentOptimized?.matchedKeywords || originalResult.matchedKeywords)
    : mathResult.matchedKeywords;

  // baseCertifications: aplica filtro no caminho fallback também
  let baseCertifications = filterAndRankCertifications(
    Array.isArray(data.currentOptimized?.optimizedCertifications)
      ? data.currentOptimized.optimizedCertifications
      : optimizedCertifications,
    keywords
  );
  let baseSkills = [...prioritizedSkills];

  // Prepara todas as experiências em formato estruturado limitando a no máximo 4 bullets por experiência
  let baseExperiences = (data.currentOptimized?.optimizedExperiences || (data.profile.experiences || []).map((exp) => {
    const rawBullets = (exp.description || "")
      .split("\n")
      .map((b) => b.trim())
      .filter((b) => b.length > 0)
      .map((b) => b.replace(/^[-•*]\s*/, ""));

    return {
      company: exp.company || "",
      role: exp.role || "",
      period: exp.period || "",
      bullets: rawBullets,
    };
  })).map((exp) => {
    if (exp.bullets.length <= 4) return exp;

    // Se houver mais de 4 bullets, aplica a regra de eliminação inteligente:
    const keptBullets: string[] = [];
    const excessBullets: string[] = [];

    // Separa os bullets entre os que contêm palavras-chave e os que não contêm
    for (const bullet of exp.bullets) {
      const lowerBullet = bullet.toLowerCase();
      const hasKeyword = matchedKws.some((kw) => lowerBullet.includes(kw.toLowerCase()));
      if (hasKeyword) {
        keptBullets.push(bullet);
      } else {
        excessBullets.push(bullet);
      }
    }

    let finalBullets: string[] = [];
    if (keptBullets.length <= 4) {
      // Mantém os que têm palavra-chave e preenche com os excedentes sem palavra-chave até dar 4
      finalBullets = [...keptBullets, ...excessBullets.slice(0, 4 - keptBullets.length)];
    } else {
      // Se TODOS os bullets (ou mais de 4) contêm palavra-chave:
      // Mantém os 4 primeiros e descarta os últimos do final
      finalBullets = keptBullets.slice(0, 4);
      const discardedBullets = keptBullets.slice(4);

      // Adiciona as palavras-chave contidas nos bullets descartados à lista de Competências
      for (const discBullet of discardedBullets) {
        const lowerDisc = discBullet.toLowerCase();
        for (const kw of matchedKws) {
          if (lowerDisc.includes(kw.toLowerCase())) {
            if (!baseSkills.some((s) => s.toLowerCase() === kw.toLowerCase())) {
              baseSkills.push(kw);
            }
          }
        }
      }
    }

    return {
      ...exp,
      bullets: finalBullets,
    };
  });

  // Função auxiliar para calcular o total de caracteres do documento (inclui idiomas e certificações)
  const calculateTotalLength = (exps: typeof baseExperiences, skills: string[]) => {
    let total = baseSummary.length + skills.join(" ").length;
    total += getCertificationsLength(baseCertifications);
    total += getLanguagesLength(data.profile.languages);
    for (const exp of exps) {
      total += (exp.company || "").length + (exp.role || "").length + (exp.period || "").length;
      total += exp.bullets.join(" ").length;
    }
    return total;
  };

  const MAX_DOCUMENT_CHARACTERS = 5800; // Limite ajustado para preencher de forma ideal até 2 páginas A4

  // Se o total de caracteres ainda ultrapassar o limite de 2 páginas, remove experiências mais antigas do final da lista
  while (baseExperiences.length > 1 && calculateTotalLength(baseExperiences, baseSkills) > MAX_DOCUMENT_CHARACTERS) {
    const removedExp = baseExperiences.pop(); // Remove a mais antiga
    if (removedExp) {
      const removedText = `${removedExp.role} ${removedExp.company} ${removedExp.bullets.join(" ")}`.toLowerCase();
      for (const kw of matchedKws) {
        const normKw = kw.toLowerCase();
        if (removedText.includes(normKw)) {
          if (!baseSkills.some((s) => s.toLowerCase() === normKw)) {
            baseSkills.push(kw);
          }
        }
      }
    }
  }

  let rawExplanation = toText(firstValue(asRecord(raw), ["explanation", "explicacao", "reasoning", "raciocinio"]))
    .replace(/^RELATÓRIO DE AJUSTES DA OTIMIZAÇÃO:\s*/i, "")
    .replace(/\b(conforme diretriz obrigatoria|conforme diretrizes obrigatorias|diretriz obrigatoria|regras do prompt)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  let explanationReport = "";
  let correctionResponse = "";

  if (isCorrectionMode) {
    // Modo Correção Pontual:
    // 1. correctionResponse recebe a resposta direta da IA para o ajuste solicitado pelo usuário no chat.
    correctionResponse = rawExplanation || "Ajuste cirúrgico realizado conforme solicitado.";
    // 2. explanation (Relatório de Otimização no painel) MANTÉM a explicação original da otimização sem sobrescrever com a frase do chat.
    explanationReport = data.currentOptimized?.explanation || "Currículo otimizado com ajustes pontuais aplicados.";
  } else {
    // Modo Otimização Geral:
    // 1. explanation recebe o relatório geral do que a IA alterou e otimizou no currículo.
    explanationReport = isScoreRegressed
      ? "Seu currículo já possui alta aderência com os requisitos da vaga. Mantivemos a estrutura original e selecionamos as competências mais estratégicas para garantir uma apresentação concisa e de alto impacto."
      : (rawExplanation || "Análise e otimização concluídas com sucesso.");
    // 2. correctionResponse fica totalmente VAZIA (nada a exibir no chat de correções).
    correctionResponse = "";
  }

  return {
    matchScore: finalCalculatedScore,
    originalMatchScore: Math.min(100, Math.max(0, effectiveOriginalScore)),
    mathScore: (isScoreRegressed && !isCorrectionMode) && originalResult ? originalResult.mathScore : mathScore,
    semanticScore,
    semanticAnalysis: semanticAnalysisResult,
    matchedKeywords: (isScoreRegressed && !isCorrectionMode) && (data.currentOptimized?.matchedKeywords || originalResult?.matchedKeywords)
      ? (data.currentOptimized?.matchedKeywords || originalResult.matchedKeywords)
      : mathResult.matchedKeywords,
    missingKeywords: (isScoreRegressed && !isCorrectionMode) && (data.currentOptimized?.missingKeywords || originalResult?.missingKeywords)
      ? (data.currentOptimized?.missingKeywords || originalResult.missingKeywords)
      : mathResult.missingKeywords,
    explanation: explanationReport,
    correctionResponse: correctionResponse,
    optimizedSummary: (isScoreRegressed && !isCorrectionMode) ? baseSummary : optimizedSummary,
    optimizedExperiences: (isScoreRegressed && !isCorrectionMode) ? baseExperiences : optimizedExperiences,
    optimizedCertifications: (isScoreRegressed && !isCorrectionMode) ? baseCertifications : optimizedCertifications,
    prioritizedSkills: (isScoreRegressed && !isCorrectionMode) ? baseSkills : prioritizedSkills,
    recommendations: toTextArray(
      firstValue(asRecord(raw), ["recommendations", "recomendacoes", "sugestoes"]),
    ),
  };
}
