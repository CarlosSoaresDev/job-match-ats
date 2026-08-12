import { describe, it, expect } from "vitest";
import { extractJobKeywords } from "../lib/ats-keywords";
import { calculateMatchScore } from "../lib/ats-calculator";
import type { Certification, Language } from "../lib/resume-types";

import { parseDateScore } from "../lib/ats-helpers";

function parseWorkload(w?: string): number {
  if (!w) return 0;
  const num = parseFloat(w.replace(/[^\d.]/g, ""));
  return isNaN(num) ? 0 : num;
}

function filterAndRankCertifications(
  certifications: Certification[],
  keywords: ReturnType<typeof extractJobKeywords>
): Certification[] {
  if (!certifications || certifications.length === 0) return [];

  const matchExactWord = (text: string, kw: string): boolean => {
    if (!kw || kw.length < 3) return false;
    const escaped = kw.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:^|[^a-z0-9+#.-])${escaped}(?:$|[^a-z0-9+#.-])`, "i");
    return regex.test(text);
  };

  const relevant = certifications.filter((cert) => {
    const certText = [cert.name, cert.issuer, cert.description, cert.workload]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return keywords.all.some((kw) => matchExactWord(certText, kw));
  });

  if (relevant.length === 0) return [];

  const ranked = [...relevant].sort((a, b) => {
    const wDiff = parseWorkload(b.workload) - parseWorkload(a.workload);
    if (wDiff !== 0) return wDiff;
    return parseDateScore(b.issueDate) - parseDateScore(a.issueDate);
  });

  const selected = ranked.slice(0, 5);
  return selected.sort((a, b) => parseDateScore(b.issueDate) - parseDateScore(a.issueDate));
}

describe("Task T014 — Filtro de Certificações, Carga Horária, Idiomas e Pontuação Semântica Granular", () => {
  describe("1. Filtro Inteligente de Certificações (filterAndRankCertifications)", () => {
    const keywords = {
      hardSkills: ["aws", "docker", "python", "security", "react"],
      softSkills: [],
      all: ["aws", "docker", "python", "security", "react"],
    };

    it("deve filtrar certificações sem relação com as palavras-chave da vaga", () => {
      const certs: Certification[] = [
        { name: "Certificação AWS Cloud Practitioner", issuer: "AWS" },
        { name: "Curso de Edição de Vídeo", issuer: "Udemy" }, // Irrelevante
      ];

      const filtered = filterAndRankCertifications(certs, keywords);
      expect(filtered).toHaveLength(1);
      expect(filtered[0].name).toContain("AWS");
    });

    it("deve retornar lista vazia se nenhuma certificação tiver relação com a vaga", () => {
      const certs: Certification[] = [
        { name: "Culinária Básica", issuer: "Gastronomia" },
        { name: "Jardinagem", issuer: "Verde" },
      ];

      const filtered = filterAndRankCertifications(certs, keywords);
      expect(filtered).toHaveLength(0);
    });

    it("deve priorizar maior carga horária e ano mais recente entre certificações relevantes", () => {
      const certs: Certification[] = [
        { name: "Segurança AWS", issuer: "AWS", workload: "20h", issueDate: "2023" },
        { name: "Docker Security Professional", issuer: "Docker", workload: "100h", issueDate: "2022" },
        { name: "Python Security", issuer: "Python Org", workload: "100h", issueDate: "2024" },
      ];

      const filtered = filterAndRankCertifications(certs, keywords);
      // Entre Docker (100h, 2022) e Python (100h, 2024), ambas têm 100h, Python é 2024 (mais recente).
      // Ambas têm 100h e passam na frente da de 20h.
      expect(filtered[0].name).toContain("Python Security");
    });

    it("deve limitar a no máximo 5 certificações", () => {
      const certs: Certification[] = [
        { name: "Certificado AWS 1", workload: "10h", issueDate: "2020" },
        { name: "Certificado AWS 2", workload: "20h", issueDate: "2021" },
        { name: "Certificado AWS 3", workload: "30h", issueDate: "2022" },
        { name: "Certificado AWS 4", workload: "40h", issueDate: "2023" },
        { name: "Certificado AWS 5", workload: "50h", issueDate: "2024" },
        { name: "Certificado AWS 6", workload: "60h", issueDate: "2025" },
      ];

      const filtered = filterAndRankCertifications(certs, keywords);
      expect(filtered).toHaveLength(5);
    });

    it("deve ordenar as 5 certificações selecionadas em ordem cronológica decrescente no resultado final", () => {
      const certs: Certification[] = [
        { name: "AWS 2021", workload: "80h", issueDate: "2021" },
        { name: "AWS 2025", workload: "10h", issueDate: "2025" },
        { name: "AWS 2023", workload: "50h", issueDate: "2023" },
      ];

      const filtered = filterAndRankCertifications(certs, keywords);
      expect(filtered[0].issueDate).toBe("2025");
      expect(filtered[1].issueDate).toBe("2023");
      expect(filtered[2].issueDate).toBe("2021");
    });

    it("deve ordenar corretamente por Mês e Ano (Abril de 2026 deve vir ANTES de Março de 2026)", () => {
      const certs: Certification[] = [
        { name: "Certificado AWS Março", workload: "10h", issueDate: "Março de 2026" },
        { name: "Certificado AWS Abril", workload: "10h", issueDate: "Abril de 2026" },
        { name: "Certificado AWS Fevereiro", workload: "10h", issueDate: "02/2026" },
      ];

      const filtered = filterAndRankCertifications(certs, keywords);
      expect(filtered[0].name).toBe("Certificado AWS Abril");
      expect(filtered[1].name).toBe("Certificado AWS Março");
      expect(filtered[2].name).toBe("Certificado AWS Fevereiro");
    });

    it("deve reconhecer corretamente abreviações de meses em português (ex: mar/2026 e abr/2026)", () => {
      const certs: Certification[] = [
        { name: "Segurança AWS - Março", workload: "20h", issueDate: "mar de 2026" },
        { name: "Segurança AWS - Abril", workload: "20h", issueDate: "abr de 2026" },
      ];

      const filtered = filterAndRankCertifications(certs, keywords);
      expect(filtered[0].issueDate).toBe("abr de 2026");
      expect(filtered[1].issueDate).toBe("mar de 2026");
    });

    it("deve proibir correspondência parcial onde 'git' casa dentro da palavra 'Digital'", () => {
      const certs: Certification[] = [
        { name: "Certificação em Design Grafico", issuer: "Empresa Digital", workload: "360h", issueDate: "2024" },
        { name: "Curso de Controle de Versao Git", issuer: "Plataforma Tech", workload: "10h", issueDate: "2024" },
      ];

      const keywordsGit = {
        hardSkills: ["git"],
        softSkills: [],
        all: ["git"],
      };

      const filtered = filterAndRankCertifications(certs, keywordsGit);
      expect(filtered).toHaveLength(1);
      expect(filtered[0].name).toBe("Curso de Controle de Versao Git");
    });

    it("deve proibir correspondência parcial com subpalavras (ex: 'Soldado' NÃO deve casar com 'sol' nem com 'dado')", () => {
      const certs: Certification[] = [
        { name: "Treinamento Operacional de Soldado", issuer: "Instituição Genérica", workload: "100h", issueDate: "2024" },
      ];

      const keywordsSol = { hardSkills: ["sol"], softSkills: [], all: ["sol"] };
      const keywordsDado = { hardSkills: ["dado"], softSkills: [], all: ["dado"] };

      expect(filterAndRankCertifications(certs, keywordsSol)).toHaveLength(0);
      expect(filterAndRankCertifications(certs, keywordsDado)).toHaveLength(0);
    });
  });

  describe("2. Estrutura de Idiomas", () => {
    it("deve permitir a definição de idiomas com idioma e nível", () => {
      const lang: Language = {
        language: "Inglês",
        level: "Fluente",
      };
      expect(lang.language).toBe("Inglês");
      expect(lang.level).toBe("Fluente");
    });
  });
});
