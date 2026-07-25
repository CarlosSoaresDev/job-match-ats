import { createServerFn } from "@tanstack/react-start";
import { generateText } from "ai";
import { z } from "zod";
import { getGeminiModel } from "./ai-gateway.server";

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
        entryKey.toLowerCase() === key.toLowerCase() &&
        entryValue !== undefined &&
        entryValue !== null,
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
    return Object.values(value as Record<string, unknown>)
      .map(toText)
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

function toTextArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(toText).filter(Boolean);
  const text = toText(value);
  if (!text) return [];
  return text
    .split(/\n|;|,(?=\s*[A-Za-z0-9])/)
    .map((item) => item.replace(/^[-*]\s*/, "").trim())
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
    toText(firstValue(exp, ["description", "descricao", "summary", "resumo"])) ||
    toText(
      firstValue(exp, [
        "bullets",
        "bulletPoints",
        "responsibilities",
        "responsabilidades",
        "achievements",
      ]),
    );
  return {
    company: toText(firstValue(exp, ["company", "empresa", "organization", "employer"])),
    role: toText(firstValue(exp, ["role", "cargo", "title", "position"])),
    period: toText(firstValue(exp, ["period", "periodo", "date", "dates", "duration"])),
    description,
  };
}

function normalizeProfile(value: unknown): z.infer<typeof ProfileSchema> {
  const root = asRecord(value);
  const profileRoot = asRecord(
    firstValue(root, ["profile", "perfil", "personal", "personalInfo"]),
  );
  const source = Object.keys(profileRoot).length > 0 ? { ...root, ...profileRoot } : root;
  const contact = asRecord(firstValue(source, ["contact", "contato", "contactInfo"]));
  const merged = { ...source, ...contact };

  const experiencesValue = firstValue(merged, [
    "experiences",
    "experience",
    "experiencias",
    "professionalExperience",
    "workExperience",
    "positions",
  ]);
  const experiences = Array.isArray(experiencesValue)
    ? experiencesValue
        .map(normalizeExperience)
        .filter((exp) => exp.company || exp.role || exp.description)
    : [];

  return {
    name: toText(firstValue(merged, ["name", "nome", "fullName", "nomeCompleto"])),
    email: toText(firstValue(merged, ["email", "e-mail", "mail"])),
    phone: toText(firstValue(merged, ["phone", "telefone", "celular", "mobile", "whatsapp"])),
    linkedin: normalizeUrl(
      firstValue(merged, [
        "linkedin",
        "linkedIn",
        "linkedinUrl",
        "linkedinURL",
        "profileUrl",
      ]),
    ),
    portfolio: normalizeUrl(
      firstValue(merged, ["portfolio", "github", "website", "site", "url"]),
    ),
    location: toText(firstValue(merged, ["location", "localizacao", "address", "endereco"])),
    summary: toText(
      firstValue(merged, ["summary", "resumo", "about", "sobre", "headline"]),
    ),
    experiences,
    education: toText(firstValue(merged, ["education", "educacao", "formacao", "academic"])),
    certifications: toText(
      firstValue(merged, ["certifications", "certificacoes", "licenses"]),
    ),
    skills: toText(
      firstValue(merged, ["skills", "competencias", "habilidades", "technologies"]),
    ),
  };
}

// ---------------------------------------------------------------------------
// NORMALIZAÇÃO DE TEXTO
// ---------------------------------------------------------------------------

function normalizeForSearch(value: string): string {
  if (!value) return "";
  return value
    .replace(/(\w+)-\s*[\r\n]+\s*(\w+)/g, "$1$2")
    .replace(/[\r\n]+/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+#.\-/ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractProfileText(profile: {
  summary?: string;
  experiences?: Array<{
    role?: string;
    company?: string;
    description?: string;
    bullets?: string[];
  }>;
  skills?: string;
  education?: string;
  certifications?: string;
}): string {
  const parts: string[] = [];
  if (profile.summary) parts.push(profile.summary);
  if (Array.isArray(profile.experiences)) {
    for (const exp of profile.experiences) {
      if (exp.role) parts.push(exp.role);
      if (exp.company) parts.push(exp.company);
      if (exp.description) parts.push(exp.description);
      if (Array.isArray(exp.bullets)) parts.push(exp.bullets.join(" "));
    }
  }
  if (profile.skills) parts.push(profile.skills);
  if (profile.education) parts.push(profile.education);
  if (profile.certifications) parts.push(profile.certifications);
  return parts.filter(Boolean).join(" ");
}

// ---------------------------------------------------------------------------
// EXTRAÇÃO DE PALAVRAS-CHAVE EM DOIS GRUPOS (Hard Skills + Soft Skills)
//
// HARD SKILLS: Ferramentas, tecnologias, frameworks, linguagens.
//   → Siglas ALL CAPS, compostos técnicos, CamelCase, maiúsculas mid-sentence.
//   → Em modo rigoroso, a IA NÃO pode adicionar estas se o candidato não as possui.
//
// SOFT SKILLS: Práticas, metodologias, competências comportamentais.
//   → Palavras com frequência ≥ 2 na vaga que não são hard skills.
//   → Em modo rigoroso, a IA PODE incorporar estas organicamente no texto.
// ---------------------------------------------------------------------------

/**
 * Lista exaustiva de ruído: preposições, artigos, conjunções, pronomes,
 * cidades, estados, verbos genéricos de RH e substantivos abstratos.
 */
const NOISE_WORDS = new Set<string>([
  // PT — artigos, preposições, conjunções, pronomes, advérbios
  "a","o","e","i","u","de","da","do","das","dos","em","no","na","nos","nas",
  "ao","aos","por","para","com","sem","sob","ante","apos","ate","per","via",
  "que","se","ou","mas","nem","pois","logo","porem","contudo","todavia","entao",
  "um","uns","uma","umas","seu","sua","seus","suas","meu","minha","meus","minhas",
  "nosso","nossa","nossos","nossas","este","esta","esses","essas","esse","isso",
  "aqui","la","ali","onde","quando","como","porque","quem","qual","quais",
  "quanto","quantos","quantas","mais","menos","bem","mal","muito","pouco","tao",
  "assim","tambem","ainda","ja","nao","sim","nenhum","nenhuma","todo","toda",
  "todos","todas","cada","outro","outra","outros","outras","mesmo","mesma",
  "propria","proprio","ha","ser","estar","fazer","poder","dever","querer","saber",
  "ver","vir","ir","dai","lhe","lhes","nos","vos","eles","elas","ele","ela",
  "voce","voces","ter","vai","tem","nossa","nosso","esta","esse","essa","isso",
  "aqui","onde","mais","bem","muito","bom","boa","ate","alem","quando","como",
  // EN — articles, prepositions, conjunctions, pronouns, auxiliaries
  "the","a","an","and","or","but","in","on","at","to","for","of","with","by",
  "from","as","is","was","are","were","be","been","being","have","has","had",
  "do","does","did","will","would","could","should","may","might","must","shall",
  "can","not","no","its","our","your","their","this","that","these","those",
  "we","you","he","she","they","it","who","which","what","when","where","how",
  "why","all","any","both","each","few","more","most","other","some","such",
  "than","too","very","just","about","into","over","after","before","between",
  "through","during","above","below","under","then","also","only","even","well",
  // Estados brasileiros (siglas)
  "ac","al","ap","am","ba","ce","df","es","go","ma","mt","ms","mg","pa","pb",
  "pr","pe","pi","rj","rn","rs","ro","rr","sc","sp","se","to",
  // Cidades frequentes em vagas
  "sao","paulo","rio","janeiro","belo","horizonte","brasilia","curitiba",
  "fortaleza","manaus","porto","alegre","recife","goiania","belem","osasco",
  "campinas","uberlandia","florianopolis","natal","maceio","teresina","campo",
  "grande","joao","pessoa","aracaju","macapa","palmas","regiao","cidade","pais",
  // Modalidades e termos de vaga
  "presencial","hibrido","remoto","home","office","flexivel","modelo","local",
  "vaga","posicao","cargo","funcao","oportunidade","oportunidades","trabalho",
  // Verbos genéricos de RH
  "contribuir","participar","colaborar","apoiar","atuar","trabalhar","atender",
  "garantir","realizar","construir","manter","buscar","oferecer","valorizar",
  "desenvolver","implementar","gerenciar","coordenar","liderar","executar",
  "analisar","monitorar","planejar","definir","criar","projetar","entregar",
  "suportar","resolver","investigar","identificar","avaliar","comunicar",
  "documentar","integrar","otimizar","automatizar","configurar","implantar",
  "contribute","participate","collaborate","support","ensure","maintain","build",
  "create","design","develop","implement","manage","lead","deliver","analyze",
  "monitor","plan","define","resolve","identify","evaluate","drive","work",
  // Substantivos genéricos / corporativos
  "computacao","engenharia","plataforma","seguranca","sistemas","ciencia",
  "graduacao","informacao","perfil","pessoa","pessoas","nocoes","formacao",
  "desenvolvedor","desenvolvedora","developer","profissional","profissionais",
  "desenvolvimento","disponibilidade","funcionalidades","confiabilidade",
  "observabilidade","conteinerizacao","provisionamento","escalabilidade",
  "infraestrutura","continuamente","familiaridade","funcionamento","transformacao",
  "diferencial","experiencia","requisitos","habilidades","competencias",
  "conhecimentos","responsabilidades","atividades","tarefas","projetos","solucoes",
  "solucao","processos","ambiente","ambientes","produto","produtos","servico",
  "servicos","equipe","empresa","cultura","negocio","resultado","resultados",
  "qualidade","melhoria","impacto","desafio","inovacao","comunicacao","lideranca",
  "gestao","metodologia","praticas","estrategia","iniciativas","objetivos","metas",
  "indicadores","metricas","performance","produtividade","eficiencia","eficacia",
  "satisfacao","relacionamento","atendimento","cliente","clientes","usuario",
  "usuarios","mercado","setor","area","nivel","grau","tipo","forma","base","parte",
  "vez","tempo","hora","dia","semana","mes","ano","anos","versao","estrutura",
  "escopo","contexto","cenario","aspecto","ponto","caso","modo","maneira",
  "knowledge","understanding","ability","skills","experience","background",
  "requirements","responsibilities","activities","tasks","solutions","processes",
  "environment","product","products","service","services","team","company",
  "culture","business","result","results","quality","improvement","impact",
  "challenge","innovation","management","practices","strategy","goals","metrics",
  "customer","customers","user","users","market","sector","area","level","degree",
  "type","form","base","part","time","version","structure","scope","context",
  "scenario","point","case","mode","manner","way","thing","things","new","good",
  "great","strong","excellent","key","core","critical","important","role","job",
  // Seniority / cargo genérico
  "junior","pleno","senior","estagio","estagiario","trainee","lider","gestor",
  "analista","especialista","coordenador","gerente","diretor","ti","bex",
  "jr","pl","sr","lead","head","staff","tech","associate","intern",
  // Outros ruídos
  "backend","frontend","fullstack","mobile","web","cloud","data","devex","idp",
  "internal","platform","buscamos","oferecemos","valorizamos","nova","novo",
  "novos","novas","grande","grandes","forte","fortes","boas","bons","nacional",
  "internacional","brasil","brazil",
]);

export interface JobKeywords {
  /** Ferramentas, tecnologias, frameworks, linguagens. Não podem ser adicionadas sem mentir. */
  hardSkills: string[];
  /** Práticas, metodologias, soft skills. Podem ser incorporadas organicamente. */
  softSkills: string[];
  /** Todos os termos juntos para o cálculo de score. */
  all: string[];
}

export function extractJobKeywords(jobDescription: string): JobKeywords {
  const hardSkills = new Map<string, number>(); // norm → score
  const normalized = normalizeForSearch(jobDescription);

  const tryAddHard = (raw: string, score: number) => {
    const norm = normalizeForSearch(raw.replace(/^[^a-zA-Z0-9]+/, "").replace(/[^a-zA-Z0-9+#.-]+$/, ""));
    if (norm.length >= 2 && !NOISE_WORDS.has(norm) && !/^\d+$/.test(norm)) {
      if (!hardSkills.has(norm) || hardSkills.get(norm)! < score) {
        hardSkills.set(norm, score);
      }
    }
  };

  // Compostos técnicos: ci/cd, node.js, c++, c#, .net, github-actions, power-bi
  (jobDescription.match(/\b\w+[.+#/-]\w[\w.+#/-]*\b/g) ?? []).forEach((w) => tryAddHard(w, 10));
  // Siglas ALL CAPS 2–8 letras: AWS, GCP, API, SQL, REST, JWT, IAM, SLA, K8S
  (jobDescription.match(/\b[A-Z][A-Z0-9]{1,7}\b/g) ?? []).forEach((w) => tryAddHard(w, 9));
  // CamelCase / PascalCase: TypeScript, Kubernetes, PostgreSQL, OpenTelemetry
  (jobDescription.match(/\b[A-Z][a-z]+(?:[A-Z][a-z0-9]+)+\b/g) ?? []).forEach((w) => tryAddHard(w, 8));
  // Maiúsculas mid-sentence: Docker, Python, Linux, Helm, Java, Git, Azure
  {
    const tokens = jobDescription.split(/\s+/);
    let prevEnd = true;
    for (const token of tokens) {
      const word = token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
      if (!word) { prevEnd = /[.!?\n]$/.test(token); continue; }
      if (!prevEnd && /^[A-Z][a-z]/.test(word) && !/^[A-Z]{2,}/.test(word)) {
        tryAddHard(word, 7);
      }
      prevEnd = /[.!?\n]$/.test(token);
    }
  }

  // Limpar "ci" e "cd" se "ci/cd" foi capturado
  if (hardSkills.has("ci/cd")) { hardSkills.delete("ci"); hardSkills.delete("cd"); }

  // Soft Skills: palavras com frequência ≥ 2 na vaga que NÃO são hard skills
  const wordFreq = new Map<string, number>();
  const allWords = normalized.match(/\b[a-z][a-z0-9]{2,19}\b/g) ?? [];
  for (const w of allWords) {
    if (!NOISE_WORDS.has(w) && !hardSkills.has(w)) {
      wordFreq.set(w, (wordFreq.get(w) ?? 0) + 1);
    }
  }
  const softSkills: string[] = [];
  for (const [word, freq] of wordFreq.entries()) {
    if (freq >= 2) softSkills.push(word);
  }
  softSkills.sort((a, b) => (wordFreq.get(b) ?? 0) - (wordFreq.get(a) ?? 0) || b.length - a.length);

  const hardList = Array.from(hardSkills.entries())
    .sort(([, sa], [, sb]) => sb - sa)
    .map(([w]) => w)
    .slice(0, 15);

  const softList = softSkills.slice(0, 10);

  return { hardSkills: hardList, softSkills: softList, all: [...hardList, ...softList] };
}

// ---------------------------------------------------------------------------
// CÁLCULO MATEMÁTICO PURO — SIMÉTRICO E DETERMINÍSTICO
// Mesma função para "Antes" e "Depois". Zero bônus. Zero variação.
// ---------------------------------------------------------------------------

function calculateMatchScore(
  keywords: JobKeywords,
  profileText: string,
): { matchedKeywords: string[]; missingKeywords: string[]; matchScore: number } {
  const norm = normalizeForSearch(profileText);
  const matched: string[] = [];
  const missing: string[] = [];

  for (const kw of keywords.all) {
    if (norm.includes(kw)) {
      matched.push(kw);
    } else {
      missing.push(kw);
    }
  }

  const total = keywords.all.length;
  const score = total > 0 ? Math.round((matched.length / total) * 100) : 0;
  return { matchedKeywords: matched, missingKeywords: missing, matchScore: score };
}

function splitBullets(description: string): string[] {
  const bullets = description
    .split(/\n|•/)
    .map((line) => line.replace(/^[-*]\s*/, "").trim())
    .filter(Boolean);
  return bullets.length > 0 ? bullets : description ? [description] : [];
}

// ---------------------------------------------------------------------------
// Schemas e Types
// ---------------------------------------------------------------------------

function schemaInstruction(schemaName: "profile" | "optimized") {
  if (schemaName === "profile") {
    return `Retorne SOMENTE JSON valido, sem markdown, no formato:
{
  "name": "", "email": "", "phone": "", "linkedin": "", "portfolio": "", "location": "", "summary": "",
  "experiences": [{ "company": "", "role": "", "period": "", "description": "" }],
  "education": "", "certifications": "", "skills": ""
}`;
  }
  return `Retorne SOMENTE JSON valido, sem markdown, no formato:
{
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
  allowCreativeAdaptation: z.boolean().optional(),
});

const OutputSchema = z.object({
  matchScore: z.number(),
  originalMatchScore: z.number().optional(),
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

async function generateTextWithFallback({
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
  } catch (e) {
    console.warn("Falha com gemini-3.5-flash-lite, tentando fallback:");
    return await generateText({
      model: getGeminiModel("gemini-3.1-flash-lite", apiKey),
      system,
      prompt,
      messages,
    });
  }
}

// ---------------------------------------------------------------------------
// Server Function Principal de Otimização
// ---------------------------------------------------------------------------

export const optimizeResume = createServerFn({ method: "POST" })
  .validator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }) => {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("Falta definir GEMINI_API_KEY no arquivo .env");

    const allowCreative = !!data.allowCreativeAdaptation;

    // FASE 1: Extração determinística de palavras-chave (Hard + Soft)
    const keywords = extractJobKeywords(data.jobDescription);

    // FASE 2: Score ORIGINAL
    const originalProfileText = extractProfileText({
      summary: data.profile.summary,
      experiences: data.profile.experiences,
      skills: data.profile.skills,
      education: data.profile.education,
      certifications: data.profile.certifications,
    });
    const originalResult = calculateMatchScore(keywords, originalProfileText);
    const originalMatchScore = originalResult.matchScore;

    // Separar o que está faltando por tipo
    const missingHard = keywords.hardSkills.filter((k) => originalResult.missingKeywords.includes(k));
    const missingSoft = keywords.softSkills.filter((k) => originalResult.missingKeywords.includes(k));

    // FASE 3: Prompt de Otimização com regras diferenciadas por tipo
    const system = `Você é um especialista em otimização de currículos para sistemas ATS (Applicant Tracking System).

REGRAS DE OTIMIZAÇÃO:

${allowCreative
  ? `MODO ADAPTATIVO (ativado pelo usuário):
- Você PODE incorporar as Hard Skills/Ferramentas ausentes nos bullets: [${missingHard.join(", ")}]
- Você DEVE incorporar as Soft Skills/Práticas ausentes nos bullets e resumo: [${missingSoft.join(", ")}]`
  : `MODO RIGOROSO (sem adaptação criativa):
- PROIBIDO: NÃO adicione as ferramentas/tecnologias a seguir se o candidato não as possui: [${missingHard.join(", ")}]
- PERMITIDO: Incorpore organicamente as seguintes práticas, competências e soft skills ausentes nos bullets e resumo (o candidato pode ter essas habilidades mesmo sem as citar explicitamente): [${missingSoft.join(", ")}]`}

PRESERVAÇÃO OBRIGATÓRIA: Mantenha todas as palavras-chave já presentes: [${originalResult.matchedKeywords.join(", ")}]

INSTRUÇÕES DE REESCRITA:
- Reescreva cada bullet das experiências com verbos de ação fortes e impacto mensurável.
- No resumo profissional, destaque as competências e práticas alinhadas com a vaga.
- NÃO invente empresas, cargos, períodos ou conquistas que não existem no perfil.
- LIMITE DE PÁGINAS (OBRIGATÓRIO): O currículo final DEVE caber em no máximo 2 páginas A4.
  * Selecione apenas as experiências mais recentes e mais relevantes para a vaga (máximo 4 experiências).
  * Para cada experiência, limite os bullets a no máximo 4 itens por cargo.
  * Experiências muito antigas (mais de 10 anos) ou irrelevantes para a vaga devem ser omitidas.
  * Priorize as experiências que possuam maior alinhamento com as palavras-chave da vaga.
- ORDENAÇÃO: optimizedExperiences em ordem cronológica DECRESCENTE (mais recente primeiro).
- Responda em português brasileiro.`;

    const prompt = `PERFIL DO USUÁRIO (fatos reais):
${JSON.stringify(data.profile, null, 2)}

DESCRIÇÃO DA VAGA:
${data.jobDescription}

HARD SKILLS (ferramentas/tecnologias) já no perfil: [${keywords.hardSkills.filter((k) => originalResult.matchedKeywords.includes(k)).join(", ")}]
HARD SKILLS ausentes: [${missingHard.join(", ")}]
SOFT SKILLS/PRÁTICAS a incorporar organicamente: [${missingSoft.join(", ")}]

${schemaInstruction("optimized")}`;

    const { text } = await generateTextWithFallback({ apiKey: key, system, prompt });

    const raw = extractJson(text);
    const rawExperiences = firstValue(asRecord(raw), [
      "optimizedExperiences", "experiences", "experiencias", "experience",
    ]);
    const optimizedExperiences = (
      Array.isArray(rawExperiences) ? rawExperiences : data.profile.experiences
    ).map((item) => {
      const source = asRecord(item);
      const fallback = normalizeExperience(item);
      const description =
        fallback.description || toText(firstValue(source, ["description", "descricao"]));
      const bullets = toTextArray(
        firstValue(source, [
          "bullets", "bulletPoints", "responsibilities", "responsabilidades", "achievements",
        ]),
      );
      return {
        company: toText(firstValue(source, ["company", "empresa"])) || fallback.company,
        role: toText(firstValue(source, ["role", "cargo", "title", "position"])) || fallback.role,
        period: toText(firstValue(source, ["period", "periodo", "date", "dates"])) || fallback.period,
        // Máximo 4 bullets por cargo (garante que 1 cargo caiba em ~meia página)
        bullets: (bullets.length > 0 ? bullets : splitBullets(description)).slice(0, 4),
      };
    })
    .filter((exp) => exp.company || exp.role || exp.bullets.length > 0)
    // Máximo 4 experiências no total = ~2 páginas A4
    .slice(0, 4);

    const optimizedSummary =
      toText(
        firstValue(asRecord(raw), ["optimizedSummary", "summary", "resumoOtimizado", "resumo"]),
      ) || data.profile.summary;

    const rawSkills = toTextArray(
      firstValue(asRecord(raw), ["prioritizedSkills", "skills", "competencias", "habilidades"]),
    );
    const prioritizedSkills = rawSkills.length > 0 ? rawSkills : toTextArray(data.profile.skills);

    // FASE 4: Score calculado APENAS sobre o texto do documento exportado.
    //
    // Garantia de integridade em 2 passos:
    //   A) Keywords AUSENTES do original que podem ser adicionadas honestamente:
    //      - Soft skills ausentes (missingSoft) → AI pode incorporar organicamente
    //   B) Keywords que ESTAVAM no original mas foram perdidas pelo corte de 4 experiências:
    //      - Hard skills cortadas (matched no original, mas corte removeu a experiência)
    //      - Soft skills cortadas (idem)
    //
    // Ambos os grupos são salvos em prioritizedSkills → seção Competências do PDF.
    // O score reflete EXATAMENTE o que está no documento exportado.

    // Texto inicial do documento (com skills da IA)
    const buildSkillsText = (skills: string[]) =>
      data.profile.skills
        ? `${data.profile.skills}, ${skills.join(", ")}`
        : skills.join(", ");

    const currentDocText = extractProfileText({
      summary: optimizedSummary,
      experiences: optimizedExperiences.map((exp) => ({
        role: exp.role, company: exp.company,
        description: exp.bullets.join(" "), bullets: exp.bullets,
      })),
      skills: buildSkillsText(prioritizedSkills),
      education: data.profile.education,
      certifications: data.profile.certifications,
    });
    const normalizedCurrentDoc = normalizeForSearch(currentDocText);

    // Conjunto único de keywords a resgatar em prioritizedSkills:
    //   - Soft skills que nunca estiveram no original (podem ser adicionadas) + que a IA não incorporou
    //   - Qualquer keyword que ESTAVA no original (matched) mas sumiu com o corte de experiências
    const rescueSet = new Set<string>();
    for (const kw of keywords.all) {
      const wasMissedSoft = missingSoft.includes(kw);
      const wasInOriginal = originalResult.matchedKeywords.includes(kw);
      const isNowMissing = !normalizedCurrentDoc.includes(kw);
      const notAlreadyInSkills = !prioritizedSkills.some(
        (s) => normalizeForSearch(s).includes(kw),
      );
      if ((wasMissedSoft || wasInOriginal) && isNowMissing && notAlreadyInSkills) {
        rescueSet.add(kw);
      }
    }
    if (rescueSet.size > 0) {
      prioritizedSkills.push(...Array.from(rescueSet));
    }

    // Texto FINAL com todos os resgates aplicados
    const finalDocText = extractProfileText({
      summary: optimizedSummary,
      experiences: optimizedExperiences.map((exp) => ({
        role: exp.role, company: exp.company,
        description: exp.bullets.join(" "), bullets: exp.bullets,
      })),
      skills: buildSkillsText(prioritizedSkills),
      education: data.profile.education,
      certifications: data.profile.certifications,
    });

    // Score fiel ao documento exportado — baseado EXCLUSIVAMENTE no texto que será exportado
    const optimizedResult = calculateMatchScore(keywords, finalDocText);

    return {
      matchScore: optimizedResult.matchScore,
      originalMatchScore,
      matchedKeywords: optimizedResult.matchedKeywords,
      missingKeywords: optimizedResult.missingKeywords,
      optimizedSummary,
      optimizedExperiences,
      prioritizedSkills,
      recommendations: toTextArray(
        firstValue(asRecord(raw), ["recommendations", "recomendacoes", "sugestoes"]),
      ),
    };
  });

// ---------------------------------------------------------------------------
// Importação de PDF do LinkedIn
// ---------------------------------------------------------------------------

const ImportInputSchema = z.object({
  pdfBase64: z.string().min(100),
});

export const importLinkedInPdf = createServerFn({ method: "POST" })
  .validator((data: unknown) => ImportInputSchema.parse(data))
  .handler(async ({ data }) => {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("Falta definir GEMINI_API_KEY no arquivo .env");

    const system = `Voce extrai dados de um PDF exportado do perfil do LinkedIn e retorna um JSON estruturado.
REGRAS:
1. NUNCA invente informacoes. Se um campo nao existir no PDF, retorne string vazia.
2. Extraia TODAS as experiencias profissionais listadas.
3. "description" de cada experiencia deve conter as bullets/responsabilidades exatamente como no PDF (uma por linha).
4. "skills" deve ser uma lista separada por virgulas das competencias listadas.
5. "education" e "certifications" devem preservar multiplas linhas com quebras \\n.
6. "period" no formato original do LinkedIn (ex: "jan/2022 - o momento").
7. A lista de experiencias DEVE ser retornada em ORDEM CRONOLÓGICA DECRESCENTE (mais recente no topo).
8. Responda em portugues brasileiro quando aplicavel.`;

    const { text } = await generateTextWithFallback({
      apiKey: key,
      system,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Leia o PDF inteiro do LinkedIn, incluindo cabecalho, secao de contato, links, resumo, experiencias, formacao, certificacoes e competencias.

Prioridades de extracao:
- E-mail, telefone, link do LinkedIn e portfolio/GitHub/site, quando aparecerem no texto ou em links do PDF.
- TODAS as experiencias profissionais. Para cada experiencia, preserve empresa, cargo, periodo e todo o texto de responsabilidades/conquistas em "description", com uma linha por item.
- Nao resuma omitindo experiencias.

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
