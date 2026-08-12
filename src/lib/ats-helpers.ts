/**
 * MÓDULO: ats-helpers.ts
 * O QUE FAZ: Contém funções auxiliares básicas de texto, como formatar URLs,
 * limpar espaços em branco e extrair dados simples de listas.
 */

import { z } from "zod";
import type { Certification, Education } from "./resume-types";

export function extractJson(text: string): unknown | null {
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

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function firstValue(source: Record<string, unknown>, keys: string[]): unknown {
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

export function toText(value: unknown): string {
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

export function toTextArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(toText).filter(Boolean);
  const text = toText(value);
  if (!text) return [];
  return text
    .split(/\n|;|,(?=\s*[A-Za-z0-9])/)
    .map((item) => item.replace(/^[-*]\s*/, "").trim())
    .filter(Boolean);
}

export function normalizeUrl(value: unknown): string {
  const text = toText(value);
  if (!text) return "";
  return text.replace(/^https?:\/\//i, "").replace(/\/+$/, "").trim();
}

export function normalizeForSearch(value: string): string {
  if (!value) return "";
  return value
    .replace(/(\w+)-\s*[\r\n]+\s*(\w+)/g, "$1$2")
    .replace(/[\r\n]+/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+#\-/ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseDateScore(dateStr?: string): number {
  if (!dateStr) return 0;
  const str = normalizeForSearch(dateStr);

  // Extrai o ano de 4 dígitos
  const yearMatch = str.match(/(\d{4})/);
  if (!yearMatch) return 0;
  const year = parseInt(yearMatch[1], 10);

  // Mapeia meses em português e inglês (completos e abreviados)
  const monthMap: Record<string, number> = {
    jan: 1, janeiro: 1, january: 1,
    fev: 2, fevereiro: 2, feb: 2, february: 2,
    mar: 3, marco: 3, march: 3,
    abr: 4, abril: 4, apr: 4, april: 4,
    mai: 5, maio: 5, may: 5,
    jun: 6, junho: 6, june: 6,
    jul: 7, julho: 7, july: 7,
    ago: 8, agosto: 8, aug: 8, august: 8,
    set: 9, setembro: 9, sep: 9, september: 9,
    out: 10, outubro: 10, oct: 10, october: 10,
    nov: 11, novembro: 11, november: 11,
    dez: 12, dezembro: 12, dec: 12, december: 12,
  };

  let month = 0;

  // Checagem 1: Formato numérico MM/YYYY ou M/YYYY (ex: 04/2026 ou 4/2026)
  const numMonthMatch = str.match(/(?:^|[^\d])(\d{1,2})[\/\-](\d{4})/);
  if (numMonthMatch) {
    const m = parseInt(numMonthMatch[1], 10);
    if (m >= 1 && m <= 12) {
      month = m;
    }
  }

  // Checagem 2: Nome/Abreviatura do mês (ex: "mar de 2026" ou "abril de 2026")
  if (!month) {
    for (const [key, val] of Object.entries(monthMap)) {
      const regex = new RegExp(`(?:^|[^a-z0-9])${key}(?:$|[^a-z0-9])`, "i");
      if (regex.test(str)) {
        month = val;
        break;
      }
    }
  }

  return year * 100 + month;
}

export function splitBullets(text: string): string[] {
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s•*-]+/, "").replace(/^[.\s]+/, "").trim())
    .filter(Boolean);
}

