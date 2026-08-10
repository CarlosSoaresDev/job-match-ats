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

export function splitBullets(text: string): string[] {
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s•*-]+/, "").trim())
    .filter(Boolean);
}
