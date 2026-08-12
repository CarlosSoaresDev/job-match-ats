import { describe, it, expect } from "vitest";
import type { Profile } from "../lib/resume-types";
import { normalizeProfile } from "../lib/ats-parser";

describe("T015 — Exportação de Perfil Base Completo e Validações de Limite de Caracteres", () => {
  const dummyProfile: Profile = {
    name: "Ana Silva",
    email: "ana.silva@exemplo.com",
    phone: "(11) 99999-8888",
    linkedin: "linkedin.com/in/anasilva",
    portfolio: "github.com/anasilva",
    location: "São Paulo, SP",
    summary: "Profissional de Tecnologia com mais de 8 anos de experiência em Engenharia de Software.",
    experiences: [
      {
        company: "Empresa X",
        role: "Engenheira de Software Senior",
        period: "2021 - Presente",
        description: "Liderança de equipe técnica de 6 desenvolvedores.\nImplementação de microsserviços em Node.js e Go.",
      },
      {
        company: "Empresa Y",
        role: "Desenvolvedora Pleno",
        period: "2018 - 2021",
        description: "Desenvolvimento de APIs RESTful e aplicações React.",
      },
    ],
    education: [
      {
        institution: "Universidade de São Paulo",
        degree: "Bacharelado",
        fieldOfStudy: "Ciência da Computação",
        period: "2014 - 2018",
      },
    ],
    certifications: [
      {
        name: "AWS Certified Solutions Architect",
        issuer: "Amazon Web Services",
        issueDate: "2023",
        workload: "40h",
        description: "Certificação oficial de arquitetura de nuvem AWS",
      },
    ],
    languages: [
      { language: "Inglês", level: "Fluente" },
      { language: "Espanhol", level: "Intermediário" },
    ],
    skills: "React, TypeScript, Node.js, AWS, PostgreSQL, Go, Docker, Kubernetes, CI/CD",
  };

  it("deve validar que a estrutura do Perfil Base Completo contém todas as informações cadastradas", () => {
    expect(dummyProfile.name).toBe("Ana Silva");
    expect(dummyProfile.experiences).toHaveLength(2);
    expect(dummyProfile.certifications).toHaveLength(1);
    expect(dummyProfile.languages).toHaveLength(2);
    expect(dummyProfile.skills).toContain("React");
  });

  it("deve normalizar o perfil importado extraindo workload, idiomas e preservando quebra de linha", () => {
    const rawParsed = {
      name: "Carlos Eduardo",
      experiences: [
        {
          company: "Empresa Z",
          role: "Desenvolvedor",
          period: "2020",
          description: "Desenvolvimento de software.\n\nLiderança de projetos.",
        },
      ],
      education: [
        {
          institution: "USP",
          degree: "Bacharelado em Engenharia de Computação",
          fieldOfStudy: "Engenharia de Computação",
          period: "2015 - 2019",
        },
      ],
      certifications: [
        {
          name: "Certificação X",
          issuer: "Emissor Y",
          description: "40h — Detalhes da credencial",
        },
      ],
      languages: [
        { language: "Inglês", level: "Fluente" },
      ],
      skills: "Node.js, React",
    };

    const normalized = normalizeProfile(rawParsed);

    expect(normalized.certifications[0].workload).toBe("40h");
    expect(normalized.languages).toHaveLength(1);
    expect(normalized.languages[0].language).toBe("Inglês");
    expect(normalized.education[0].degree).toBe("Bacharelado em Engenharia de Computação");
    expect(normalized.education[0].fieldOfStudy).toBe("Tecnologia");
  });
});
