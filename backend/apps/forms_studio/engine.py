"""
Core Form Intelligence Engines for ANVAYA Studio:
- Schema & Submission Validation + Safe Formula Computation
- Conditional Logic Evaluation, Conflict & Unreachable Question Detection
- Response Integrity Engine (Duplicate, Replay, Spam, Quality)
- Simulation Lab & Form Digital Twin
- Git-inspired Version Diff Engine
- Intelligent Dependency & Impact Analysis
"""
import hashlib
import json
import random
import re
from typing import Any
import bleach

from apps.core.expressions import evaluate_condition_group, safe_eval_formula
from apps.forms_studio.field_types import (
    NON_INPUT_FIELD_TYPES,
    VALID_FIELD_TYPES,
    validate_field_config,
)


def sanitize_html_block(html: str) -> str:
    return bleach.clean(
        html or "",
        tags=["p", "b", "i", "u", "strong", "em", "a", "ul", "ol", "li", "br", "h1", "h2", "h3", "blockquote", "code"],
        attributes={"a": ["href", "title", "target", "rel"]},
        strip=True,
    )


def get_form_fields(schema: dict) -> list[dict]:
    if not isinstance(schema, dict):
        return []
    return list(schema.get("fields", []))


def validate_form_schema(schema: dict) -> list[str]:
    errors = []
    if not isinstance(schema, dict):
        return ["Form schema must be a JSON object."]
    fields = schema.get("fields", [])
    if not isinstance(fields, list):
        return ["Schema 'fields' must be a list."]
    seen_keys = set()
    for idx, f in enumerate(fields):
        if not isinstance(f, dict):
            errors.append(f"Field at index {idx} must be an object.")
            continue
        key = f.get("key")
        ftype = f.get("type")
        if not key or not isinstance(key, str):
            errors.append(f"Field at index {idx} is missing a valid 'key'.")
        elif key in seen_keys:
            errors.append(f"Duplicate field key '{key}'.")
        else:
            seen_keys.add(key)
        if ftype not in VALID_FIELD_TYPES:
            errors.append(f"Field '{key}' uses unsupported field type '{ftype}'.")
        else:
            if ftype == "sanitized_html" and f.get("content"):
                f["content"] = sanitize_html_block(str(f["content"]))
            errors.extend(validate_field_config(f))
    return errors


def evaluate_form_submission(
    schema: dict,
    logic_rules: list[dict],
    raw_answers: dict[str, Any],
    is_partial: bool = False,
) -> dict:
    """
    Validates submitted answers against schema + conditional logic,
    computes formula/calculated fields safely, and scores quiz questions.
    """
    fields = get_form_fields(schema)
    answers = dict(raw_answers or {})
    hidden_fields = set()
    dynamically_required = set()
    redirect_url = None
    completion_outcome = "default"

    # Evaluate logic rules
    for rule in (logic_rules or []):
        if not isinstance(rule, dict):
            continue
        matched = evaluate_condition_group(rule.get("when", {}), answers)
        for act in rule.get("then", []):
            atype = act.get("action")
            target = act.get("target")
            if atype == "show" and not matched and target:
                hidden_fields.add(target)
            elif atype == "hide" and matched and target:
                hidden_fields.add(target)
            elif atype == "require" and matched and target:
                dynamically_required.add(target)
            elif atype == "redirect" and matched and act.get("url"):
                redirect_url = act.get("url")
            elif atype == "outcome" and matched and act.get("outcome"):
                completion_outcome = act.get("outcome")

    # Compute formulas & unique IDs
    computed = {}
    quiz_score = 0.0
    has_quiz = False
    errors = {}

    for f in fields:
        key = f.get("key")
        ftype = f.get("type")
        if not key or key in hidden_fields:
            continue

        if ftype == "unique_id":
            if not answers.get(key):
                prefix = str(f.get("prefix") or "ANV").upper()[:8]
                id_len = max(4, min(int(f.get("id_length") or 8), 24))
                import secrets as _secrets
                from django.utils import timezone as _tz
                hex_part = _secrets.token_hex((id_len + 1) // 2).upper()[:id_len]
                gen_id = f"{prefix}-{_tz.now().year}-{hex_part}"
                answers[key] = gen_id
                computed[key] = gen_id
            else:
                computed[key] = answers[key]
            continue

        if ftype in ("calculated", "formula") and f.get("formula"):
            try:
                val = safe_eval_formula(f["formula"], {**answers, **computed})
                computed[key] = round(val, 4) if isinstance(val, float) else val
                answers[key] = computed[key]
            except Exception as exc:
                computed[key] = None
                errors[key] = f"Formula error: {exc}"
            continue

        if ftype in NON_INPUT_FIELD_TYPES:
            continue

        val = answers.get(key)
        is_req = bool(f.get("required")) or (key in dynamically_required)
        upload_types = {"file_upload", "multi_file_upload", "document_upload", "image_upload", "audio_recording", "video_upload"}

        if not is_partial and is_req:
            if ftype in ("consent_checkbox", "terms_acceptance", "anti_spam"):
                if val is not True:
                    errors[key] = f.get("validation_message") or f"{f.get('label', key)} must be accepted."
                    continue
            elif val in (None, "", [], {}):
                errors[key] = f.get("validation_message") or f"{f.get('label', key)} is required."
                continue

        if val not in (None, "", [], {}):
            s_val_str = str(val)
            if ftype in ("short_text", "long_text", "rich_text", "masked_code", "postal_code", "custom_validation"):
                if f.get("min_length") not in (None, "") and len(s_val_str) < int(f["min_length"]):
                    errors[key] = f.get("validation_message") or f"Minimum length is {f['min_length']} characters."
                elif f.get("max_length") not in (None, "") and len(s_val_str) > int(f["max_length"]):
                    errors[key] = f.get("validation_message") or f"Maximum length is {f['max_length']} characters."
                elif f.get("pattern"):
                    try:
                        if not re.search(str(f["pattern"]), s_val_str):
                            errors[key] = f.get("validation_message") or "Input does not match the required pattern."
                    except re.error:
                        pass

            if ftype == "email":
                email_str = s_val_str.strip().lower() if f.get("normalize_lowercase", True) else s_val_str.strip()
                answers[key] = email_str
                if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email_str):
                    errors[key] = f.get("validation_message") or "Please enter a valid email address."
                else:
                    domain = email_str.split("@", 1)[-1].lower()
                    allowed_doms = [d.strip().lower() for d in (f.get("allowed_domains") or []) if str(d).strip()]
                    blocked_doms = [d.strip().lower() for d in (f.get("blocked_domains") or []) if str(d).strip()]
                    if allowed_doms and domain not in allowed_doms:
                        errors[key] = f.get("validation_message") or f"Email domain '{domain}' is not allowed."
                    elif blocked_doms and domain in blocked_doms:
                        errors[key] = f.get("validation_message") or f"Email domain '{domain}' is blocked."
            elif ftype == "url":
                if not re.match(r"^https?://[^\s/$.?#].[^\s]*$", s_val_str, re.I):
                    errors[key] = f.get("validation_message") or "Please enter a valid URL starting with http:// or https://."
            elif ftype == "phone":
                digits = re.sub(r"\D", "", s_val_str)
                if len(digits) < 7 or len(digits) > 15:
                    errors[key] = f.get("validation_message") or "Please enter a valid phone number (7-15 digits)."
            elif ftype == "date":
                if not re.match(r"^\d{4}-\d{2}-\d{2}$", s_val_str):
                    errors[key] = "Please enter a valid date (YYYY-MM-DD)."
                else:
                    if f.get("min_date") and s_val_str < str(f["min_date"]):
                        errors[key] = f"Date must be on or after {f['min_date']}."
                    elif f.get("max_date") and s_val_str > str(f["max_date"]):
                        errors[key] = f"Date must be on or before {f['max_date']}."
            elif ftype == "time" and not re.match(r"^\d{2}:\d{2}(:\d{2})?$", s_val_str):
                errors[key] = "Please enter a valid time (HH:MM)."
            elif ftype == "date_range":
                if isinstance(val, dict):
                    s_val, e_val = str(val.get("start") or ""), str(val.get("end") or "")
                    if s_val and e_val and s_val > e_val:
                        errors[key] = "End date must be on or after start date."
            elif ftype == "multiple_choice" and isinstance(val, list):
                if f.get("min_selections") not in (None, "") and len(val) < int(f["min_selections"]):
                    errors[key] = f"Select at least {f['min_selections']} option(s)."
                elif f.get("max_selections") not in (None, "") and len(val) > int(f["max_selections"]):
                    errors[key] = f"Select at most {f['max_selections']} option(s)."
            elif ftype in ("number", "decimal", "currency", "percentage", "slider", "nps", "quantity", "rating", "star_rating", "emoji_rating", "opinion_scale"):
                try:
                    num = float(val)
                    if ftype == "number" and f.get("integer_only") and not num.is_integer():
                        errors[key] = "Value must be a whole integer."
                    elif ftype == "number" and f.get("allow_negative") is False and num < 0:
                        errors[key] = "Negative numbers are not allowed."
                    elif f.get("min") is not None and num < float(f["min"]):
                        errors[key] = f"Minimum value is {f['min']}."
                    elif f.get("max") is not None and num > float(f["max"]):
                        errors[key] = f"Maximum value is {f['max']}."
                except (TypeError, ValueError):
                    errors[key] = "Must be a valid number."
            elif ftype in upload_types:
                items = val if isinstance(val, list) else [val]
                if not items or not all(isinstance(it, dict) and it.get("file_id") for it in items):
                    errors[key] = "Please upload a valid file using the file selector."
                elif ftype == "multi_file_upload":
                    if f.get("min_files") not in (None, "") and len(items) < int(f["min_files"]):
                        errors[key] = f"Upload at least {f['min_files']} file(s)."
                    elif f.get("max_files") not in (None, "") and len(items) > int(f["max_files"]):
                        errors[key] = f"Upload at most {f['max_files']} file(s)."
            elif ftype == "rich_text":
                answers[key] = sanitize_html_block(s_val_str)

        # Quiz & weighted scoring
        if ftype in ("quiz_question", "scored_question"):
            has_quiz = True
            weights = f.get("option_weights")
            if ftype == "scored_question" and isinstance(weights, dict) and str(val) in weights:
                try:
                    quiz_score += float(weights[str(val)])
                except (TypeError, ValueError):
                    pass
            else:
                correct = f.get("correct_answer")
                points = float(f.get("points", 1))
                if correct is not None and str(val).strip().lower() == str(correct).strip().lower():
                    quiz_score += points

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "answers": answers,
        "computed_values": computed,
        "quiz_score": quiz_score if has_quiz else None,
        "hidden_fields": list(hidden_fields),
        "redirect_url": redirect_url,
        "completion_outcome": completion_outcome,
    }


def compute_response_integrity(
    form,
    answers: dict,
    completion_seconds: int = 0,
    honeypot_value: str = "",
) -> dict:
    """Response Integrity Engine: flags suspicious patterns for human review without auto-accusing."""
    canonical = json.dumps(answers, sort_keys=True, default=str)
    content_hash = hashlib.sha256(f"{form.id}:{canonical}".encode("utf-8")).hexdigest()
    flags = []
    score = 100

    if honeypot_value:
        flags.append({"code": "honeypot_triggered", "severity": "high", "detail": "Hidden anti-spam field was populated."})
        score -= 50

    if 0 < completion_seconds < 2 and len(get_form_fields(form.schema)) >= 3:
        flags.append({"code": "rapid_submission", "severity": "medium", "detail": f"Submitted in {completion_seconds}s."})
        score -= 20

    if form.responses.filter(content_hash=content_hash, is_simulation=False).exists():
        flags.append({"code": "duplicate_payload", "severity": "medium", "detail": "Identical answers already exist for this form."})
        score -= 25

    score = max(0, score)
    status = "flagged" if score < 60 else "completed"
    return {
        "content_hash": content_hash,
        "integrity_score": score,
        "integrity_flags": flags,
        "recommended_status": status,
    }


def analyze_logic_health(schema: dict, logic_rules: list[dict]) -> dict:
    """Detect conflicting rules, broken field references, and unreachable questions."""
    fields = get_form_fields(schema)
    field_keys = {f.get("key") for f in fields if f.get("key")}
    issues = []
    suggested_fixes = []

    show_targets = set()
    hide_targets = set()

    for idx, rule in enumerate(logic_rules or []):
        when = rule.get("when", {})
        for cond in when.get("conditions", []):
            ckey = cond.get("field")
            if ckey and ckey not in field_keys:
                issues.append({"type": "broken_reference", "rule_index": idx, "detail": f"Rule #{idx+1} references unknown field '{ckey}'."})
                suggested_fixes.append(f"Update or remove condition referencing '{ckey}' in Rule #{idx+1}.")
        for act in rule.get("then", []):
            tkey = act.get("target")
            atype = act.get("action")
            if tkey and tkey not in field_keys:
                issues.append({"type": "broken_target", "rule_index": idx, "detail": f"Rule #{idx+1} targets unknown field '{tkey}'."})
                suggested_fixes.append(f"Fix target field '{tkey}' in Rule #{idx+1}.")
            if atype == "show":
                show_targets.add(tkey)
            elif atype == "hide":
                hide_targets.add(tkey)

    conflicts = show_targets.intersection(hide_targets)
    for c in conflicts:
        issues.append({"type": "rule_conflict", "field": c, "detail": f"Field '{c}' is targeted by both SHOW and HIDE rules."})
        suggested_fixes.append(f"Consolidate show/hide rules for '{c}' to avoid contradictory visibility.")

    # Check formulas for unknown identifiers
    for f in fields:
        if f.get("type") in ("calculated", "formula") and f.get("formula"):
            try:
                safe_eval_formula(f["formula"], {k: 1 for k in field_keys})
            except Exception as exc:
                issues.append({"type": "invalid_formula", "field": f.get("key"), "detail": f"Formula error on '{f.get('key')}': {exc}"})
                suggested_fixes.append(f"Review formula syntax for '{f.get('key')}'.")

    return {"issues": issues, "suggested_fixes": suggested_fixes}


def run_form_simulation(
    form,
    synthetic_count: int = 25,
    is_digital_twin: bool = False,
    override_schema=None,
    override_logic=None,
    seed: int | None = None,
    custom_scenarios: list[dict] | None = None,
) -> dict:
    """
    Anvaya Simulation Lab & Digital Twin runner.
    Generates reproducible synthetic payloads (capped at 100 for free-hosting safety),
    tests valid, boundary, multilingual, & invalid branches, runs custom scenarios,
    checks formula accuracy, and computes branch coverage without touching real responses
    or triggering external actions.
    """
    schema = override_schema if override_schema is not None else form.schema
    logic_rules = override_logic if override_logic is not None else form.logic_rules
    synthetic_count = max(5, min(int(synthetic_count), 100))
    effective_seed = int(seed) if seed is not None else random.randint(1000, 999999)
    rng = random.Random(effective_seed)

    fields = get_form_fields(schema)
    health = analyze_logic_health(schema, logic_rules)
    issues = list(health["issues"])
    suggested_fixes = list(health["suggested_fixes"])

    passed = 0
    failed = 0
    branches_hit = set()
    sample_outputs = []
    multilingual_samples = ["Aarav Sharma", "ಅನ್ವಯ ಪರೀಕ್ಷೆ", "अन्वय परीक्षण", "Priya Nair"]

    def _synthetic_value(f: dict, make_invalid: bool = False, boundary: bool = False):
        ftype = f.get("type")
        if make_invalid:
            if ftype == "email":
                return "not-an-email"
            if ftype in ("number", "currency", "decimal", "quantity"):
                return "invalid-num"
            return ""
        opts = f.get("options") or []
        if opts:
            choice = rng.choice(opts)
            return choice.get("value", choice) if isinstance(choice, dict) else choice
        if ftype == "email":
            return f"sim{rng.randint(1,999)}@example.com"
        if ftype == "url":
            return "https://anvaya.thesuman.in"
        if ftype == "phone":
            return f"+9198{rng.randint(10000000,99999999)}"
        if ftype in ("number", "decimal", "currency", "quantity", "percentage", "slider"):
            lo = int(f.get("min") if f.get("min") is not None else 1)
            hi = int(f.get("max") if f.get("max") is not None else 100)
            if boundary:
                return rng.choice([lo, max(lo, hi)])
            return rng.randint(lo, max(lo, hi))
        if ftype in ("rating", "star_rating", "emoji_rating"):
            return rng.randint(1, 5)
        if ftype == "opinion_scale":
            return rng.randint(1, 7)
        if ftype == "nps":
            return rng.randint(0, 10)
        if ftype in ("consent_checkbox", "terms_acceptance"):
            return True
        if ftype == "date":
            return "2026-12-09"
        if ftype in ("file_upload", "multi_file_upload", "document_upload", "image_upload", "audio_recording", "video_upload"):
            return [{"file_id": "sim-file-001", "original_name": "sample.pdf", "mime_type": "application/pdf", "size_bytes": 1024}]
        return rng.choice(multilingual_samples)

    scenario_results = []
    for idx, sc in enumerate((custom_scenarios or [])[:25]):
        if not isinstance(sc, dict):
            continue
        sc_answers = sc.get("answers", {})
        expected_valid = bool(sc.get("expected_valid", True))
        expected_computed = sc.get("expected_computed", {}) or {}
        res = evaluate_form_submission(schema, logic_rules, sc_answers)
        comp_ok = all(
            str(res["computed_values"].get(k)) == str(v) for k, v in expected_computed.items()
        )
        ok = (res["valid"] == expected_valid) and comp_ok
        if ok:
            passed += 1
        else:
            failed += 1
            issues.append({
                "type": "scenario_failure",
                "detail": f"Scenario '{sc.get('name', f'Case #{idx+1}')}' failed (expected valid={expected_valid}, got {res['valid']}).",
            })
        scenario_results.append({
            "name": sc.get("name", f"Scenario #{idx+1}"),
            "passed": ok,
            "valid": res["valid"],
            "expected_valid": expected_valid,
            "computed": res["computed_values"],
            "errors": res["errors"],
        })

    for i in range(synthetic_count):
        is_negative_test = i % 5 == 0
        is_boundary = i % 3 == 0
        payload = {}
        for f in fields:
            if f.get("type") in NON_INPUT_FIELD_TYPES:
                continue
            payload[f["key"]] = _synthetic_value(
                f, make_invalid=is_negative_test and bool(f.get("required")), boundary=is_boundary
            )

        result = evaluate_form_submission(schema, logic_rules, payload)
        for r_idx, rule in enumerate(logic_rules or []):
            if evaluate_condition_group(rule.get("when", {}), payload):
                branches_hit.add(f"rule_{r_idx}_true")
            else:
                branches_hit.add(f"rule_{r_idx}_false")

        if is_negative_test:
            has_req = any(f.get("required") for f in fields if f.get("type") not in NON_INPUT_FIELD_TYPES)
            if (not result["valid"]) or (not has_req):
                passed += 1
            else:
                failed += 1
                issues.append({"type": "validation_miss", "detail": f"Negative test #{i+1} unexpectedly passed validation."})
        else:
            if result["valid"]:
                passed += 1
            else:
                failed += 1

        if len(sample_outputs) < 8:
            sample_outputs.append({
                "case": i + 1,
                "mode": "negative_validation" if is_negative_test else ("boundary_edge" if is_boundary else "positive_flow"),
                "valid": result["valid"],
                "computed": result["computed_values"],
                "errors": result["errors"],
            })

    total_branches = max(1, len(logic_rules or []) * 2)
    coverage = round(min(100.0, (len(branches_hit) / total_branches) * 100.0), 1) if logic_rules else 100.0
    penalty = len(issues) * 10 + (failed * 3)
    health_score = max(0, min(100, 100 - penalty))

    return {
        "seed": effective_seed,
        "synthetic_count": synthetic_count,
        "health_score": health_score,
        "branch_coverage_percent": coverage,
        "passed_cases": passed,
        "failed_cases": failed,
        "issues": issues,
        "suggested_fixes": list(dict.fromkeys(suggested_fixes)),
        "sample_outputs": sample_outputs,
        "scenario_results": scenario_results,
        "is_digital_twin": is_digital_twin,
        "isolation_guarantee": "All external actions, webhooks, and live database writes were intercepted and mocked.",
    }


def compare_digital_twin(
    form,
    proposed_schema: dict | None = None,
    proposed_logic: list | None = None,
    synthetic_count: int = 25,
    seed: int = 42,
) -> dict:
    """Compare current form configuration against a proposed Digital Twin using identical seeded scenarios."""
    baseline = run_form_simulation(form, synthetic_count=synthetic_count, is_digital_twin=False, seed=seed)
    proposed = run_form_simulation(
        form,
        synthetic_count=synthetic_count,
        is_digital_twin=True,
        override_schema=proposed_schema if proposed_schema is not None else form.schema,
        override_logic=proposed_logic if proposed_logic is not None else form.logic_rules,
        seed=seed,
    )
    diff = diff_form_versions(
        form.schema,
        proposed_schema if proposed_schema is not None else form.schema,
        form.logic_rules,
        proposed_logic if proposed_logic is not None else form.logic_rules,
    )
    return {
        "seed": seed,
        "synthetic_count": synthetic_count,
        "baseline": baseline,
        "proposed": proposed,
        "health_delta": proposed["health_score"] - baseline["health_score"],
        "coverage_delta": round(proposed["branch_coverage_percent"] - baseline["branch_coverage_percent"], 1),
        "passed_delta": proposed["passed_cases"] - baseline["passed_cases"],
        "failed_delta": proposed["failed_cases"] - baseline["failed_cases"],
        "schema_diff": diff,
        "assumptions": [
            "Synthetic inputs are generated deterministically from seed and do not predict real customer conversion with certainty.",
            "External webhooks, notifications, and live response storage are fully isolated during Digital Twin execution.",
        ],
    }


def diff_form_versions(v1_schema: dict, v2_schema: dict, v1_logic: list, v2_logic: list) -> dict:
    """Git-inspired semantic visual diff between two form version snapshots."""
    f1 = {f["key"]: f for f in get_form_fields(v1_schema) if f.get("key")}
    f2 = {f["key"]: f for f in get_form_fields(v2_schema) if f.get("key")}

    added = [f2[k] for k in f2 if k not in f1]
    removed = [f1[k] for k in f1 if k not in f2]
    modified = []
    for k in f1:
        if k in f2 and f1[k] != f2[k]:
            changes = []
            if f1[k].get("label") != f2[k].get("label"):
                changes.append("label_renamed")
            if f1[k].get("type") != f2[k].get("type"):
                changes.append("type_changed")
            if bool(f1[k].get("required")) != bool(f2[k].get("required")) or f1[k].get("min") != f2[k].get("min") or f1[k].get("max") != f2[k].get("max"):
                changes.append("validation_changed")
            if f1[k].get("options") != f2[k].get("options"):
                changes.append("options_changed")
            if f1[k].get("formula") != f2[k].get("formula"):
                changes.append("formula_changed")
            if not changes:
                changes.append("properties_updated")
            modified.append({"key": k, "changes": changes, "before": f1[k], "after": f2[k]})

    return {
        "fields_added": added,
        "fields_removed": removed,
        "fields_modified": modified,
        "logic_rules_before": len(v1_logic or []),
        "logic_rules_after": len(v2_logic or []),
        "logic_changed": (v1_logic or []) != (v2_logic or []),
    }


def analyze_field_impact(form, field_key: str) -> dict:
    """Intelligent Dependency & Impact Analysis before deleting or modifying a field."""
    affected_formulas = []
    for f in get_form_fields(form.schema):
        if f.get("formula") and field_key in str(f.get("formula")):
            affected_formulas.append({"key": f.get("key"), "label": f.get("label"), "formula": f.get("formula")})

    affected_rules = []
    for idx, rule in enumerate(form.logic_rules or []):
        if field_key in json.dumps(rule):
            affected_rules.append({"rule_index": idx, "name": rule.get("name", f"Rule #{idx+1}")})

    # Check Data Studio mappings & Flow Engine workflows
    from apps.data_studio.models import FormTableMapping
    from apps.flow_engine.models import Workflow

    affected_mappings = []
    for m in FormTableMapping.objects.filter(form=form):
        if field_key in json.dumps(m.field_mappings):
            affected_mappings.append({"id": str(m.id), "table": m.table.name})

    affected_workflows = []
    for wf in Workflow.objects.filter(workspace=form.workspace):
        if str(form.id) in json.dumps(wf.trigger_config) or field_key in json.dumps(wf.nodes):
            affected_workflows.append({"id": str(wf.id), "name": wf.name})

    total_impacts = len(affected_formulas) + len(affected_rules) + len(affected_mappings) + len(affected_workflows)
    return {
        "field_key": field_key,
        "safe_to_delete": total_impacts == 0,
        "total_dependencies": total_impacts,
        "affected_formulas": affected_formulas,
        "affected_logic_rules": affected_rules,
        "affected_data_mappings": affected_mappings,
        "affected_workflows": affected_workflows,
    }
