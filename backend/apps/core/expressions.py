"""
Safe AST-based Formula & Conditional Logic Evaluator for ANVAYA.

Strictly avoids Python eval()/exec(). Only permits whitelisted arithmetic,
boolean, comparison, and helper operations on supplied field values.
"""
import ast
import operator
from datetime import date, datetime
from typing import Any

_BIN_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: lambda a, b: a / b if b != 0 else 0,
    ast.FloorDiv: lambda a, b: a // b if b != 0 else 0,
    ast.Mod: lambda a, b: a % b if b != 0 else 0,
    ast.Pow: lambda a, b: a ** min(b, 10),
}

_UNARY_OPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
    ast.Not: operator.not_,
}

_CMP_OPS = {
    ast.Eq: operator.eq,
    ast.NotEq: operator.ne,
    ast.Lt: operator.lt,
    ast.LtE: operator.le,
    ast.Gt: operator.gt,
    ast.GtE: operator.ge,
    ast.In: lambda a, b: a in b if isinstance(b, (list, tuple, str, dict)) else False,
    ast.NotIn: lambda a, b: a not in b if isinstance(b, (list, tuple, str, dict)) else True,
}


def _to_number(val: Any) -> float:
    if isinstance(val, bool):
        return 1.0 if val else 0.0
    if isinstance(val, (int, float)):
        return float(val)
    try:
        return float(str(val).strip())
    except (ValueError, TypeError):
        return 0.0


def _days_between(d1: Any, d2: Any) -> int:
    try:
        dt1 = datetime.fromisoformat(str(d1)[:10]).date()
        dt2 = datetime.fromisoformat(str(d2)[:10]).date()
        return (dt2 - dt1).days
    except Exception:
        return 0


_SAFE_FUNCS = {
    "abs": abs,
    "round": round,
    "min": lambda *args: min(_to_number(x) for x in args) if args else 0,
    "max": lambda *args: max(_to_number(x) for x in args) if args else 0,
    "sum": lambda *args: sum(_to_number(x) for x in args),
    "len": lambda x: len(x) if hasattr(x, "__len__") else 0,
    "num": _to_number,
    "str": str,
    "lower": lambda x: str(x).lower(),
    "upper": lambda x: str(x).upper(),
    "if_else": lambda cond, a, b: a if cond else b,
    "coalesce": lambda *args: next((x for x in args if x not in (None, "")), ""),
    "days_between": _days_between,
    "today": lambda: date.today().isoformat(),
}


def safe_eval_formula(expression: str, context: dict[str, Any]) -> Any:
    """Safely evaluate a formula expression against a field-value dictionary."""
    if not expression or not isinstance(expression, str):
        return None
    if len(expression) > 500:
        raise ValueError("Formula exceeds maximum length of 500 characters.")

    tree = ast.parse(expression.strip(), mode="eval")

    def _eval(node: ast.AST, depth: int = 0) -> Any:
        if depth > 25:
            raise ValueError("Expression nesting depth exceeded.")
        if isinstance(node, ast.Expression):
            return _eval(node.body, depth + 1)
        if isinstance(node, ast.Constant):
            if isinstance(node.value, (int, float, str, bool, type(None))):
                return node.value
            raise ValueError("Unsupported constant type.")
        if isinstance(node, ast.Name):
            val = context.get(node.id, 0)
            if isinstance(val, str):
                try:
                    return float(val) if "." in val else int(val)
                except ValueError:
                    return val
            return val
        if isinstance(node, ast.BinOp):
            op = _BIN_OPS.get(type(node.op))
            if not op:
                raise ValueError(f"Unsupported operator: {type(node.op).__name__}")
            left = _eval(node.left, depth + 1)
            right = _eval(node.right, depth + 1)
            if type(node.op) is ast.Add and (isinstance(left, str) or isinstance(right, str)):
                return f"{left}{right}"
            return op(_to_number(left), _to_number(right))
        if isinstance(node, ast.UnaryOp):
            op = _UNARY_OPS.get(type(node.op))
            if not op:
                raise ValueError("Unsupported unary operator.")
            val = _eval(node.operand, depth + 1)
            return op(val if type(node.op) is ast.Not else _to_number(val))
        if isinstance(node, ast.BoolOp):
            if isinstance(node.op, ast.And):
                return all(_eval(v, depth + 1) for v in node.values)
            if isinstance(node.op, ast.Or):
                return any(_eval(v, depth + 1) for v in node.values)
        if isinstance(node, ast.Compare):
            left = _eval(node.left, depth + 1)
            for op_node, comp_node in zip(node.ops, node.comparators):
                op = _CMP_OPS.get(type(op_node))
                if not op:
                    raise ValueError("Unsupported comparison operator.")
                right = _eval(comp_node, depth + 1)
                if not op(left, right):
                    return False
                left = right
            return True
        if isinstance(node, ast.IfExp):
            return _eval(node.body, depth + 1) if _eval(node.test, depth + 1) else _eval(node.orelse, depth + 1)
        if isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id not in _SAFE_FUNCS:
                raise ValueError("Function call is not permitted.")
            args = [_eval(a, depth + 1) for a in node.args]
            return _SAFE_FUNCS[node.func.id](*args)
        if isinstance(node, (ast.List, ast.Tuple)):
            return [_eval(elt, depth + 1) for elt in node.elts]
        raise ValueError(f"Unsupported syntax node: {type(node).__name__}")

    return _eval(tree)


def evaluate_condition_group(group: dict[str, Any], answers: dict[str, Any]) -> bool:
    """
    Evaluate a structured visual rule group:
    {
      "operator": "AND" | "OR" | "NOT",
      "conditions": [
        {"field": "business_type", "op": "eq", "value": "registered"},
        {"operator": "OR", "conditions": [...]}
      ]
    }
    """
    if not group:
        return True
    op = str(group.get("operator", "AND")).upper()
    items = group.get("conditions", [])
    if not items:
        return True

    results = []
    for item in items:
        if "conditions" in item:
            results.append(evaluate_condition_group(item, answers))
        else:
            results.append(_eval_single_condition(item, answers))

    if op == "OR":
        return any(results)
    if op == "NOT":
        return not all(results)
    return all(results)


def _eval_single_condition(cond: dict[str, Any], answers: dict[str, Any]) -> bool:
    field_key = cond.get("field", "")
    op = cond.get("op", "eq")
    expected = cond.get("value")
    actual = answers.get(field_key)

    if op == "is_empty":
        return actual in (None, "", [], {})
    if op == "is_not_empty":
        return actual not in (None, "", [], {})
    if op == "eq":
        return str(actual).strip().lower() == str(expected).strip().lower() if actual is not None else False
    if op == "neq":
        return str(actual).strip().lower() != str(expected).strip().lower()
    if op == "contains":
        if isinstance(actual, list):
            return expected in actual
        return str(expected).lower() in str(actual or "").lower()
    if op == "not_contains":
        if isinstance(actual, list):
            return expected not in actual
        return str(expected).lower() not in str(actual or "").lower()
    if op == "gt":
        return _to_number(actual) > _to_number(expected)
    if op == "gte":
        return _to_number(actual) >= _to_number(expected)
    if op == "lt":
        return _to_number(actual) < _to_number(expected)
    if op == "lte":
        return _to_number(actual) <= _to_number(expected)
    if op == "in":
        if isinstance(expected, list):
            return actual in expected
        return str(actual) in [x.strip() for x in str(expected).split(",")]
    return False
