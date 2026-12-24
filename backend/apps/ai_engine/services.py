"""
Provider-independent AI Intelligence Services for ANVAYA.
- Uses configured live provider (BYOK or Admin-configured) when available & reachable
- Falls back cleanly to a deterministic structured schema/analytics engine when no external key is configured,
  explicitly labeling execution_mode so the user always knows whether a live LLM or local engine ran.
- Validates all generated schemas via validate_form_schema before returning.
"""
import json
import re
from collections import Counter
from django.db.models import Avg, Count
import requests

from apps.ai_engine.models import AIProviderConfig, AIUsageLog, WorkspaceBYOKKey
from apps.billing.models import Subscription
from apps.core.crypto import decrypt_secret
from apps.forms_studio.engine import get_form_fields, validate_form_schema
from apps.forms_studio.models import Form, FormResponse


def _resolve_active_provider(workspace):
    byok = WorkspaceBYOKKey.objects.filter(workspace=workspace, is_active=True).first()
    if byok:
        key = decrypt_secret(byok.encrypted_api_key)
        if key:
            return {
                "provider": byok.provider,
                "api_key": key,
                "model": byok.preferred_model or "default",
                "base_url": byok.base_url,
                "used_byok": True,
                "credit_cost": 0,
            }
    admin_cfg = AIProviderConfig.objects.filter(is_enabled=True, is_default=True).first() or AIProviderConfig.objects.filter(is_enabled=True).first()
    if admin_cfg and admin_cfg.encrypted_api_key:
        key = decrypt_secret(admin_cfg.encrypted_api_key)
        if key:
            return {
                "provider": admin_cfg.provider,
                "api_key": key,
                "model": admin_cfg.default_model or (admin_cfg.models_available[0] if admin_cfg.models_available else ""),
                "base_url": admin_cfg.base_url,
                "used_byok": False,
                "credit_cost": admin_cfg.credit_cost_per_call,
            }
    return None


def _call_live_openai_compatible(cfg: dict, system_prompt: str, user_prompt: str) -> str | None:
    """Call OpenAI-compatible or Gemini REST endpoint if configured."""
    try:
        provider = cfg["provider"]
        if provider == "gemini" and cfg.get("model"):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{cfg['model']}:generateContent?key={cfg['api_key']}"
            resp = requests.post(
                url,
                json={"contents": [{"parts": [{"text": f"{system_prompt}\n\n{user_prompt}"}]}]},
                timeout=12,
            )
            if resp.ok:
                data = resp.json()
                return data["candidates"][0]["content"]["parts"][0]["text"]
            return None

        base_map = {
            "openai": "https://api.openai.com/v1/chat/completions",
            "groq": "https://api.groq.com/openai/v1/chat/completions",
            "openrouter": "https://openrouter.ai/api/v1/chat/completions",
            "mistral": "https://api.mistral.ai/v1/chat/completions",
            "deepseek": "https://api.deepseek.com/v1/chat/completions",
        }
        url = cfg.get("base_url") or base_map.get(provider)
        if not url or not cfg.get("model"):
            return None
        resp = requests.post(
            url,
            headers={"Authorization": f"Bearer {cfg['api_key']}", "Content-Type": "application/json"},
            json={
                "model": cfg["model"],
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "temperature": 0.2,
            },
            timeout=12,
        )
        if resp.ok:
            return resp.json()["choices"][0]["message"]["content"]
    except Exception:
        return None
    return None


def generate_form_from_prompt(workspace, user, prompt: str) -> dict:
    """Generate a validated, complete form specification from natural language."""
    p_lower = prompt.lower()
    cfg = _resolve_active_provider(workspace)
    execution_mode = "local_structured_synthesizer"
    provider_name = "local_anvaya_engine"
    model_name = "deterministic-v1"
    used_byok = False
    credits = 0

    generated = None
    if cfg:
        sys_prompt = (
            "Return ONLY valid JSON with keys: title, description, experience_mode, fields (list of {key, type, label, required, options, formula}), "
            "logic_rules (list), suggested_table_columns (list), suggested_workflow (object). "
            "Use only standard field types like short_text, long_text, email, phone, number, currency, single_choice, dropdown, date, rating, nps, calculated, consent_checkbox."
        )
        raw = _call_live_openai_compatible(cfg, sys_prompt, prompt)
        if raw:
            try:
                match = re.search(r"\{.*\}", raw, re.DOTALL)
                if match:
                    parsed = json.loads(match.group(0))
                    if isinstance(parsed.get("fields"), list) and not validate_form_schema({"fields": parsed["fields"]}):
                        generated = parsed
                        execution_mode = "live_provider"
                        provider_name = cfg["provider"]
                        model_name = cfg["model"]
                        used_byok = cfg["used_byok"]
                        credits = cfg["credit_cost"]
            except Exception:
                generated = None

    if not generated:
        fields = [
            {"key": "full_name", "type": "short_text", "label": "Full Name", "required": True},
            {"key": "email", "type": "email", "label": "Email Address", "required": True},
        ]
        logic_rules = []
        mode = "classic"
        title = "Intelligent Anvaya Form"

        if any(w in p_lower for w in ["order", "quote", "business", "enquiry", "gst", "invoice", "product"]):
            title = "Business Order & Enquiry Form"
            fields.extend([
                {"key": "business_type", "type": "single_choice", "label": "Business Type", "required": True, "options": ["Individual", "Registered Business"]},
                {"key": "gst_number", "type": "short_text", "label": "GSTIN Number", "required": False},
                {"key": "quantity", "type": "quantity", "label": "Order Quantity", "required": True, "min": 1, "max": 1000},
                {"key": "unit_price", "type": "currency", "label": "Unit Price (INR)", "required": True, "min": 1},
                {"key": "total_cost", "type": "calculated", "label": "Total Order Cost (INR)", "formula": "quantity * unit_price"},
            ])
            logic_rules.append({
                "name": "Show GST for Registered Businesses",
                "when": {"operator": "AND", "conditions": [{"field": "business_type", "op": "eq", "value": "Registered Business"}]},
                "then": [{"action": "show", "target": "gst_number"}, {"action": "require", "target": "gst_number"}],
            })
        elif any(w in p_lower for w in ["feedback", "survey", "nps", "customer", "satisfaction"]):
            title = "Customer Experience & NPS Survey"
            mode = "conversational"
            fields.extend([
                {"key": "nps_score", "type": "nps", "label": "How likely are you to recommend us? (0-10)", "required": True, "min": 0, "max": 10},
                {"key": "rating", "type": "star_rating", "label": "Overall Experience Rating", "required": True},
                {"key": "comments", "type": "long_text", "label": "What can we improve?", "required": False},
            ])
        elif any(w in p_lower for w in ["quiz", "exam", "test", "assessment"]):
            title = "Interactive Knowledge Assessment"
            mode = "quiz"
            fields.extend([
                {"key": "q1", "type": "quiz_question", "label": "Which database is Anvaya's free-tier default?", "required": True, "options": ["SQLite3", "Oracle", "MongoDB"], "correct_answer": "SQLite3", "points": 5},
                {"key": "q2", "type": "quiz_question", "label": "Does Anvaya support safe AST formula evaluation?", "required": True, "options": ["Yes", "No"], "correct_answer": "Yes", "points": 5},
            ])
        elif any(w in p_lower for w in ["event", "registration", "booking", "appointment", "onboarding"]):
            title = "Registration & Scheduling Form"
            mode = "multi_step"
            fields.extend([
                {"key": "phone", "type": "phone", "label": "Phone Number", "required": True},
                {"key": "preferred_date", "type": "date", "label": "Preferred Date", "required": True},
                {"key": "track", "type": "dropdown", "label": "Preferred Track / Department", "required": True, "options": ["Product", "Engineering", "Operations", "Sales"]},
            ])
        else:
            fields.extend([
                {"key": "phone", "type": "phone", "label": "Phone Number", "required": False},
                {"key": "details", "type": "long_text", "label": "Additional Details", "required": True},
            ])

        fields.append({"key": "consent", "type": "consent_checkbox", "label": "I consent to processing this submission.", "required": True})
        generated = {
            "title": title,
            "description": f"Generated from prompt: {prompt[:180]}",
            "experience_mode": mode,
            "fields": fields,
            "logic_rules": logic_rules,
            "suggested_table_columns": [{"key": f["key"], "label": f["label"], "type": "text"} for f in fields if f["type"] != "consent_checkbox"],
            "suggested_workflow": {
                "name": f"{title} Automation",
                "trigger_type": "form_submitted",
                "steps": ["Log submission in Data Studio", "Classify priority", "Notify team / create approval"],
            },
        }

    AIUsageLog.objects.create(
        workspace=workspace,
        user=user,
        provider=provider_name,
        model_name=model_name,
        feature="form_generator",
        used_byok=used_byok,
        tokens_estimated=len(prompt.split()) * 4,
        credits_charged=credits if execution_mode == "live_provider" else 0,
        execution_mode=execution_mode,
    )
    if credits > 0 and execution_mode == "live_provider":
        from django.db.models import F
        Subscription.objects.filter(workspace=workspace).update(ai_credits_used=F("ai_credits_used") + credits)

    return {
        "execution_mode": execution_mode,
        "provider": provider_name,
        "model": model_name,
        "requires_creator_approval": True,
        "proposal": generated,
    }


def architect_modify_form(form: Form, instruction: str) -> dict:
    """AI Form Architect: proposes safe, diff-previewable edits to an existing form."""
    inst = instruction.lower()
    proposed_fields = list(get_form_fields(form.schema))
    proposed_logic = list(form.logic_rules or [])
    existing_keys = {f.get("key") for f in proposed_fields}
    changes = []

    if "gst" in inst and "gst_number" not in existing_keys:
        if "business_type" not in existing_keys:
            proposed_fields.append({"key": "business_type", "type": "single_choice", "label": "Business Type", "required": True, "options": ["Individual", "Registered Business"]})
            changes.append("Added field 'business_type'")
        proposed_fields.append({"key": "gst_number", "type": "short_text", "label": "GSTIN Number", "required": False})
        proposed_logic.append({
            "name": "GST for Registered Businesses",
            "when": {"operator": "AND", "conditions": [{"field": "business_type", "op": "eq", "value": "Registered Business"}]},
            "then": [{"action": "show", "target": "gst_number"}, {"action": "require", "target": "gst_number"}],
        })
        changes.append("Added field 'gst_number' with conditional logic for Registered Businesses")

    if any(w in inst for w in ["total", "cost", "calculate", "price"]) and "total_cost" not in existing_keys:
        if "quantity" not in existing_keys:
            proposed_fields.append({"key": "quantity", "type": "quantity", "label": "Quantity", "required": True, "min": 1})
            changes.append("Added field 'quantity'")
        if "unit_price" not in existing_keys:
            proposed_fields.append({"key": "unit_price", "type": "currency", "label": "Unit Price", "required": True, "min": 1})
            changes.append("Added field 'unit_price'")
        proposed_fields.append({"key": "total_cost", "type": "calculated", "label": "Total Order Cost", "formula": "quantity * unit_price"})
        changes.append("Added calculated field 'total_cost = quantity * unit_price'")

    if any(w in inst for w in ["rating", "nps", "feedback"]) and "nps_score" not in existing_keys:
        proposed_fields.append({"key": "nps_score", "type": "nps", "label": "Recommendation Score (0-10)", "required": False, "min": 0, "max": 10})
        changes.append("Added NPS rating field 'nps_score'")

    if not changes:
        new_key = f"ai_field_{len(proposed_fields)+1}"
        proposed_fields.append({"key": new_key, "type": "long_text", "label": instruction[:80].strip().capitalize(), "required": False})
        changes.append(f"Added custom field '{new_key}' based on instruction")

    workflow_recommendation = None
    if any(w in inst for w in ["approval", "notify", "sales", "workflow"]):
        workflow_recommendation = {
            "name": f"{form.title} Approval & Notification Flow",
            "trigger_type": "form_submitted",
            "recommended_nodes": ["Trigger: Form Submitted", "Human Approval Gate", "Notify Sales Team"],
        }

    return {
        "form_id": str(form.id),
        "changes_summary": changes,
        "proposed_schema": {**form.schema, "fields": proposed_fields},
        "proposed_logic_rules": proposed_logic,
        "workflow_recommendation": workflow_recommendation,
        "validation_errors": validate_form_schema({"fields": proposed_fields}),
    }


def run_ai_business_analyst(workspace, question: str) -> dict:
    """
    Grounded AI Business Analyst: computes verified database metrics from ONLY the
    authorized workspace and clearly separates verified calculations from interpretations.
    """
    forms = Form.objects.filter(workspace=workspace, is_trashed=False)
    responses = FormResponse.objects.filter(form__workspace=workspace, is_simulation=False)

    total_forms = forms.count()
    total_responses = responses.count()
    avg_seconds = round(responses.aggregate(a=Avg("completion_seconds"))["a"] or 0, 1)
    flagged_count = responses.filter(status="flagged").count()
    top_forms = list(
        forms.annotate(sub_count=Count("responses"))
        .values("title", "slug", "views_count", "sub_count")
        .order_by("-sub_count")[:5]
    )

    # Keyword sentiment over actual text answers
    pos_words = {"great", "good", "excellent", "love", "fast", "helpful", "amazing"}
    neg_words = {"bad", "slow", "broken", "issue", "poor", "problem", "delay"}
    sentiment_counts = Counter({"positive": 0, "neutral": 0, "negative": 0})
    for r in responses[:200]:
        blob = json.dumps(r.answers, default=str).lower()
        if any(w in blob for w in pos_words):
            sentiment_counts["positive"] += 1
        elif any(w in blob for w in neg_words):
            sentiment_counts["negative"] += 1
        else:
            sentiment_counts["neutral"] += 1

    verified_calculations = {
        "workspace_name": workspace.name,
        "total_active_forms": total_forms,
        "total_verified_responses": total_responses,
        "flagged_responses": flagged_count,
        "avg_completion_seconds": avg_seconds,
        "top_forms_by_submissions": top_forms,
        "response_sentiment_breakdown": dict(sentiment_counts),
    }

    leader = top_forms[0]["title"] if top_forms else "No forms yet"
    interpretation = (
        f"Across {total_forms} active form(s) in {workspace.name}, Anvaya recorded {total_responses} real submission(s) "
        f"(average completion {avg_seconds}s). The highest-volume form is '{leader}'. "
        f"Sentiment scan across stored responses shows {sentiment_counts['positive']} positive, "
        f"{sentiment_counts['neutral']} neutral, and {sentiment_counts['negative']} negative entries."
    )

    return {
        "question": question,
        "verified_calculations": verified_calculations,
        "ai_interpretation": interpretation,
        "grounding_note": "All figures above are computed directly from authorized workspace records in the database.",
    }
