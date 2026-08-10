/**
 * MÓDULO: ats-parser.ts
 * O QUE FAZ: Lê arquivos enviados pelo usuário em formato PDF ou Word (DOC/DOCX)
 * e extrai o texto do currículo organizando em seções (experiências, cursos, contatos).
 */

import { z } from "zod";
import {
  extractJson,
  asRecord,
  firstValue,
  toText,
  normalizeUrl,
} from "./ats-helpers";
import {
  ProfileSchema,
  ExperienceSchema,
  schemaInstruction,
} from "./ats-schemas";
import {
  generateTextWithFallback,
  logAiInteraction,
} from "./ats-ai-service";

export function normalizeExperience(value: unknown): z.infer<typeof ExperienceSchema> {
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

export function normalizeProfile(value: unknown): z.infer<typeof ProfileSchema> {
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

export async function parseResumeFileContent({
  base64Data,
  fileName,
  fileType,
  apiKey,
}: {
  base64Data: string;
  fileName: string;
  fileType?: string;
  apiKey: string;
}) {
  const lowerName = fileName.toLowerCase();
  const isDocxOrDoc = lowerName.endsWith(".docx") || lowerName.endsWith(".doc");

  let mimeType = fileType || "application/pdf";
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
          text: `Leia o texto completo a seguir, extraído de um documento Word (${fileName}), incluindo cabeçalho, contatos, links, resumo, experiências, formação, certificações e competências:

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
          filename: fileName,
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
        filename: fileName,
        mediaType: "application/pdf",
      },
    ];
  }

  logAiInteraction("PARSE_FILE_REQUEST", { filename: fileName, fileType: mimeType });

  const { text } = await generateTextWithFallback({
    apiKey,
    system,
    messages: [
      {
        role: "user",
        content: userContent,
      },
    ],
  });

  logAiInteraction("PARSE_FILE_RESPONSE", { filename: fileName, rawText: text });

  return normalizeProfile(extractJson(text));
}
