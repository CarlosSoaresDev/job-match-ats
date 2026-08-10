import { describe, it, expect } from "vitest";
import { ensureUrl } from "../lib/export.utils";

describe("Utilitários de Exportação & Sanitização de Dados", () => {
  describe("1. Normalização de URLs (ensureUrl)", () => {
    it("deve adicionar o prefixo https:// para URLs sem protocolo", () => {
      expect(ensureUrl("linkedin.com/in/usuario")).toBe("https://linkedin.com/in/usuario");
      expect(ensureUrl("github.com/usuario")).toBe("https://github.com/usuario");
    });

    it("deve preservar URLs que já possuem protocolo http:// ou https://", () => {
      expect(ensureUrl("http://meusite.com")).toBe("http://meusite.com");
      expect(ensureUrl("https://linkedin.com/in/usuario")).toBe("https://linkedin.com/in/usuario");
    });

    it("deve retornar string vazia para entradas nulas ou em branco", () => {
      expect(ensureUrl("")).toBe("");
      expect(ensureUrl("   ")).toBe("");
    });
  });
});
