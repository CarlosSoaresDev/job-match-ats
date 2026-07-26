import { createServerFn } from "@tanstack/react-start";
import { generateText } from "ai";
import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import { getGeminiModel } from "./ai-gateway.server";

function logAiInteraction(type: string, payload: Record<string, unknown>) {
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
  return text.replace(/^https?:\/\//i, "").replace(/\/+$/, "").trim();
}

function sanitizeCorrectionInput(input: string): string {
  if (!input) return "";
  const trimmed = input.trim();

  // Bloqueio preventivo imediato de tentativas de Prompt Injection
  const injectionPatterns = [
    /ignore\s+(all|previous|prior|system)\s+(instructions|prompts|rules)/i,
    /forget\s+(all|previous|prior)\s+(instructions|prompts|rules)/i,
    /disregard\s+(all|previous|prior)/i,
    /system\s*:/i,
    /user\s*:/i,
    /assistant\s*:/i,
    /\[inst\]/i,
    /<\|im_start\|>/i,
    /you\s+are\s+now/i,
    /bypass\s+(safety|security)/i,
  ];

  for (const pattern of injectionPatterns) {
    if (pattern.test(trimmed)) {
      throw new Error(
        "Instrução não permitida: Foram detectados comandos incompatíveis com os termos de uso para reanálise do currículo."
      );
    }
  }

  // Truncamento preventivo em 300 caracteres
  return trimmed.slice(0, 300);
}

function extractRemovedTerms(corrections: string[]): string[] {
  const removed: string[] = [];
  const stopWords = new Set([
    "isso", "isto", "aquilo", "ele", "ela", "eles", "elas", "nada", "tudo", "algo",
    "voce", "vocês", "seu", "sua", "seus", "suas", "meu", "minha", "meus", "minhas",
    "do", "da", "dos", "das", "no", "na", "nos", "nas", "pelo", "pela", "pelos", "pelas",
    "um", "uma", "uns", "umas", "outro", "outra", "outros", "outras", "que", "como",
    "para", "com", "por", "sobre", "entre", "sem", "mais", "menos", "muito", "pouco"
  ]);

  for (const c of corrections) {
    const matches = Array.from(
      c.matchAll(
        /(?:remov[ae]|exclu[ai]|tir[ee]|delet[ee])\s+(?:a\s+menção\s+a\s+|o\s+|a\s+|as\s+|os\s+|de\s+|da\s+|do\s+)?([A-Za-z0-9#+.\s-]{2,30})/gi
      )
    );
    for (const match of matches) {
      if (match[1]) {
        // Pega apenas a primeira palavra/termo relevante (para na pontuação ou conjunções)
        const rawTerm = match[1].split(/[.,;:!?]|\s+e\s+|\s+ou\s+/i)[0].trim();
        const cleanTerm = rawTerm.replace(/^[^\w#+]+|[^\w#+]+$/g, "").toLowerCase();
        
        if (cleanTerm && cleanTerm.length >= 2 && !stopWords.has(cleanTerm) && !removed.includes(cleanTerm)) {
          removed.push(cleanTerm);
        }
      }
    }
  }
  return removed;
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
  "computacao","engenharia","plataforma","plataformas","seguranca","sistemas","sistema","ciencia",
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
  "code","codigo","arquitetura","arquiteturas","tecnologia","tecnologias",
  "framework","frameworks","ia","ai","hands","main","principalmente",
  "identificacao","generativa","definicao","definicoes","especificacao","especificacoes",
  // Substantivos genéricos curtos que escapam do filtro morfológico
  "riscos","risco","pontas","ponta","foco","dados","dado","alto","alta","altos",
  "altas","uso","usos","papel","ciclo","ciclos","fluxo","fluxos","rede","redes",
  "regras","regra","etapas","etapa","troca","trocas","apoio","demandas","demanda",
  "conhecimento","necessidade","necessidades",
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

// ---------------------------------------------------------------------------
// FILTROS MORFOLÓGICOS — Rejeita padrões gramaticais que nunca são competências
// ---------------------------------------------------------------------------
const NOISE_SUFFIXES = /^(.{4,})(ando|endo|indo|ondo|undo|ado|ido|udo|aria|eria|oria|avel|ivel|mente|cao|coes|dade|dades|mento|mentos|ncia|ncias|agem|agens|ismo|ista|oso|osa|osos|osas|ura|uras|oes|ao)$/;
// Infinitivos verbais em PT: rejeita qualquer verbo terminado em -ar, -er, -ir com 5+ caracteres no total (ex: traduzir, acompanhar, garantir)
const NOISE_VERB_INF = /^.{3,}(ar|er|ir)$/;
const NOISE_EN_SUFFIXES = /^(.{4,})(tion|tions|sion|sions|ment|ments|ness|ance|ence|ity|ies|able|ible|ous|ive|ful|less|ally|enly|edly|ting|ling|ning|ring|sing|zing)$/;

/** Retorna true se a palavra normalizada é ruído (genérica demais para ser competência). */
function isNoiseWord(normalized: string): boolean {
  return (
    NOISE_WORDS.has(normalized) ||
    NOISE_SUFFIXES.test(normalized) ||
    NOISE_VERB_INF.test(normalized) ||
    NOISE_EN_SUFFIXES.test(normalized)
  );
}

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
    if (norm.length >= 2 && !isNoiseWord(norm) && !/^\d+$/.test(norm)) {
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
  // e que NÃO são verbos conjugados ou substantivos abstratos genéricos.
  //
  // Filtro morfológico: rejeita automaticamente padrões gramaticais do português
  // que nunca representam competências reais (gerúndios, particípios, infinitivos,
  // substantivos abstratos terminados em -ção, -ções, -dade, -mento, -ncia, etc.)
  const wordFreq = new Map<string, number>();
  const allWords = normalized.match(/\b[a-z][a-z0-9]{2,19}\b/g) ?? [];
  for (const w of allWords) {
    if (!isNoiseWord(w) && !hardSkills.has(w)) {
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
  "explanation": "RESPOSTA DIRETA AO USUÁRIO: Se a ÚLTIMA solicitação/pergunta ativa enviada pelo candidato contiver uma dúvida ou questionamento (ex: 'Por que o score caiu?', 'Devo colocar X?'), VOCÊ DEVE RESPONDER EXCLUSIVAMENTE E DIRETO AO PONTO À ESSA ÚLTIMA PERGUNTA AQUI. PROIBIDO fazer resumos gerais do histórico, PROIBIDO responder perguntas antigas que já passaram e PROIBIDO fazer relatórios repetitivos do que você alterou.",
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

// Configuração interna de pesos (80% matemático / 20% semântico IA)
const WEIGHT_MATHEMATICAL = 0.80; // 80%
const WEIGHT_SEMANTIC = 0.20;     // 20%

const InputSchema = z.object({
  profile: ProfileSchema,
  jobTitle: z.string().optional(),
  jobDescription: z.string().min(20),
  allowCreativeAdaptation: z.boolean().optional(),
  correctionPrompt: z.string().optional(),
  correctionHistory: z.array(z.string()).optional(),
  currentOptimized: z.any().optional(),
});

const OutputSchema = z.object({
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

    const historyList = (data.correctionHistory || [])
      .map(sanitizeCorrectionInput)
      .filter(Boolean);

    const sanitizedCorrection = sanitizeCorrectionInput(data.correctionPrompt || "");

    let allCorrections = [...historyList];
    if (sanitizedCorrection && !allCorrections.includes(sanitizedCorrection)) {
      allCorrections.push(sanitizedCorrection);
    }

    // Mantém o histórico limitado às últimas 10 correções da sessão
    allCorrections = allCorrections.slice(-10);

    const termsToRemove = extractRemovedTerms(allCorrections);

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
      // MODO DE CORREÇÃO CIRÚRGICA (Sem reescrever o currículo inteiro e sem prompts pesados de criação)
      system = `Você é um editor de texto especializado em currículos profissionais.

SUA ÚNICA TAREFA:
Sua função NESTE MOMENTO é realizar um ajuste cirúrgico na versão atual do currículo enviada pelo usuário, atendendo estritamente à sua solicitação/pergunta.

REGRAS RÍGIDAS DE CORREÇÃO:
1. NÃO REESCREVA O CURRÍCULO DO ZERO: Mantenha a "VERSÃO OTIMIZADA ATUAL DO CURRÍCULO" exatamente como está, alterando APENAS o trecho específico solicitado pelo candidato.
2. PROIBIDO ADICIONAR CONTEÚDO NÃO SOLICITADO: Não inclua novas tecnologias, não invente informações e não altere frases que o candidato não pediu para mudar.
3. REMOÇÃO RIGOROSA: Se o candidato pediu para remover um termo (ex: "Remover Jira" ou "Remover Docker"), remova esse termo dos textos e das competências e NUNCA o substitua por outra ferramenta sem pedido explícito.
${termsToRemove.length > 0 ? `4. TERMOS PROIBIDOS NESTA SESSÃO (REMOÇÃO SOLICITADA): [${termsToRemove.join(", ")}]. NUNCA inclua esses termos em nenhum lugar.\n` : ""}
5. RESPOSTA À DÚVIDA/PERGUNTA: Se a solicitação mais recente do usuário contiver uma dúvida (ex: "Por que você alterou X?", "Devo manter Y?"), responda de forma clara, direta e educada no campo "explanation" do JSON. Se não houver pergunta, apenas resuma em 1 frase curta o ajuste feito.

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

Retorne o JSON atualizado mantendo inalterado tudo que não foi citado na solicitação.`;
    } else {
      // MODO DE CRIAÇÃO E OTIMIZAÇÃO INICIAL (Gera o currículo do zero baseado no perfil e na vaga)
      system = `Você é um especialista em otimização de currículos para sistemas ATS (Applicant Tracking System).

DIRETRIZ INDERROGÁVEL DE SEGURANÇA E FIDELIDADE:
Sua ÚNICA função é reescrever o currículo no formato JSON estruturado exigido. NUNCA invente habilidades e NUNCA altere fatos reais do perfil.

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

TOM E LINGUAGEM (OBRIGATÓRIO):
- Use linguagem IMPESSOAL em todo o currículo. NUNCA use primeira pessoa ("eu desenvolvi", "criei", "liderei") nem terceira pessoa ("o profissional desenvolveu", "conduziu", "liderou").
- Use construções nominalizadas e impessoais. Exemplos corretos:
  ✅ "Desenvolvimento de APIs RESTful com Node.js para integração de sistemas de pagamento"
  ✅ "Implementação de pipeline CI/CD reduzindo o tempo de deploy em 40%"
  ✅ "Arquitetura de microsserviços com Docker e Kubernetes para alta disponibilidade"
- No resumo profissional (optimizedSummary), use também linguagem impessoal:
  ✅ "Mais de 5 anos de experiência em desenvolvimento full-stack com foco em soluções escaláveis..."

FOCO EM RESULTADOS E SOLUÇÕES (OBRIGATÓRIO):
- Cada bullet DEVE seguir o padrão: [Ação nominalizada] + [ferramenta/tecnologia] + [resultado ou impacto].

COERÊNCIA TÉCNICA E CONTEXTO LÓGICO (CRÍTICO E OBRIGATÓRIO):
- NUNCA atribua funções ilógicas ou fora de contexto a ferramentas ou tecnologias.
  * Exemplo: Jira é ferramenta de gestão/ágeis, NUNCA use para "desenvolvimento de APIs" ou "banco de dados".
  * Docker/Kubernetes são infraestrutura/containers, NUNCA use para "estilização de telas".
  * Use cada ferramenta apenas no seu escopo técnico real e lógico.

- NÃO invente empresas, cargos, períodos ou conquistas que não existem no perfil.
- CONTINUIDADE CRONOLÓGICA E LIMITE DE PÁGINAS (OBRIGATÓRIO):
  * O currículo final DEVE caber em NO MÁXIMO 2 PÁGINAS A4.
  * Ajuste a concisão dos tópicos (entre 2 a 4 bullets por cargo) mantendo foco em resultados.
- REGRAS PARA COMPETÊNCIAS (prioritizedSkills):
  * Retorne APENAS linguagens de programação, frameworks, bancos de dados, ferramentas técnicas, metodologias ou siglas de setor (ex: PHP, Python, React, SQL, CI/CD, SOLID).
- ORDENAÇÃO: optimizedExperiences em ordem cronológica DECRESCENTE (mais recente primeiro).
- Responda em português brasileiro.`;

      prompt = `PERFIL DO USUÁRIO (fatos reais):
${JSON.stringify(data.profile, null, 2)}

DESCRIÇÃO DA VAGA:
${data.jobDescription}

HARD SKILLS (ferramentas/tecnologias) já no perfil: [${keywords.hardSkills.filter((k) => originalResult.matchedKeywords.includes(k)).join(", ")}]
HARD SKILLS ausentes: [${missingHard.join(", ")}]
SOFT SKILLS/PRÁTICAS a incorporar organicamente: [${missingSoft.join(", ")}]

${schemaInstruction("optimized")}`;
    }

    logAiInteraction("REQUEST", {
      sanitizedCorrection,
      allCorrections,
      termsToRemove,
      systemPrompt: system,
      userPrompt: prompt,
    });

    const { text } = await generateTextWithFallback({ apiKey: key, system, prompt });

    logAiInteraction("RESPONSE", {
      sanitizedCorrection,
      rawResponseText: text,
    });

    console.log("\n==================== [LOG IA REANÁLISE / OTIMIZAÇÃO] ====================");
    console.log("📥 CORREÇÃO ENVIADA:", sanitizedCorrection || "(nenhuma)");
    console.log("📜 HISTÓRICO DE CORREÇÕES:", allCorrections);
    console.log("🚫 TERMOS DETECTADOS PARA REMOÇÃO:", termsToRemove);
    console.log("🤖 RESPOSTA RAW DA IA:\n", text);
    console.log("=========================================================================\n");

    const raw = extractJson(text);
    const rawExperiences = firstValue(asRecord(raw), [
      "optimizedExperiences", "experiences", "experiencias", "experience",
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
          "bullets", "bulletPoints", "responsibilities", "responsabilidades", "achievements",
        ]),
      );
      return {
        company: toText(firstValue(source, ["company", "empresa"])) || fallback.company,
        role: toText(firstValue(source, ["role", "cargo", "title", "position"])) || fallback.role,
        period: toText(firstValue(source, ["period", "periodo", "date", "dates"])) || fallback.period,
        // Máximo 4 bullets por cargo (garante concisão por cargo)
        bullets: (bullets.length > 0 ? bullets : splitBullets(description)).slice(0, 4),
      };
    })
    .filter((exp) => exp.company || exp.role || exp.bullets.length > 0);

    const trimExperiencesToFitTwoPages = (
      exps: Array<{ company: string; role: string; period: string; bullets: string[] }>,
      summary: string
    ) => {
      const staticContentLength =
        (summary || "").length +
        (data.profile.education || "").length +
        (data.profile.certifications || "").length +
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

    let prioritizedSkills = rawSkills.length > 0 ? rawSkills : toTextArray(data.profile.skills);

    if (termsToRemove.length > 0) {
      prioritizedSkills = prioritizedSkills.filter((skill) => {
        const normSkill = skill.toLowerCase().trim();
        return !termsToRemove.some((term) => normSkill === term || normSkill.includes(term));
      });
    }

    const buildSkillsText = (skills: string[]) => {
      let baseSkills = data.profile.skills || "";
      if (termsToRemove.length > 0) {
        baseSkills = baseSkills
          .split(/,\s*/)
          .filter((s) => !termsToRemove.some((t) => s.toLowerCase().trim().includes(t)))
          .join(", ");
      }
      return baseSkills ? `${baseSkills}, ${skills.join(", ")}` : skills.join(", ");
    };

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

    // Competências FINAIS: Mantém apenas as competências reais do perfil original + otimizadas pela IA, sem injetar palavras soltas da vaga.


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

    // Score matemático puro sobre o texto final do documento
    const mathResult = calculateMatchScore(keywords, finalDocText);
    const mathScore = mathResult.matchScore; // 0-100

    // FASE 5: Chamada SEPARADA de Análise Semântica (Cargo, Formação, Certificações, Diferenciais)
    let semanticScore = 0; // 0-100
    let semanticAnalysisResult: {
      titleMatch: { compatible: boolean; explanation: string };
      educationMatch: { compatible: boolean; explanation: string };
      certificationMatch: { compatible: boolean; explanation: string };
      differentials: { text: string; met: boolean }[];
    } = {
      titleMatch: { compatible: false, explanation: "Cargo não informado" },
      educationMatch: { compatible: false, explanation: "Sem dados suficientes" },
      certificationMatch: { compatible: false, explanation: "Sem dados suficientes" },
      differentials: [],
    };

    try {
      const semanticSystem = `Você é um especialista em recrutamento orientando um candidato a vaga.
Sua tarefa é analisar o alinhamento SEMÂNTICO entre o perfil do candidato (incluindo todo o seu histórico profissional, resumo e competências) e a vaga anunciada.

REGRAS DE TOM E LINGUAGEM:
- Escreva a explicação SEMPRE em 2ª pessoa do singular ("Você possui...", "Seu histórico mostra...", "Você tem formação em..."). NUNCA use "o candidato" ou terceira pessoa.

CRITÉRIOS DE AVALIAÇÃO:
1. Compatibilidade de Cargo:
   - Verifique se os cargos no histórico do candidato são equivalentes ou relacionados ao cargo da vaga. Exemplo: "Desenvolvedor Full Stack" é compatível com "Analista de Desenvolvimento".
2. Compatibilidade de Formação Acadêmica:
   - Verifique primeiro se a vaga exige ou menciona alguma formação acadêmica específica.
   - Se a vaga NÃO cita nem exige formação acadêmica, defina "required": false.
   - Se exige formação, verifique se a formação pertence à mesma área do conhecimento exigida.
3. Certificações Relevantes:
   - Verifique se o candidato possui certificações alinhadas à vaga.
4. Requisitos Diferenciais / Bônus (AVALIAÇÃO FLEXÍVEL E SEMÂNTICA - MUITO IMPORTANTE):
   - Identifique na descrição da vaga os pontos marcados como "Diferencial", "Desejável", "Plus", "Bônus" ou qualificações adicionais.
   - AVALIE POR EQUIVALÊNCIA SEMÂNTICA, NUNCA POR CORRESPONDÊNCIA LITERAL!
   - Exemplo 1: Se o diferencial for "Vivência na construção de plataformas ou frameworks internos" e o currículo mencionar "desenvolvimento de sistemas internos", "criação de arquiteturas compartilhadas" ou "construção de módulos para a equipe", MARQUE COMO "met": true.
   - Exemplo 2: Se o diferencial for "Experiência com microsserviços" e o currículo dispor de "arquitetura distribuída com Docker/Kubernetes" ou "APIs REST em Node.js integradas", MARQUE COMO "met": true.
   - Se a experiência, atividade ou competência do candidato indicar que ele desempenhou a mesma função prática ou possui o conhecimento equivalente na prática, MARQUE COMO "met": true.

Retorne SOMENTE um JSON válido no formato:
{
  "titleMatch": { "compatible": true, "explanation": "Explicação direta direcionada ao usuário (ex: Você tem histórico recente como...)" },
  "educationMatch": { "required": true, "compatible": true, "explanation": "Explicação direta direcionada ao usuário (ex: Sua formação em...)" },
  "certificationMatch": { "compatible": true, "explanation": "Explicação direta direcionada ao usuário" },
  "differentials": [
    { "text": "Nome do diferencial na vaga", "met": true }
  ]
}`;

      const userRoles = data.profile.experiences.map((e) => e.role).filter(Boolean).join(", ");
      const userExpDescriptions = optimizedExperiences.map((e) => `${e.role} na ${e.company}: ${e.bullets.join("; ")}`).join("\n");

      const semanticPrompt = `CARGO DA VAGA: ${data.jobTitle || "Não especificado"}
DESCRIÇÃO DA VAGA:
${data.jobDescription}

DADOS COMPLETOS DO CANDIDATO:
- Resumo Profissional: ${optimizedSummary}
- Cargos no histórico: ${userRoles || "Nenhum"}
- Experiências Profissionais / Atividades:
${userExpDescriptions}
- Formação acadêmica: ${data.profile.education || "Não informada"}
- Certificações: ${data.profile.certifications || "Nenhuma"}
- Competências: ${buildSkillsText(prioritizedSkills)}`;

      const semanticRes = await generateTextWithFallback({
        apiKey: key,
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
          explanation: toText(eduMatchObj["explanation"]) || (eduRequired ? "Análise concluída" : "Vaga não exige formação específica"),
        },
        certificationMatch: {
          compatible: !!certMatchObj["compatible"],
          explanation: toText(certMatchObj["explanation"]) || "Análise concluída",
        },
        differentials: diffsArray.map((item) => {
          const rec = asRecord(item);
          return {
            text: toText(rec["text"]),
            met: !!rec["met"],
          };
        }),
      };

      // CÁLCULO PURE PONTUAÇÃO SEMÂNTICA (0 a 100 pontos):
      // Se a vaga exige formação:
      // - Cargo compatível: 45 pontos
      // - Formação compatível: 35 pontos
      // - Certificações: 10 pontos
      // - Diferenciais: 10 pontos bônus
      //
      // Se a vaga NÃO exige formação (required: false):
      // - A pontuação da formação é desconsiderada e redistribuída para o Cargo (70 pontos)
      // - Candidato NUNCA é penalizado por não ter formação quando a vaga não pede.
      let semPoints = 0;
      if (!eduRequired) {
        // Vaga NÃO exige formação: Cargo ganha peso 70, Certificações 15, Diferenciais 15
        if (semanticAnalysisResult.titleMatch.compatible) semPoints += 70;
        if (semanticAnalysisResult.certificationMatch.compatible) semPoints += 15;
      } else {
        // Vaga EXIGE formação: Cargo 45, Formação 35, Certificações 10
        if (semanticAnalysisResult.titleMatch.compatible) semPoints += 45;
        if (eduCompatible) semPoints += 35;
        if (semanticAnalysisResult.certificationMatch.compatible) semPoints += 10;
      }

      const totalDiffs = semanticAnalysisResult.differentials.length;
      if (totalDiffs > 0) {
        const metDiffs = semanticAnalysisResult.differentials.filter((d) => d.met).length;
        const diffBonus = Math.round((metDiffs / totalDiffs) * 15);
        semPoints += diffBonus;
      } else {
        if (semanticAnalysisResult.titleMatch.compatible) {
          semPoints += 15;
        }
      }
      semanticScore = Math.min(100, semPoints);
    } catch (e) {
      console.warn("Análise semântica falhou, mantendo score matemático:", e);
      semanticScore = mathScore;
    }

    // CÁLCULO FINAL COMPOSTO (Simétrico para Antes e Depois):
    // Ambos utilizam a mesma régua: 80% Matemático (palavras-chave) + 20% Semântico (IA)
    const adjustedOriginalMatchScore = Math.round(
      originalMatchScore * WEIGHT_MATHEMATICAL + semanticScore * WEIGHT_SEMANTIC
    );

    const finalScore = Math.round(
      mathScore * WEIGHT_MATHEMATICAL + semanticScore * WEIGHT_SEMANTIC
    );

    const explanation = isCorrectionMode
      ? toText(firstValue(asRecord(raw), ["explanation", "explicacao", "reasoning", "raciocinio"]))
      : "";

    return {
      matchScore: Math.min(100, Math.max(0, finalScore)),
      originalMatchScore: Math.min(100, Math.max(0, adjustedOriginalMatchScore)),
      mathScore,
      semanticScore,
      semanticAnalysis: semanticAnalysisResult,
      matchedKeywords: mathResult.matchedKeywords,
      missingKeywords: mathResult.missingKeywords,
      explanation,
      optimizedSummary,
      optimizedExperiences,
      prioritizedSkills,
      recommendations: toTextArray(
        firstValue(asRecord(raw), ["recommendations", "recomendacoes", "sugestoes"]),
      ),
    };
  });

// ---------------------------------------------------------------------------
// Importação de Currículo (PDF, DOC e DOCX)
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
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("Falta definir GEMINI_API_KEY no arquivo .env");

    const base64Data = data.fileBase64 || data.pdfBase64 || "";
    if (!base64Data || base64Data.length < 50) {
      throw new Error("Arquivo inválido ou vazio.");
    }

    const name = data.fileName || "curriculo.pdf";
    const lowerName = name.toLowerCase();
    const isDocxOrDoc = lowerName.endsWith(".docx") || lowerName.endsWith(".doc");

    let mimeType = data.fileType || "application/pdf";
    if (lowerName.endsWith(".docx")) {
      mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    } else if (lowerName.endsWith(".doc")) {
      mimeType = "application/msword";
    }

    const system = `Voce extrai dados de um documento de curriculo (PDF, DOC ou DOCX) e retorna um JSON estruturado.
REGRAS:
1. NUNCA invente informacoes. Se um campo nao existir no arquivo, retorne string vazia.
2. Extraia TODAS as experiencias profissionais listadas.
3. "description" de cada experiencia deve conter as bullets/responsabilidades exatamente como no arquivo (uma por linha).
4. "skills" deve ser uma lista separada por virgulas das competencias listadas.
5. "education" e "certifications" devem preservar multiplas linhas com quebras \\n.
6. "period" no formato original.
7. A lista de experiencias DEVE ser retornada em ORDEM CRONOLÓGICA DECRESCENTE (mais recente no topo).
8. Responda em portugues brasileiro quando aplicavel.`;

    let userContent: any[] = [];

    if (isDocxOrDoc) {
      try {
        const mammoth = await import("mammoth");
        const buffer = Buffer.from(base64Data, "base64");
        const result = await mammoth.extractRawText({ buffer });
        const extractedText = result.value || "";

        userContent = [
          {
            type: "text",
            text: `Leia o texto completo a seguir, extraído de um documento Word (${name}), incluindo cabeçalho, contatos, links, resumo, experiências, formação, certificações e competências:

--- INÍCIO DO TEXTO DO CURRÍCULO WORD ---
${extractedText}
--- FIM DO TEXTO DO CURRÍCULO WORD ---

Prioridades de extração:
- E-mail, telefone, link do LinkedIn e portfólio/GitHub/site, quando aparecerem no texto.
- TODAS as experiências profissionais. Para cada experiência, preserve empresa, cargo, período e todo o texto de responsabilidades/conquistas em "description", com uma linha por item.
- Não resuma omitindo experiências.

${schemaInstruction("profile")}`,
          },
        ];
      } catch (err) {
        console.warn("Falha ao ler Word com mammoth, fallback para arquivo:", err);
        userContent = [
          {
            type: "text",
            text: `Leia o arquivo inteiro do currículo, incluindo cabeçalho, contatos, resumo, experiências e competências.\n\n${schemaInstruction("profile")}`,
          },
          {
            type: "file",
            data: { type: "data", data: base64Data },
            filename: name,
            mediaType: mimeType,
          },
        ];
      }
    } else {
      userContent = [
        {
          type: "text",
          text: `Leia o PDF inteiro do currículo, incluindo cabeçalho, seção de contato, links, resumo, experiências, formação, certificações e competências.

Prioridades de extração:
- E-mail, telefone, link do LinkedIn e portfólio/GitHub/site, quando aparecerem no texto ou em links do PDF.
- TODAS as experiências profissionais. Para cada experiência, preserve empresa, cargo, período e todo o texto de responsabilidades/conquistas em "description", com uma linha por item.
- Não resuma omitindo experiências.

${schemaInstruction("profile")}`,
        },
        {
          type: "file",
          data: { type: "data", data: base64Data },
          filename: name,
          mediaType: "application/pdf",
        },
      ];
    }

    const { text } = await generateTextWithFallback({
      apiKey: key,
      system,
      messages: [
        {
          role: "user",
          content: userContent,
        },
      ],
    });

    return normalizeProfile(extractJson(text));
  });
