/**
 * MÓDULO: ats-keywords.ts
 * O QUE FAZ: Identifica e extrai automaticamente as palavras-chave importantes da vaga
 * (como tecnologias, ferramentas e conhecimentos) ignorando palavras comuns ou sem sentido.
 */

import { normalizeForSearch } from "./ats-helpers";

const NOISE_WORDS = new Set<string>([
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
  "the","a","an","and","or","but","in","on","at","to","for","of","with","by",
  "from","as","is","was","are","were","be","been","being","have","has","had",
  "do","does","did","will","would","could","should","may","might","must","shall",
  "can","not","no","its","our","your","their","this","that","these","those",
  "we","you","he","she","they","it","who","which","what","when","where","how",
  "why","all","any","both","each","few","more","most","other","some","such",
  "than","too","very","just","about","into","over","after","before","between",
  "through","during","above","below","under","then","also","only","even","well",
  "weare","hiring","seeking","looking",
  "ac","al","ap","am","ba","ce","df","es","go","ma","mt","ms","mg","pa","pb",
  "pr","pe","pi","rj","rn","rs","ro","rr","sc","sp","se","to",
  "sao","paulo","rio","janeiro","belo","horizonte","brasilia","curitiba",
  "fortaleza","manaus","porto","alegre","recife","goiania","belem","osasco",
  "campinas","uberlandia","florianopolis","natal","maceio","teresina","campo",
  "grande","joao","pessoa","aracaju","macapa","palmas","regiao","cidade","pais",
  "presencial","hibrido","remoto","home","office","flexivel","modelo","local",
  "vaga","posicao","cargo","funcao","oportunidade","oportunidades","trabalho",
  "contribuir","participar","colaborar","apoiar","atuar","trabalhar","atender",
  "garantir","realizar","construir","manter","buscar","oferecer","valorizar",
  "desenvolver","implementar","gerenciar","coordenar","liderar","executar",
  "analisar","monitorar","planejar","definir","criar","projetar","entregar",
  "suportar","resolver","investigar","identificar","avaliar","comunicar",
  "documentar","integrar","otimizar","automatizar","configurar","implantar",
  "contribute","participate","collaborate","support","ensure","maintain","build",
  "create","design","develop","implement","manage","lead","deliver","analyze",
  "monitor","plan","define","resolve","identify","evaluate","drive","work",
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
  "junior","pleno","senior","estagio","estagiario","trainee","lider","gestor",
  "analista","especialista","coordenador","gerente","diretor","ti","bex",
  "jr","pl","sr","lead","head","staff","tech","associate","intern",
  "backend","frontend","fullstack","mobile","web","cloud","data","devex","idp",
  "internal","platform","buscamos","oferecemos","valorizamos","nova","novo",
  "novos","novas","grande","grandes","forte","fortes","boas","bons","nacional",
  "internacional","brasil","brazil",
]);

const NOISE_SUFFIXES = /^(.{4,})(ando|endo|indo|ondo|undo|ado|ido|udo|aria|eria|oria|avel|ivel|mente|cao|coes|dade|dades|mento|mentos|ncia|ncias|agem|agens|ismo|ista|oso|osa|osos|osas|ura|uras|oes|ao)$/;
const NOISE_VERB_INF = /^.{3,}(ar|er|ir)$/;
const NOISE_EN_SUFFIXES = /^(.{4,})(tion|tions|sion|sions|ment|ments|ness|ance|ence|ity|ies|able|ible|ous|ive|less|ally|enly|edly|ting|ling|ning|ring|sing|zing)$/;

export function isNoiseWord(normalized: string): boolean {
  if (normalized === "e/ou" || normalized === "and/or" || normalized === "e" || normalized === "ou") return true;
  const clean = normalized.replace(/[^a-z0-9]/g, "");
  if (!clean || clean.length < 2) return true;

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
  hardSkills: string[];
  softSkills: string[];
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

  (jobDescription.match(/\b[A-Z][A-Z0-9]{1,9}\b/g) ?? []).forEach((w) => tryAdd(w, true));

  (jobDescription.match(/\b[A-Za-z0-9+#.-]+\b/g) ?? []).forEach((w) => {
    const norm = normalizeForSearch(w);
    if (/^(mysql|mongodb|typescript|javascript|postgres|postgresql|oracle|sqlserver|sqlite|redis|elasticsearch|dynamodb|mariadb|firebase|supabase|neo4j|cassandra|kafka|rabbitmq|docker|kubernetes|aws|gcp|azure|react|angular|vue|nextjs|nuxt|svelte|express|nest|nestjs|node|nodejs|python|java|csharp|golang|ruby|php|laravel|django|spring|flutter|react-native|graphql|rest|grpc|jest|cypress|vitest|tailwind|bootstrap|sass|webpack|vite|git|github|gitlab|bitbucket|jenkins|terraform|ansible)$/i.test(norm)) {
      tryAdd(w, true);
    } else if (/^[A-Z][a-z]+(?:[A-Z][a-z0-9]+)+\b/.test(w)) {
      tryAdd(w, true);
    }
  });

  (jobDescription.match(/\b\w+[.+#/-]\w[\w.+#/-]*\b/g) ?? [])
    .filter((t) => t.length >= 2)
    .forEach((w) => tryAdd(w, true));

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
