import type { CellScalar, SheetData, WorkbookData } from "../types";
import { cellKey, parseCellRef } from "./address";
import { coerceNumeric, isFormulaError } from "./format";

class FormulaError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

type Token =
  | { type: "number"; value: number }
  | { type: "string"; value: string }
  | { type: "bool"; value: boolean }
  | { type: "ident"; value: string }
  | { type: "op"; value: string }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "comma" }
  | { type: "colon" }
  | { type: "bang" }
  | { type: "eof" };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === '"') {
      let str = "";
      i += 1;
      while (i < expr.length) {
        if (expr[i] === '"' && expr[i + 1] === '"') {
          str += '"';
          i += 2;
        } else if (expr[i] === '"') {
          i += 1;
          break;
        } else {
          str += expr[i];
          i += 1;
        }
      }
      tokens.push({ type: "string", value: str });
      continue;
    }

    if (ch === "'") {
      let sheetIdent = "'";
      i += 1;
      while (i < expr.length) {
        if (expr[i] === "'" && expr[i + 1] === "'") {
          sheetIdent += "'";
          i += 2;
        } else if (expr[i] === "'") {
          sheetIdent += "'";
          i += 1;
          break;
        } else {
          sheetIdent += expr[i];
          i += 1;
        }
      }
      tokens.push({ type: "ident", value: sheetIdent });
      continue;
    }

    if (/\d/.test(ch) || (ch === "." && /\d/.test(expr[i + 1] ?? ""))) {
      const rest = expr.slice(i);
      const match = rest.match(/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/);
      if (match) {
        tokens.push({ type: "number", value: Number(match[0]) });
        i += match[0].length;
        continue;
      }
    }

    const two = expr.slice(i, i + 2);
    if (two === "<>" || two === "<=" || two === ">=") {
      tokens.push({ type: "op", value: two });
      i += 2;
      continue;
    }

    if ("+-*/^&=<>".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i += 1;
      continue;
    }
    if (ch === "," || ch === ";") {
      tokens.push({ type: "comma" });
      i += 1;
      continue;
    }
    if (ch === ":") {
      tokens.push({ type: "colon" });
      i += 1;
      continue;
    }
    if (ch === "!") {
      tokens.push({ type: "bang" });
      i += 1;
      continue;
    }

    if (/[A-Za-z_$]/.test(ch)) {
      const match = expr.slice(i).match(/^[A-Za-z0-9_$.]+/);
      if (match) {
        const word = match[0];
        const upper = word.toUpperCase();
        if (upper === "TRUE") {
          tokens.push({ type: "bool", value: true });
        } else if (upper === "FALSE") {
          tokens.push({ type: "bool", value: false });
        } else {
          tokens.push({ type: "ident", value: word });
        }
        i += word.length;
        continue;
      }
    }

    throw new FormulaError("#ERROR!");
  }

  tokens.push({ type: "eof" });
  return tokens;
}

type EvalArg =
  | { kind: "scalar"; value: CellScalar }
  | { kind: "range"; values: CellScalar[]; rows: number; cols: number; grid: CellScalar[][] };

function asScalar(arg: EvalArg): CellScalar {
  if (arg.kind === "scalar") return arg.value;
  return arg.values[0] ?? "";
}

function asNumber(val: CellScalar): number {
  if (isFormulaError(val)) throw new FormulaError(String(val));
  if (val === "") return 0;
  const n = coerceNumeric(val);
  if (n === null) throw new FormulaError("#VALUE!");
  return n;
}

function asBool(val: CellScalar): boolean {
  if (isFormulaError(val)) throw new FormulaError(String(val));
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  const s = String(val).trim().toUpperCase();
  if (s === "TRUE") return true;
  if (s === "FALSE" || s === "") return false;
  const n = Number(s);
  if (!Number.isNaN(n)) return n !== 0;
  throw new FormulaError("#VALUE!");
}

function compareScalars(a: CellScalar, b: CellScalar): number {
  if (isFormulaError(a)) throw new FormulaError(String(a));
  if (isFormulaError(b)) throw new FormulaError(String(b));

  const na = a === "" ? null : coerceNumeric(a);
  const nb = b === "" ? null : coerceNumeric(b);
  if (na !== null && nb !== null) {
    return na - nb;
  }
  const sa = String(a).toLowerCase();
  const sb = String(b).toLowerCase();
  if (sa < sb) return -1;
  if (sa > sb) return 1;
  return 0;
}

function flattenNumbers(args: EvalArg[]): number[] {
  const out: number[] = [];
  for (const arg of args) {
    if (arg.kind === "scalar") {
      if (isFormulaError(arg.value)) throw new FormulaError(String(arg.value));
      if (arg.value !== "") {
        out.push(asNumber(arg.value));
      }
    } else {
      for (const item of arg.values) {
        if (isFormulaError(item)) throw new FormulaError(String(item));
        if (typeof item === "number") {
          out.push(item);
        } else if (typeof item === "string" && item.trim() !== "") {
          const parsed = coerceNumeric(item);
          if (parsed !== null) out.push(parsed);
        }
      }
    }
  }
  return out;
}

function matchesCriteria(cellVal: CellScalar, criteriaRaw: CellScalar): boolean {
  const crit = String(criteriaRaw ?? "").trim();
  const opMatch = crit.match(/^(<>|<=|>=|<|>|=)(.*)$/);
  if (opMatch) {
    const op = opMatch[1];
    const rhsRaw = opMatch[2].trim();
    const rhsNum = coerceNumeric(rhsRaw);
    const rhs: CellScalar = rhsNum !== null ? rhsNum : rhsRaw;
    const cmp = compareScalars(cellVal, rhs);
    if (op === "=") return cmp === 0;
    if (op === "<>") return cmp !== 0;
    if (op === "<") return cmp < 0;
    if (op === "<=") return cmp <= 0;
    if (op === ">") return cmp > 0;
    if (op === ">=") return cmp >= 0;
  }
  const critNum = coerceNumeric(crit);
  if (critNum !== null && cellVal !== "") {
    return compareScalars(cellVal, critNum) === 0;
  }
  return String(cellVal).toLowerCase() === crit.toLowerCase();
}

function callBuiltin(name: string, args: EvalArg[]): CellScalar {
  const fn = name.toUpperCase();

  if (fn === "SUM") {
    return flattenNumbers(args).reduce((acc, n) => acc + n, 0);
  }
  if (fn === "AVERAGE" || fn === "AVG") {
    const nums = flattenNumbers(args);
    if (nums.length === 0) throw new FormulaError("#DIV/0!");
    return nums.reduce((acc, n) => acc + n, 0) / nums.length;
  }
  if (fn === "COUNT") {
    return flattenNumbers(args).length;
  }
  if (fn === "COUNTA") {
    let count = 0;
    for (const arg of args) {
      if (arg.kind === "scalar") {
        if (arg.value !== "") count += 1;
      } else {
        for (const v of arg.values) {
          if (v !== "") count += 1;
        }
      }
    }
    return count;
  }
  if (fn === "MIN") {
    const nums = flattenNumbers(args);
    return nums.length ? Math.min(...nums) : 0;
  }
  if (fn === "MAX") {
    const nums = flattenNumbers(args);
    return nums.length ? Math.max(...nums) : 0;
  }
  if (fn === "IF") {
    if (args.length < 2) throw new FormulaError("#VALUE!");
    const cond = asBool(asScalar(args[0]));
    if (cond) return asScalar(args[1]);
    return args[2] ? asScalar(args[2]) : false;
  }
  if (fn === "AND") {
    for (const arg of args) {
      const vals = arg.kind === "scalar" ? [arg.value] : arg.values;
      for (const v of vals) {
        if (v !== "" && !asBool(v)) return false;
      }
    }
    return true;
  }
  if (fn === "OR") {
    for (const arg of args) {
      const vals = arg.kind === "scalar" ? [arg.value] : arg.values;
      for (const v of vals) {
        if (v !== "" && asBool(v)) return true;
      }
    }
    return false;
  }
  if (fn === "NOT") {
    if (args.length !== 1) throw new FormulaError("#VALUE!");
    return !asBool(asScalar(args[0]));
  }
  if (fn === "ROUND") {
    if (args.length < 1) throw new FormulaError("#VALUE!");
    const val = asNumber(asScalar(args[0]));
    const digits = args[1] ? Math.trunc(asNumber(asScalar(args[1]))) : 0;
    const factor = 10 ** digits;
    return Math.round((val + Number.EPSILON) * factor) / factor;
  }
  if (fn === "ABS") {
    if (args.length !== 1) throw new FormulaError("#VALUE!");
    return Math.abs(asNumber(asScalar(args[0])));
  }
  if (fn === "INT") {
    if (args.length !== 1) throw new FormulaError("#VALUE!");
    return Math.floor(asNumber(asScalar(args[0])));
  }
  if (fn === "MOD") {
    if (args.length !== 2) throw new FormulaError("#VALUE!");
    const divisor = asNumber(asScalar(args[1]));
    if (divisor === 0) throw new FormulaError("#DIV/0!");
    return asNumber(asScalar(args[0])) % divisor;
  }
  if (fn === "SQRT") {
    if (args.length !== 1) throw new FormulaError("#VALUE!");
    const num = asNumber(asScalar(args[0]));
    if (num < 0) throw new FormulaError("#VALUE!");
    return Math.sqrt(num);
  }
  if (fn === "POWER") {
    if (args.length !== 2) throw new FormulaError("#VALUE!");
    return asNumber(asScalar(args[0])) ** asNumber(asScalar(args[1]));
  }
  if (fn === "CONCAT" || fn === "CONCATENATE") {
    return args
      .map((a) => (a.kind === "scalar" ? String(a.value) : a.values.map(String).join("")))
      .join("");
  }
  if (fn === "LEN") {
    if (args.length !== 1) throw new FormulaError("#VALUE!");
    return String(asScalar(args[0])).length;
  }
  if (fn === "UPPER") {
    if (args.length !== 1) throw new FormulaError("#VALUE!");
    return String(asScalar(args[0])).toUpperCase();
  }
  if (fn === "LOWER") {
    if (args.length !== 1) throw new FormulaError("#VALUE!");
    return String(asScalar(args[0])).toLowerCase();
  }
  if (fn === "TRIM") {
    if (args.length !== 1) throw new FormulaError("#VALUE!");
    return String(asScalar(args[0])).trim().replace(/\s+/g, " ");
  }
  if (fn === "LEFT") {
    if (args.length < 1) throw new FormulaError("#VALUE!");
    const str = String(asScalar(args[0]));
    const count = args[1] ? Math.max(0, Math.trunc(asNumber(asScalar(args[1])))) : 1;
    return str.slice(0, count);
  }
  if (fn === "RIGHT") {
    if (args.length < 1) throw new FormulaError("#VALUE!");
    const str = String(asScalar(args[0]));
    const count = args[1] ? Math.max(0, Math.trunc(asNumber(asScalar(args[1])))) : 1;
    return count === 0 ? "" : str.slice(-count);
  }
  if (fn === "TODAY") {
    return new Date().toISOString().slice(0, 10);
  }
  if (fn === "NOW") {
    return new Date().toISOString().slice(0, 16).replace("T", " ");
  }
  if (fn === "COUNTIF") {
    if (args.length !== 2 || args[0].kind !== "range") throw new FormulaError("#VALUE!");
    const crit = asScalar(args[1]);
    return args[0].values.filter((v) => matchesCriteria(v, crit)).length;
  }
  if (fn === "SUMIF") {
    if (args.length < 2 || args[0].kind !== "range") throw new FormulaError("#VALUE!");
    const rangeVals = args[0].values;
    const crit = asScalar(args[1]);
    const sumVals = args[2] && args[2].kind === "range" ? args[2].values : rangeVals;
    let total = 0;
    for (let i = 0; i < rangeVals.length; i += 1) {
      if (matchesCriteria(rangeVals[i], crit)) {
        const n = coerceNumeric(sumVals[i] ?? "");
        if (n !== null) total += n;
      }
    }
    return total;
  }
  if (fn === "VLOOKUP") {
    if (args.length < 3 || args[1].kind !== "range") throw new FormulaError("#VALUE!");
    const needle = asScalar(args[0]);
    const table = args[1].grid;
    const colIdx = Math.trunc(asNumber(asScalar(args[2]))) - 1;
    const exactMatch = args[3] ? !asBool(asScalar(args[3])) : true;
    if (colIdx < 0 || colIdx >= args[1].cols) throw new FormulaError("#REF!");
    if (exactMatch) {
      for (const row of table) {
        if (compareScalars(row[0] ?? "", needle) === 0) {
          return row[colIdx] ?? "";
        }
      }
      throw new FormulaError("#N/A");
    }
    let bestRow: CellScalar[] | null = null;
    for (const row of table) {
      if (compareScalars(row[0] ?? "", needle) <= 0) {
        bestRow = row;
      }
    }
    if (!bestRow) throw new FormulaError("#N/A");
    return bestRow[colIdx] ?? "";
  }

  throw new FormulaError("#NAME?");
}

function coerceInitialLiteral(raw: string): CellScalar {
  const trimmed = raw.trim();
  if (trimmed === "") return "";
  const upper = trimmed.toUpperCase();
  if (upper === "TRUE") return true;
  if (upper === "FALSE") return false;
  if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }
  return raw;
}

export function recalculateWorkbook(workbook: WorkbookData): WorkbookData {
  const sheetIndexByName = new Map<string, number>();
  workbook.sheets.forEach((s, idx) => {
    sheetIndexByName.set(s.name.trim().toLowerCase(), idx);
  });

  const computed = new Map<string, CellScalar>();
  const visiting = new Set<string>();

  function evalCell(sheetIdx: number, row: number, col: number): CellScalar {
    const sheet: SheetData | undefined = workbook.sheets[sheetIdx];
    if (!sheet) return "#REF!";
    const fullKey = `${sheetIdx}:${row},${col}`;
    if (computed.has(fullKey)) {
      return computed.get(fullKey)!;
    }
    if (visiting.has(fullKey)) {
      return "#CIRC!";
    }

    const cell = sheet.cells[cellKey(row, col)];
    if (!cell) {
      return "";
    }
    const raw = cell.raw ?? "";
    if (cell.style?.numberFormat === "text" || !raw.startsWith("=")) {
      const scalar = cell.style?.numberFormat === "text" ? raw : coerceInitialLiteral(raw);
      computed.set(fullKey, scalar);
      return scalar;
    }

    visiting.add(fullKey);
    let result: CellScalar;
    try {
      result = evalExpression(sheetIdx, raw.slice(1));
    } catch (err) {
      result = err instanceof FormulaError ? err.code : "#ERROR!";
    } finally {
      visiting.delete(fullKey);
    }
    computed.set(fullKey, result);
    return result;
  }

  function resolveSheetIndex(rawName: string): number {
    const unquoted =
      rawName.startsWith("'") && rawName.endsWith("'")
        ? rawName.slice(1, -1).replace(/''/g, "'")
        : rawName;
    const idx = sheetIndexByName.get(unquoted.trim().toLowerCase());
    if (idx === undefined) throw new FormulaError("#REF!");
    return idx;
  }

  function readRange(
    sheetIdx: number,
    startRef: { row: number; col: number },
    endRef: { row: number; col: number },
  ): EvalArg {
    const minR = Math.min(startRef.row, endRef.row);
    const maxR = Math.max(startRef.row, endRef.row);
    const minC = Math.min(startRef.col, endRef.col);
    const maxC = Math.max(startRef.col, endRef.col);
    const values: CellScalar[] = [];
    const grid: CellScalar[][] = [];
    for (let r = minR; r <= maxR; r += 1) {
      const rowArr: CellScalar[] = [];
      for (let c = minC; c <= maxC; c += 1) {
        const val = evalCell(sheetIdx, r, c);
        values.push(val);
        rowArr.push(val);
      }
      grid.push(rowArr);
    }
    return { kind: "range", values, rows: maxR - minR + 1, cols: maxC - minC + 1, grid };
  }

  function evalExpression(defaultSheetIdx: number, expr: string): CellScalar {
    const tokens = tokenize(expr);
    let pos = 0;

    function peek(offset = 0): Token {
      return tokens[Math.min(tokens.length - 1, pos + offset)];
    }

    function next(): Token {
      const tok = tokens[pos];
      pos += 1;
      return tok;
    }

    function parseArgList(): EvalArg[] {
      const args: EvalArg[] = [];
      if (peek().type === "rparen") {
        next();
        return args;
      }
      while (true) {
        args.push(parseAnyArg());
        if (peek().type === "comma") {
          next();
          continue;
        }
        if (peek().type === "rparen") {
          next();
          break;
        }
        throw new FormulaError("#ERROR!");
      }
      return args;
    }

    function parseComparison(): CellScalar {
      let left = parseConcat();
      while (
        peek().type === "op" &&
        ["=", "<>", "<", "<=", ">", ">="].includes((peek() as { type: "op"; value: string }).value)
      ) {
        const op = (next() as { type: "op"; value: string }).value;
        const right = parseConcat();
        const cmp = compareScalars(left, right);
        if (op === "=") left = cmp === 0;
        else if (op === "<>") left = cmp !== 0;
        else if (op === "<") left = cmp < 0;
        else if (op === "<=") left = cmp <= 0;
        else if (op === ">") left = cmp > 0;
        else if (op === ">=") left = cmp >= 0;
      }
      return left;
    }

    function parseConcat(): CellScalar {
      let left = parseAddSub();
      while (peek().type === "op" && (peek() as { type: "op"; value: string }).value === "&") {
        next();
        const right = parseAddSub();
        if (isFormulaError(left)) throw new FormulaError(String(left));
        if (isFormulaError(right)) throw new FormulaError(String(right));
        left = `${left}${right}`;
      }
      return left;
    }

    function parseAddSub(): CellScalar {
      let left = parseMulDiv();
      while (
        peek().type === "op" &&
        ["+", "-"].includes((peek() as { type: "op"; value: string }).value)
      ) {
        const op = (next() as { type: "op"; value: string }).value;
        const right = parseMulDiv();
        const a = asNumber(left);
        const b = asNumber(right);
        left = op === "+" ? a + b : a - b;
      }
      return left;
    }

    function parseMulDiv(): CellScalar {
      let left = parsePower();
      while (
        peek().type === "op" &&
        ["*", "/"].includes((peek() as { type: "op"; value: string }).value)
      ) {
        const op = (next() as { type: "op"; value: string }).value;
        const right = parsePower();
        const a = asNumber(left);
        const b = asNumber(right);
        if (op === "/") {
          if (b === 0) throw new FormulaError("#DIV/0!");
          left = a / b;
        } else {
          left = a * b;
        }
      }
      return left;
    }

    function parsePower(): CellScalar {
      const left = parseUnary();
      if (peek().type === "op" && (peek() as { type: "op"; value: string }).value === "^") {
        next();
        const right = parsePower();
        return asNumber(left) ** asNumber(right);
      }
      return left;
    }

    function parseUnary(): CellScalar {
      if (peek().type === "op" && ["+", "-"].includes((peek() as { type: "op"; value: string }).value)) {
        const op = (next() as { type: "op"; value: string }).value;
        const val = parseUnary();
        return op === "-" ? -asNumber(val) : asNumber(val);
      }
      const primary = parsePrimaryArg();
      return asScalar(primary);
    }

    function parseAnyArg(): EvalArg {
      // Check if expression starts with a direct range (e.g. A1:B5 or Sheet2!A1:B5)
      const savePos = pos;
      try {
        if (peek().type === "ident") {
          let targetSheet = defaultSheetIdx;
          const first = next() as { type: "ident"; value: string };
          let refToken = first.value;
          if (peek().type === "bang") {
            next();
            targetSheet = resolveSheetIndex(first.value);
            if (peek().type !== "ident") throw new FormulaError("#REF!");
            refToken = (next() as { type: "ident"; value: string }).value;
          }
          const startRef = parseCellRef(refToken);
          if (startRef && peek().type === "colon") {
            next();
            if (peek().type !== "ident") throw new FormulaError("#REF!");
            const endToken = (next() as { type: "ident"; value: string }).value;
            const endRef = parseCellRef(endToken);
            if (!endRef) throw new FormulaError("#REF!");
            if (peek().type === "comma" || peek().type === "rparen") {
              return readRange(targetSheet, startRef, endRef);
            }
          }
        }
      } catch (err) {
        if (err instanceof FormulaError) throw err;
      }
      pos = savePos;
      return { kind: "scalar", value: parseComparison() };
    }

    function parsePrimaryArg(): EvalArg {
      const tok = peek();
      if (tok.type === "number" || tok.type === "string" || tok.type === "bool") {
        next();
        return { kind: "scalar", value: tok.value };
      }
      if (tok.type === "lparen") {
        next();
        const val = parseComparison();
        if (peek().type !== "rparen") throw new FormulaError("#ERROR!");
        next();
        return { kind: "scalar", value: val };
      }
      if (tok.type === "ident") {
        next();
        // Function call
        if (peek().type === "lparen") {
          next();
          if (tok.value.toUpperCase() === "IFERROR") {
            let firstVal: CellScalar;
            try {
              firstVal = asScalar(parseAnyArg());
              if (isFormulaError(firstVal)) throw new FormulaError(String(firstVal));
              if (peek().type === "comma") {
                next();
                parseAnyArg(); // consume fallback AST cleanly
              }
              if (peek().type !== "rparen") throw new FormulaError("#ERROR!");
              next();
              return { kind: "scalar", value: firstVal };
            } catch {
              let depth = 0;
              while (peek().type !== "eof") {
                const t = peek();
                if (t.type === "lparen") depth += 1;
                else if (t.type === "rparen") {
                  if (depth === 0) break;
                  depth -= 1;
                } else if (t.type === "comma" && depth === 0) {
                  break;
                }
                next();
              }
              if (peek().type === "comma") {
                next();
                const fallback = parseComparison();
                if (peek().type === "rparen") next();
                return { kind: "scalar", value: fallback };
              }
              if (peek().type === "rparen") next();
              return { kind: "scalar", value: "" };
            }
          }
          const args = parseArgList();
          return { kind: "scalar", value: callBuiltin(tok.value, args) };
        }

        // Cross-sheet ref Sheet2!A1
        let targetSheet = defaultSheetIdx;
        let refName = tok.value;
        if (peek().type === "bang") {
          next();
          targetSheet = resolveSheetIndex(tok.value);
          if (peek().type !== "ident") throw new FormulaError("#REF!");
          refName = (next() as { type: "ident"; value: string }).value;
        }

        const parsedRef = parseCellRef(refName);
        if (parsedRef) {
          return { kind: "scalar", value: evalCell(targetSheet, parsedRef.row, parsedRef.col) };
        }
        throw new FormulaError("#NAME?");
      }

      throw new FormulaError("#ERROR!");
    }

    const result = parseComparison();
    if (peek().type !== "eof") {
      throw new FormulaError("#ERROR!");
    }
    return result;
  }

  const nextSheets: SheetData[] = workbook.sheets.map((sheet, sIdx) => {
    const nextCells: typeof sheet.cells = {};
    for (const [k, cell] of Object.entries(sheet.cells)) {
      const coords = k.split(",");
      const row = Number.parseInt(coords[0], 10);
      const col = Number.parseInt(coords[1], 10);
      const nextVal = evalCell(sIdx, row, col);
      nextCells[k] = {
        ...cell,
        value: nextVal,
      };
    }
    return {
      ...sheet,
      cells: nextCells,
    };
  });

  return {
    ...workbook,
    sheets: nextSheets,
  };
}
