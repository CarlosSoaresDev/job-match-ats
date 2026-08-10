import { describe, it, expect } from "vitest";

describe("Validação de Requisitos de Formulário e Importação", () => {
  it("deve validar que nome e e-mail vazios ou contendo apenas espaços são considerados inválidos", () => {
    const checkValid = (name: string, email: string) => Boolean(name.trim() && email.trim());

    expect(checkValid("", "candidato@exemplo.com")).toBe(false);
    expect(checkValid("   ", "candidato@exemplo.com")).toBe(false);
    expect(checkValid("Candidato Fictício", "")).toBe(false);
    expect(checkValid("Candidato Fictício", "   ")).toBe(false);
    expect(checkValid("Candidato Fictício", "candidato@exemplo.com")).toBe(true);
  });

  it("deve validar extensões permitidas de arquivo de currículo (.pdf, .doc, .docx)", () => {
    const validExtensions = [".pdf", ".doc", ".docx"];
    const isExtensionValid = (fileName: string) =>
      validExtensions.some((ext) => fileName.toLowerCase().endsWith(ext));

    expect(isExtensionValid("curriculo.pdf")).toBe(true);
    expect(isExtensionValid("curriculo.DOCX")).toBe(true);
    expect(isExtensionValid("curriculo.doc")).toBe(true);
    expect(isExtensionValid("imagem.png")).toBe(false);
    expect(isExtensionValid("documento.txt")).toBe(false);
  });
});
