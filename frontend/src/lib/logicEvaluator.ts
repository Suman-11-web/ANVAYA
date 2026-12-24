/**
 * Safe client-side conditional logic & arithmetic preview evaluator.
 * Never uses eval() or new Function().
 */
export function evaluateConditionGroup(group: any, answers: Record<string, any>): boolean {
  if (!group || !Array.isArray(group.conditions) || group.conditions.length === 0) return true;
  const op = String(group.operator || "AND").toUpperCase();
  const results = group.conditions.map((c: any) => {
    if (c.conditions) return evaluateConditionGroup(c, answers);
    const actual = answers[c.field];
    const expected = c.value;
    switch (c.op) {
      case "is_empty":
        return actual === undefined || actual === null || actual === "";
      case "is_not_empty":
        return actual !== undefined && actual !== null && actual !== "";
      case "eq":
        return String(actual ?? "").trim().toLowerCase() === String(expected ?? "").trim().toLowerCase();
      case "neq":
        return String(actual ?? "").trim().toLowerCase() !== String(expected ?? "").trim().toLowerCase();
      case "contains":
        return String(actual ?? "").toLowerCase().includes(String(expected ?? "").toLowerCase());
      case "gt":
        return Number(actual || 0) > Number(expected || 0);
      case "gte":
        return Number(actual || 0) >= Number(expected || 0);
      case "lt":
        return Number(actual || 0) < Number(expected || 0);
      case "lte":
        return Number(actual || 0) <= Number(expected || 0);
      default:
        return false;
    }
  });
  if (op === "OR") return results.some(Boolean);
  if (op === "NOT") return !results.every(Boolean);
  return results.every(Boolean);
}

/**
 * Simple safe recursive-descent arithmetic evaluator for live preview of calculated fields.
 */
export function safePreviewFormula(expr: string, answers: Record<string, any>): number | null {
  if (!expr) return null;
  // Substitute identifiers with numeric values
  const substituted = expr.replace(/[a-zA-Z_][a-zA-Z0-9_]*/g, (ident) => {
    const val = Number(answers[ident]);
    return Number.isFinite(val) ? String(val) : "0";
  });
  // Allow only digits, decimal points, whitespace, parentheses, and + - * /
  if (!/^[\d.\s+\-*/()]+$/.test(substituted)) return null;

  const tokens = substituted.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens) return null;
  let pos = 0;

  function parseExpr(): number {
    let val = parseTerm();
    while (tokens![pos] === "+" || tokens![pos] === "-") {
      const op = tokens![pos++];
      const right = parseTerm();
      val = op === "+" ? val + right : val - right;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parseFactor();
    while (tokens![pos] === "*" || tokens![pos] === "/") {
      const op = tokens![pos++];
      const right = parseFactor();
      val = op === "*" ? val * right : right !== 0 ? val / right : 0;
    }
    return val;
  }

  function parseFactor(): number {
    if (tokens![pos] === "(") {
      pos++;
      const val = parseExpr();
      if (tokens![pos] === ")") pos++;
      return val;
    }
    if (tokens![pos] === "-") {
      pos++;
      return -parseFactor();
    }
    const n = Number(tokens![pos++] || 0);
    return Number.isFinite(n) ? n : 0;
  }

  try {
    const out = parseExpr();
    return Number.isFinite(out) ? Math.round(out * 10000) / 10000 : null;
  } catch {
    return null;
  }
}
