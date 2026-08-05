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

  const eduValue = firstValue(merged, ["education", "educacao", "formacao", "academic"]);
  let education: any = [];
  if (Array.isArray(eduValue)) {
    education = eduValue.map((item) => {
      const rec = asRecord(item);
      return {
        institution: toText(firstValue(rec, ["institution", "instituicao", "school", "university", "faculdade", "universidade"])),
        degree: toText(firstValue(rec, ["degree", "diploma", "titulo", "grau"])),
        fieldOfStudy: toText(firstValue(rec, ["fieldOfStudy", "areaDeEstudo", "area", "course", "curso"])),
        period: toText(firstValue(rec, ["period", "periodo", "date", "dates", "year", "ano"])),
      };
    }).filter((e) => e.institution || e.degree || e.fieldOfStudy || e.period);
  } else if (typeof eduValue === "string") {
    education = toText(eduValue);
  } else if (eduValue) {
    education = toText(eduValue);
  }

  const certValue = firstValue(merged, ["certifications", "certificacoes", "licenses"]);
  let certifications: any = [];
  if (Array.isArray(certValue)) {
    certifications = certValue.map((item) => {
      const rec = asRecord(item);
      return {
        name: toText(firstValue(rec, ["name", "nome", "title", "certificacao", "certification"])),
        issuer: toText(firstValue(rec, ["issuer", "emissao", "organizacao", "organization", "authority"])),
        issueDate: toText(firstValue(rec, ["issueDate", "data", "date", "issued", "emissaoData"])),
        description: toText(firstValue(rec, ["description", "descricao", "credential", "url"])),
      };
    }).filter((c) => c.name || c.issuer || c.description);
  } else if (typeof certValue === "string") {
    certifications = toText(certValue);
  } else if (certValue) {
    certifications = toText(certValue);
  }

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
    education,
    certifications,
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
  education?: any;
  certifications?: any;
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
  if (Array.isArray(profile.education)) {
    for (const edu of profile.education) {
      if (edu.degree) parts.push(edu.degree);
      if (edu.fieldOfStudy) parts.push(edu.fieldOfStudy);
      if (edu.institution) parts.push(edu.institution);
    }
  } else if (typeof profile.education === "string" && profile.education) {
    parts.push(profile.education);
  }

  if (Array.isArray(profile.certifications)) {
    for (const cert of profile.certifications) {
      if (cert.name) parts.push(cert.name);
      if (cert.issuer) parts.push(cert.issuer);
      if (cert.description) parts.push(cert.description);
    }
  } else if (typeof profile.certifications === "string" && profile.certifications) {
    parts.push(profile.certifications);
  }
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
  "estamos","estando","estivemos","estiveram","estava","estavam","somos","seremos",
  "busca","buscando","procura","procurando","contrata","contratando","seleciona",
  // EN — articles, prepositions, conjunctions, pronouns, auxiliaries
  "the","a","an","and","or","but","in","on","at","to","for","of","with","by",
  "from","as","is","was","are","were","be","been","being","have","has","had",
  "do","does","did","will","would","could","should","may","might","must","shall",
  "can","not","no","its","our","your","their","this","that","these","those",
  "we","you","he","she","they","it","who","which","what","when","where","how",
  "why","all","any","both","each","few","more","most","other","some","such",
  "than","too","very","just","about","into","over","after","before","between",
  "through","during","above","below","under","then","also","only","even","well",
  "weare","hiring","seeking","looking",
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
  "conhecimento","necessidade","necessidades","nativo","jornada","estados","estado",
  "canais","canal","contratos","contrato","antifraude","precisa","frente","alguem",
  "alguém","visão","visao","fase","fases","visoes","meio","meios","forma","formas",
  "ação","acao","acoes","ações","passo","passos","termo","termos","uso","usos",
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
const NOISE_EN_SUFFIXES = /^(.{4,})(tion|tions|sion|sions|ment|ments|ness|ance|ence|ity|ies|able|ible|ous|ive|less|ally|enly|edly|ting|ling|ning|ring|sing|zing)$/;

/** Retorna true se a palavra normalizada é ruído (genérica demais para ser competência). */
function isNoiseWord(normalized: string): boolean {
  if (normalized === "e/ou" || normalized === "and/or" || normalized === "e" || normalized === "ou") return true;
  const clean = normalized.replace(/[^a-z0-9]/g, "");
  if (!clean || clean.length < 2) return true;

  // Se for uma tecnologia conhecida (ex: mysql, mongodb, postgresql, redis, etc), NUNCA é ruído!
  if (/^(mysql|mongodb|typescript|javascript|postgres|postgresql|oracle|sqlserver|sqlite|redis|elasticsearch|dynamodb|mariadb|firebase|supabase|neo4j|cassandra|kafka|rabbitmq|docker|kubernetes|aws|gcp|azure|react|angular|vue|nextjs|nuxt|svelte|express|nest|nestjs|node|nodejs|python|java|csharp|golang|ruby|php|laravel|django|spring|flutter|react-native|graphql|rest|grpc|jest|cypress|vitest|tailwind|bootstrap|sass|webpack|vite|git|github|gitlab|bitbucket|jenkins|terraform|ansible)$/i.test(clean)) {
    return false;
  }

  return (
    NOISE_WORDS.has(clean) ||
    NOISE_SUFFIXES.test(clean) ||
    NOISE_VERB_INF.test(clean) ||
    NOISE_EN_SUFFIXES.test(clean)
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

export function extractJobKeywords(jobDescription: string, ignoredKeywords: string[] = []): JobKeywords {
  const seen = new Set<string>();
  const hardSkills: string[] = [];
  const softSkills: string[] = [];
  const ignoredSet = new Set(ignoredKeywords.map((k) => normalizeForSearch(k)));

  const tryAdd = (raw: string, isHard = true) => {
    const clean = raw.replace(/^[^a-zA-Z0-9]+/, "").replace(/[^a-zA-Z0-9+#.-]+$/, "");
    if (!clean) return;
    const normalized = normalizeForSearch(clean).trim();
    if (
      normalized.length >= 2 &&
      !seen.has(normalized) &&
      !isNoiseWord(normalized) &&
      !ignoredSet.has(normalized) &&
      !/^\d+$/.test(normalized)
    ) {
      seen.add(normalized);
      if (isHard) hardSkills.push(normalized);
      else softSkills.push(normalized);
    }
  };

  // 1. Siglas ALL CAPS (AWS, GCP, API, SQL, REST, JWT, IAM, SLA)
  (jobDescription.match(/\b[A-Z][A-Z0-9]{1,9}\b/g) ?? []).forEach((w) => tryAdd(w, true));

  // 2. PascalCase / CamelCase (TypeScript, PostgreSQL, OpenTelemetry, Kubernetes, MySQL, MongoDB)
  (jobDescription.match(/\b[A-Za-z0-9+#.-]+\b/g) ?? []).forEach((w) => {
    const norm = normalizeForSearch(w);
    if (/^(mysql|mongodb|typescript|javascript|postgres|postgresql|oracle|sqlserver|sqlite|redis|elasticsearch|dynamodb|mariadb|firebase|supabase|neo4j|cassandra|kafka|rabbitmq|docker|kubernetes|aws|gcp|azure|react|angular|vue|nextjs|nuxt|svelte|express|nest|nestjs|node|nodejs|python|java|csharp|golang|ruby|php|laravel|django|spring|flutter|react-native|graphql|rest|grpc|jest|cypress|vitest|tailwind|bootstrap|sass|webpack|vite|git|github|gitlab|bitbucket|jenkins|terraform|ansible)$/i.test(norm)) {
      tryAdd(w, true);
    } else if (/^[A-Z][a-z]+(?:[A-Z][a-z0-9]+)+\b/.test(w)) {
      tryAdd(w, true);
    }
  });

  // 3. Termos com chars técnicos (node.js, ci/cd, c++, c#, .net)
  (jobDescription.match(/\b\w+[.+#/-]\w[\w.+#/-]*\b/g) ?? [])
    .filter((t) => t.length >= 2)
    .forEach((w) => tryAdd(w, true));

  // 4. Palavras capitalizadas mid-sentence (Docker, Python, Linux, Helm, Java, Git)
  {
    const parts = jobDescription.split(/(\s+)/);
    let isSentenceStart = true;
    for (const part of parts) {
      if (/^\s+$/.test(part)) continue;
      const word = part.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
      if (!word) { isSentenceStart = /[.!?\n]/.test(part.slice(-1)); continue; }
      if (!isSentenceStart && /^[A-Z]/.test(word) && !/^[A-Z]{2,}/.test(word)) {
        tryAdd(word, true);
      }
      isSentenceStart = /[.!?\n]$/.test(part);
    }
  }

  // 5. Fallback normalizado para soft skills e competências gerais
  const normalizedDesc = normalizeForSearch(jobDescription);
  const words = normalizedDesc.match(/\b[a-z0-9][a-z0-9-]{2,19}\b/g) ?? [];
  const freqMap = new Map<string, number>();
  for (const w of words) {
    if (!isNoiseWord(w) && !seen.has(w) && !ignoredSet.has(w)) {
      freqMap.set(w, (freqMap.get(w) ?? 0) + 1);
    }
  }
  for (const [w, freq] of freqMap.entries()) {
    if (freq >= 2) tryAdd(w, false);
  }

  // Higienização Genérica Automática:
  // Se um termo composto de 2+ palavras existe na lista (ex: "full stack", "ci/cd", "banco de dados", "testes unitarios"),
  // remove automaticamente as palavras soltas individuais (ex: "full", "stack", "ci", "cd", "testes", "unitarios")
  const allCompoundTerms = [...hardSkills, ...softSkills].filter((term) => term.includes(" ") || term.includes("/"));
  const subTokensToRemove = new Set<string>();

  for (const compound of allCompoundTerms) {
    const parts = compound.toLowerCase().split(/[\s/]+/);
    for (const part of parts) {
      if (part.length >= 2) {
        subTokensToRemove.add(part);
      }
    }
  }

  const finalHard = hardSkills.filter((s) => !subTokensToRemove.has(s) || s.includes(" ") || s.includes("/"));
  const finalSoft = softSkills.filter((s) => !subTokensToRemove.has(s) && !finalHard.includes(s) || s.includes(" ") || s.includes("/"));

  return { hardSkills: finalHard, softSkills: finalSoft, all: Array.from(new Set([...finalHard, ...finalSoft])) };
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
    const normKw = normalizeForSearch(kw);
    if (!normKw) continue;
    // Escapa caracteres especiais de regex e exige limites de palavra (word boundary ou caracteres não alfanuméricos)
    const escapedKw = normKw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:^|[^a-z0-9+#.-])${escapedKw}(?:$|[^a-z0-9+#.-])`, "i");
    
    if (regex.test(norm)) {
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
  "education": [{ "institution": "", "degree": "", "fieldOfStudy": "", "period": "" }],
  "certifications": [{ "name": "", "issuer": "", "issueDate": "", "description": "" }],
  "skills": ""
}

INSTRUÇÕES CRÍTICAS DE EXTRAÇÃO PARA EDUCAÇÃO E CERTIFICAÇÕES (ESPECIALMENTE LINKEDIN):
- Em "education" (Formação Acadêmica):
  * "institution": Nome da universidade ou faculdade (ex: "Universidade de Exemplo", "Faculdade X").
  * "degree": Título completo ou grau da formação obtida (ex: "Bacharelado em Engenharia de Software", "Bacharelado em Administração", "Tecnólogo em Redes").
  * "fieldOfStudy": Especificação do curso, especialização ou área de estudo (ex: "Software Engineering", "Administração de Empresas", "Sistemas de Informação"). NUNCA junte com o campo degree nem repita o título grau!
  * "period": O período de realização ou conclusão (ex: "2015 - 2019" ou "janeiro de 2018 - dezembro de 2022"). NÃO inclua no campo degree ou fieldOfStudy!
- Em "certifications" (Certificações):
  * "name": Nome da certificação/licença (ex: "AWS Certified Solutions Architect").
  * "issuer": Organização emissora (ex: "Microsoft", "Amazon Web Services").
  * "issueDate": Data de emissão ou validade se houver.
  * "description": Credencial ou detalhes adicionais.`;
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

const EducationSchema = z.object({
  institution: z.string(),
  degree: z.string(),
  fieldOfStudy: z.string(),
  period: z.string(),
});

const CertificationSchema = z.object({
  name: z.string(),
  issuer: z.string().optional(),
  issueDate: z.string().optional(),
  description: z.string().optional(),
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
  education: z.union([z.array(EducationSchema), z.string()]),
  certifications: z.union([z.array(CertificationSchema), z.string()]),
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
  ignoredKeywords: z.array(z.string()).optional(),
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

async function refineKeywordsWithAi(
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

async function getOrRefineKeywords(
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

// ---------------------------------------------------------------------------
// Server Function Apenas para Análise Inicial (Sem Otimizar/Reescrever)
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
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("Falta definir GEMINI_API_KEY no arquivo .env");

    // Limpa o cache de palavras-chave para garantir que uma nova análise recarrega termos frescos
    keywordsCache.clear();

    const ignoredKeywords = data.ignoredKeywords || [];

    // 1. Extração por Regex + Refinamento com IA (Termos Compostos)
    const rawKeywords = extractJobKeywords(data.jobDescription, ignoredKeywords);
    const keywords = await getOrRefineKeywords(data.jobDescription, rawKeywords, ignoredKeywords, key);

    // 2. Texto do Perfil Original e Cálculo Matemático (80%)
    const originalProfileText = extractProfileText({
      summary: data.profile.summary,
      experiences: data.profile.experiences,
      skills: data.profile.skills,
      education: data.profile.education,
      certifications: data.profile.certifications,
    });
    const mathResult = calculateMatchScore(keywords, originalProfileText);
    const mathScore = mathResult.matchScore;

    // 3. Análise Semântica da IA (20%)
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

        if (Array.isArray(semRaw.recommendations)) {
          var generatedRecommendations = semRaw.recommendations.map(toText).filter(Boolean);
        }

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
          const metDiffs = semanticAnalysisResult.differentials.filter((d) => d.met).length;
          const diffBonus = Math.round((metDiffs / totalDiffs) * 15);
          semPoints += diffBonus;
        } else {
          if (semanticAnalysisResult.titleMatch.compatible) semPoints += 15;
        }
        semanticScore = Math.min(100, semPoints);
      }
    } catch (e) {
      console.warn("Análise semântica falhou na análise original:", e);
    }

    const finalMatchScore = Math.round(
      mathScore * WEIGHT_MATHEMATICAL + semanticScore * WEIGHT_SEMANTIC
    );

    logAiInteraction("ANALYZE_ORIGINAL_SUMMARY", {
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
        finalScoreRoundedPercent: finalMatchScore,
      },
    });

    console.log("\n==================== [LOG ANÁLISE INICIAL] ====================");
    console.log("📊 SCORE MATEMÁTICO (80%):", mathScore, "%");
    console.log("🧠 SCORE SEMÂNTICO IA (20%):", semanticScore, "%");
    console.log("🎯 SCORE FINAL ANÁLISE INICIAL:", finalMatchScore, "%");
    console.log("=========================================================================\n");

    return {
      matchScore: Math.min(100, Math.max(0, finalMatchScore)),
      originalMatchScore: Math.min(100, Math.max(0, finalMatchScore)),
      mathScore,
      semanticScore,
      semanticAnalysis: semanticAnalysisResult,
      matchedKeywords: mathResult.matchedKeywords,
      missingKeywords: mathResult.missingKeywords,
      optimizedSummary: data.profile.summary,
      optimizedExperiences: data.profile.experiences.map((exp) => ({
        company: exp.company,
        role: exp.role,
        period: exp.period,
        bullets: splitBullets(exp.description),
      })),
      prioritizedSkills: data.profile.skills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      recommendations: (typeof generatedRecommendations !== "undefined" && generatedRecommendations.length > 0)
        ? generatedRecommendations
        : mathResult.missingKeywords.length > 0
        ? [
            `Considere incluir as palavras-chave ausentes no seu perfil: ${mathResult.missingKeywords.slice(0, 3).join(", ")}.`,
            "Detallhe melhor o impacto e os resultados nas suas experiências profissionais.",
            "Utilize a Otimização por IA para reescrever seus pontos chave no formato padrão de triagem.",
          ]
        : ["Seu perfil apresenta boa cobertura das palavras-chave principais da vaga."],
    };
  });

// ---------------------------------------------------------------------------
// Server Function Principal de Otimização
// ---------------------------------------------------------------------------

export const optimizeResume = createServerFn({ method: "POST" })
  .validator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }) => {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("Falta definir GEMINI_API_KEY no arquivo .env");

    const allowCreative = !!data.allowCreativeAdaptation;
    const ignoredKeywords = data.ignoredKeywords || [];

    // FASE 1: Extração por Regex + Refinamento com IA (Termos Compostos)
    // As palavras-chave da vaga são extraídas uma única vez por vaga e armazenadas em cache determinístico
    const rawKeywords = extractJobKeywords(data.jobDescription, ignoredKeywords);
    const keywords = await getOrRefineKeywords(data.jobDescription, rawKeywords, ignoredKeywords, key);

    // FASE 2: Score ORIGINAL (Calculado de forma independente no texto original)
    const originalProfileText = extractProfileText({
      summary: data.profile.summary,
      experiences: data.profile.experiences,
      skills: data.profile.skills,
      education: data.profile.education,
      certifications: data.profile.certifications,
    });
    const originalResult = calculateMatchScore(keywords, originalProfileText);
    const originalMatchScore = data.currentOptimized?.originalMatchScore ?? originalResult.matchScore;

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
      // MODO DE CRIAÇÃO E OTIMIZAÇÃO INICIAL (Gera o currículo baseado no perfil e na vaga)
      system = `Você é um especialista em otimização de currículos para sistemas ATS (Applicant Tracking System).

DIRETRIZ INDERROGÁVEL DE SEGURANÇA E FIDELIDADE:
Sua ÚNICA função é reescrever o currículo no formato JSON estruturado exigido. NUNCA invente habilidades e NUNCA altere fatos reais do perfil.

REGRAS DE OTIMIZAÇÃO:

${allowCreative
  ? `MODO ADAPTATIVO (ativado pelo usuário):
- Você PODE incorporar as Hard Skills/Ferramentas ausentes nos bullets se verossímil: [${missingHard.join(", ")}]
- Você DEVE incorporar as Soft Skills/Práticas ausentes nos bullets e resumo: [${missingSoft.join(", ")}]`
  : `MODO RIGOROSO (sem adaptação criativa - ESTRITAMENTE FACTUAL E SEM INVENÇÕES):
- PROIBIDO ABSOLUTAMENTE: NÃO adicione NENHUMA ferramenta, linguagem, tecnologia, prática, metodologia, norma ou sigla de setor ausente que o candidato não citou explicitamente em seu perfil (ex: NUNCA inclua termos como KYC, Compliance, novas ferramentas ou práticas não informadas).
- É ESTRITAMENTE PROIBIDO inventar qualificações, responsabilidades ou vivências em temas não presentes no perfil.
- A SUA FUNÇÃO É EXCLUSIVAMENTE reescrever e otimizar a clareza, a impessoalidade e o impacto dos fatos e competências que o candidato REALMENTE informou.`}

PRESERVAÇÃO OBRIGATÓRIA: Mantenha todas as palavras-chave já presentes: [${originalResult.matchedKeywords.join(", ")}]
${ignoredKeywords.length > 0 ? `TERMOS REMOVIDOS PELO USUÁRIO (PROIBIDO INCLUIR): [${ignoredKeywords.join(", ")}]. NUNCA adicione esses termos no currículo nem os considere como palavras-chave da vaga.` : ""}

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

- NÃO invente empresas, cargos, períodos, qualificações ou conquistas que não existem no perfil.
- INSTRUÇÕES DE EXPERIÊNCIAS PROFISSIONAIS:
  * Reescreva as experiências profissionais do candidato focando em impacto e contexto técnico.
  * Para cada experiência mantida, gere entre 3 a 5 bullets detalhados e nominalizados.
  * Se o histórico do perfil for extenso, priorize as experiências mais recentes e relevantes para a vaga.
- REGRAS PARA COMPETÊNCIAS (prioritizedSkills):
  * Retorne APENAS linguagens de programação, frameworks, bancos de dados, ferramentas técnicas, metodologias ou siglas de setor citadas pelo candidato (ex: PHP, Python, React, SQL, CI/CD, SOLID).
- ORDENAÇÃO: optimizedExperiences em ordem cronológica DECRESCENTE (mais recente primeiro).
- Responda em português brasileiro.`;

      prompt = `PERFIL DO USUÁRIO (fatos reais fornecidos pelo candidato):
${JSON.stringify(data.profile, null, 2)}

DESCRIÇÃO DA VAGA:
${data.jobDescription}

HARD SKILLS (ferramentas/tecnologias) já no perfil: [${keywords.hardSkills.filter((k) => originalResult.matchedKeywords.includes(k)).join(", ")}]
${
  allowCreative
    ? `HARD SKILLS ausentes a incorporar se plausível: [${missingHard.join(", ")}]
SOFT SKILLS/PRÁTICAS a incorporar organicamente: [${missingSoft.join(", ")}]`
    : `TERMOS E FERRAMENTAS AUSENTES (ESTRITAMENTE PROIBIDO ADICIONAR SE O CANDIDATO NÃO CITOU): [${[...missingHard, ...missingSoft].join(", ")}]`
}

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

    let baseSkillsList = (data.profile.skills || "")
      .split(/,\s*|\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (termsToRemove.length > 0) {
      baseSkillsList = baseSkillsList.filter(
        (s) => !termsToRemove.some((t) => s.toLowerCase().trim().includes(t))
      );
    }

    const mergedSkillsSet = new Set<string>();
    baseSkillsList.forEach((s) => mergedSkillsSet.add(s));
    rawSkills.forEach((s) => mergedSkillsSet.add(s));

    // GARANTIA ABSOLUTA: Nenhuma palavra-chave que já pontuava no perfil original é perdida durante a otimização
    originalResult.matchedKeywords.forEach((kw) => {
      const normKw = kw.toLowerCase().trim();
      if (
        !termsToRemove.includes(normKw) &&
        !ignoredKeywords.map((k) => k.toLowerCase().trim()).includes(normKw)
      ) {
        mergedSkillsSet.add(kw);
      }
    });

    let prioritizedSkills = Array.from(mergedSkillsSet);

    if (termsToRemove.length > 0) {
      prioritizedSkills = prioritizedSkills.filter((skill) => {
        const normSkill = skill.toLowerCase().trim();
        return !termsToRemove.some((term) => normSkill === term || normSkill.includes(term));
      });
    }



    const finalDocText = extractProfileText({
      summary: optimizedSummary,
      experiences: optimizedExperiences.map((exp) => ({
        role: exp.role, company: exp.company,
        description: exp.bullets.join(" "), bullets: exp.bullets,
      })),
      skills: prioritizedSkills.join(", "),
      education: data.profile.education,
      certifications: data.profile.certifications,
    });

    // Score matemático puro sobre o texto final do documento
    const mathResult = calculateMatchScore(keywords, finalDocText);
    const mathScore = mathResult.matchScore; // 0-100

    // FASE 5: Gerenciamento da Análise Semântica (20%)
    // Na otimização inicial, os 20% semânticos da análise inicial são mantidos constantes (o que varia são os 80% de palavras-chave).
    // Os 20% semânticos só são reavaliados pela IA se o usuário enviar uma Correção (isCorrectionMode) ou se a Adaptação Criativa estiver ativa (allowCreative).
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
        const userExpDescriptions = optimizedExperiences.map((e) => `${e.role} na ${e.company}: ${e.bullets.join("; ")}`).join("\n");

        const optEdu = Array.isArray(data.profile.education)
          ? data.profile.education
              .map((e) => [e.degree, e.fieldOfStudy ? `em ${e.fieldOfStudy}` : "", e.institution ? `(${e.institution})` : "", e.period].filter(Boolean).join(" "))
              .filter(Boolean)
              .join("; ")
          : data.profile.education || "Não informada";

        const optCert = Array.isArray(data.profile.certifications)
          ? data.profile.certifications
              .map((c) => [c.name, c.issuer ? `por ${c.issuer}` : "", c.issueDate, c.description].filter(Boolean).join(" "))
              .filter(Boolean)
              .join("; ")
          : data.profile.certifications || "Nenhuma";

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
          const metDiffs = semanticAnalysisResult.differentials.filter((d) => d.met).length;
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

    // CÁLCULO INDEPENDENTE DO CURRÍCULO OTIMIZADO:
    // 80% Matemático (palavras-chave encontradas no texto otimizado) + 20% Semântico (IA)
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

    console.log("\n==================== [LOG OTIMIZAÇÃO / REANÁLISE] ====================");
    console.log("📊 SCORE MATEMÁTICO OTIMIZADO (80%):", mathScore, "%");
    console.log("🧠 SCORE SEMÂNTICO IA (20%):", semanticScore, "%");
    console.log("🎯 SCORE FINAL OTIMIZADO:", rawOptimizedScore, "%");
    console.log("=========================================================================\n");

    const explanation = isCorrectionMode
      ? toText(firstValue(asRecord(raw), ["explanation", "explicacao", "reasoning", "raciocinio"]))
      : "";

    return {
      matchScore: Math.min(100, Math.max(0, rawOptimizedScore)),
      originalMatchScore: Math.min(100, Math.max(0, originalMatchScore)),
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

    logAiInteraction("PARSE_FILE_REQUEST", { filename: name, fileType: mimeType });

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

    logAiInteraction("PARSE_FILE_RESPONSE", { filename: name, rawText: text });

    return normalizeProfile(extractJson(text));
  });
