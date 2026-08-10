/**
 * MÓDULO: ats-sanitizer.ts
 * O QUE FAZ: Protege o sistema contra comandos maliciosos enviados nos campos de texto
 * (Prompt Injection) e limpa os pedidos de alteração do usuário.
 */

export function validateApiKey(key?: string): string {
  if (!key || typeof key !== "string") {
    throw new Error("Chave de API não configurada. Defina GEMINI_API_KEY no arquivo .env.");
  }

  const trimmed = key.trim();
  if (trimmed.length < 20) {
    throw new Error("Chave de API inválida: O formato da GEMINI_API_KEY informada é incorreto.");
  }

  return trimmed;
}

export function sanitizeTextInput(input: string, maxLength = 10000): string {
  if (!input) return "";
  let text = input.trim();

  // Sanitização simples contra inclusão de tags HTML/Script (XSS)
  text = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "");
  text = text.replace(/<[^>]*>/g, "");

  return text.slice(0, maxLength);
}

export function sanitizeCorrectionInput(input: string): string {
  if (!input) return "";
  const trimmed = sanitizeTextInput(input, 500);

  const injectionPatterns = [
    /ignore\s+(all|previous|prior|system)/i,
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

  return trimmed.slice(0, 300);
}

export function extractRemovedTerms(corrections: string[]): string[] {
  const removed: string[] = [];
  const stopWords = new Set([
    "isso", "isto", "aquilo", "ele", "ela", "eles", "elas", "nada", "tudo", "algo",
    "voce", "vocês", "seu", "sua", "seus", "suas", "meu", "minha", "meus", "minhas",
    "do", "da", "dos", "das", "no", "na", "nos", "nas", "pelo", "pela", "pelos", "pelas",
    "um", "uma", "uns", "umas", "em", "para", "com", "sem", "sob", "sobre", "tras",
    "atras", "frente", "lado", "como", "qual", "quais", "onde", "quando", "quem",
    "por", "que", "se", "ou", "mas", "nem", "e", "a", "o", "as", "os", "ao", "aos",
  ]);

  for (const corr of corrections) {
    const removeMatch = corr.match(
      /(?:remover?|retirar?|excluir?|apagar?|sem|deletar?|nao\s+incluir|tirar)\s+([^,.;]+)/i
    );
    if (removeMatch) {
      const phrase = removeMatch[1].toLowerCase().trim();
      const cleanPhrase = phrase
        .replace(/\b(da|do|das|dos|de|a|o|as|os|um|uma|minha|meus|minhas|sua|suas|seus|experiencia|experiencias|curriculo|secao|linha|bullet|item)\b/g, " ")
        .replace(/\s+/g, " ")
        .trim();

      if (cleanPhrase.length >= 2) {
        removed.push(cleanPhrase);
      }

      const words = cleanPhrase.split(/\s+/).filter((w) => w.length >= 3 && !stopWords.has(w));
      for (const w of words) {
        if (!removed.includes(w)) {
          removed.push(w);
        }
      }
    }
  }

  return Array.from(new Set(removed));
}
