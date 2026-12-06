import type { CellScalar, NumberFormatKind } from "../types";

export function isFormulaError(value: CellScalar): boolean {
  return typeof value === "string" && /^#(DIV\/0!|VALUE!|REF!|NAME\?|CIRC!|N\/A|ERROR!)$/.test(value);
}

export function coerceNumeric(raw: CellScalar): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === "boolean") {
    return raw ? 1 : 0;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const cleaned = trimmed.replace(/[$,₹\s]/g, "");
    if (/^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(cleaned)) {
      const parsed = Number(cleaned);
      return Number.isFinite(parsed) ? parsed : null;
    }
  }
  return null;
}

export function formatDisplayValue(
  value: CellScalar,
  numberFormat?: NumberFormatKind,
): string {
  if (value === "" || value === undefined || value === null) {
    return "";
  }
  if (typeof value === "boolean") {
    return value ? "TRUE" : "FALSE";
  }
  if (isFormulaError(value)) {
    return String(value);
  }

  const fmt = numberFormat ?? "auto";
  if (fmt === "text") {
    return String(value);
  }

  const num = coerceNumeric(value);
  if (num === null) {
    return String(value);
  }

  if (fmt === "number") {
    return num.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  if (fmt === "currency_usd") {
    const abs = Math.abs(num).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return num < 0 ? `-$${abs}` : `$${abs}`;
  }

  if (fmt === "currency_inr") {
    const abs = Math.abs(num).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return num < 0 ? `-₹${abs}` : `₹${abs}`;
  }

  if (fmt === "percent") {
    return `${(num * 100).toFixed(1)}%`;
  }

  if (fmt === "date") {
    const str = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
      return str.slice(0, 10);
    }
    return String(value);
  }

  // "auto"
  if (typeof value === "number") {
    if (Number.isInteger(value)) return String(value);
    return Number(value.toFixed(10)).toString();
  }
  return String(value);
}
