/**
 * MÓDULO: ats-calculator.ts
 * O QUE FAZ: Calcula a nota de compatibilidade (Score de 0 a 100%) entre o currículo e a vaga,
 * comparando as palavras-chave encontradas com a regra matemática de 80/20.
 */

import { normalizeForSearch } from "./ats-helpers";
import type { JobKeywords } from "./ats-keywords";

export const WEIGHT_MATHEMATICAL = 0.8;
export const WEIGHT_SEMANTIC = 0.2;

export function calculateMatchScore(
  keywords: JobKeywords,
  profileText: string,
): { matchedKeywords: string[]; missingKeywords: string[]; matchScore: number } {
  const norm = normalizeForSearch(profileText);
  const matched: string[] = [];
  const missing: string[] = [];

  for (const kw of keywords.all) {
    const normKw = normalizeForSearch(kw);
    if (!normKw) continue;

    // Se o termo for composto por barra (ex: "html/css"), verifica se as duas partes isoladas existem no perfil
    let isMatched = false;
    if (normKw.includes("/")) {
      const parts = normKw.split("/").map((p) => p.trim()).filter(Boolean);
      isMatched = parts.every((part) => {
        const escapedPart = part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const partRegex = new RegExp(`(?:^|[^a-z0-9+#.-])${escapedPart}(?:$|[^a-z0-9+#.-])`, "i");
        return partRegex.test(norm);
      });
    }

    if (!isMatched) {
      const escapedKw = normKw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(?:^|[^a-z0-9+#.-])${escapedKw}(?:$|[^a-z0-9+#.-])`, "i");
      isMatched = regex.test(norm);
    }

    if (isMatched) {
      matched.push(kw);
    } else {
      missing.push(kw);
    }
  }

  const total = keywords.all.length;
  const score = total > 0 ? Math.round((matched.length / total) * 100) : 0;
  return { matchedKeywords: matched, missingKeywords: missing, matchScore: score };
}

export function extractProfileText(profile: {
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
  languages?: Array<{ language?: string; level?: string }>;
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
      if (cert.workload) parts.push(cert.workload);
    }
  } else if (typeof profile.certifications === "string" && profile.certifications) {
    parts.push(profile.certifications);
  }

  // Idiomas entram no texto para matching determinístico de keywords
  if (Array.isArray(profile.languages)) {
    for (const lang of profile.languages) {
      if (lang.language) parts.push(lang.language);
      if (lang.level) parts.push(lang.level);
    }
  }

  return parts.filter(Boolean).join(" ");
}

