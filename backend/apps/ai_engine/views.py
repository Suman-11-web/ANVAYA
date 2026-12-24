"""Views for Anvaya Intelligence: Providers, BYOK, Generator, Architect, Business Analyst, Agents, Voice Extract."""
import csv
import io
import json
import os
import re
from django.db.models import Sum
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action, api_view
from rest_framework.response import Response

from apps.accounts.permissions import get_active_workspace
from apps.ai_engine.models import AIActionProposal, AIAgent, AIProviderConfig, AIUsageLog, WorkspaceBYOKKey
from apps.ai_engine.services import architect_modify_form, generate_form_from_prompt, run_ai_business_analyst
from apps.billing.entitlements import get_workspace_entitlements
from apps.core.crypto import decrypt_secret, encrypt_secret, mask_secret
from apps.forms_studio.engine import analyze_logic_health, get_form_fields
from apps.forms_studio.models import Form


class WorkspaceBYOKSerializer(serializers.ModelSerializer):
    api_key = serializers.CharField(write_only=True, required=True)

    class Meta:
        model = WorkspaceBYOKKey
        fields = [
            "id",
            "provider",
            "base_url",
            "preferred_model",
            "api_key",
            "key_mask",
            "is_active",
            "last_tested_at",
            "last_test_ok",
            "created_at",
        ]
        read_only_fields = ["id", "key_mask", "last_tested_at", "last_test_ok", "created_at"]

    def create(self, validated_data):
        raw_key = validated_data.pop("api_key")
        ws = validated_data["workspace"]
        obj, _ = WorkspaceBYOKKey.objects.update_or_create(
            workspace=ws,
            provider=validated_data["provider"],
            defaults={
                "base_url": validated_data.get("base_url", ""),
                "preferred_model": validated_data.get("preferred_model", ""),
                "encrypted_api_key": encrypt_secret(raw_key),
                "key_mask": mask_secret(raw_key),
                "is_active": True,
                "created_by": validated_data.get("created_by"),
            },
        )
        return obj


class AIAgentSerializer(serializers.ModelSerializer):
    class Meta:
        model = AIAgent
        fields = ["id", "name", "role_description", "instructions", "allowed_scopes", "require_human_approval", "is_active", "created_at"]
        read_only_fields = ["id", "created_at"]


class AIActionProposalSerializer(serializers.ModelSerializer):
    agent_name = serializers.CharField(source="agent.name", read_only=True)

    class Meta:
        model = AIActionProposal
        fields = ["id", "agent", "agent_name", "action_type", "summary", "proposed_payload", "status", "created_at"]
        read_only_fields = ["id", "created_at"]


@api_view(["GET"])
def list_available_providers_view(request):
    providers = list(
        AIProviderConfig.objects.values(
            "id", "provider", "display_name", "models_available", "default_model", "credit_cost_per_call", "is_enabled", "is_default", "allow_byok"
        )
    )
    ws = get_active_workspace(request)
    usage = list(AIUsageLog.objects.filter(workspace=ws).values("id", "provider", "model_name", "feature", "used_byok", "credits_charged", "execution_mode", "created_at")[:30]) if ws else []
    return Response({"providers": providers, "recent_usage": usage})


class WorkspaceBYOKViewSet(viewsets.ModelViewSet):
    serializer_class = WorkspaceBYOKSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return WorkspaceBYOKKey.objects.filter(workspace=ws) if ws else WorkspaceBYOKKey.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        serializer.save(workspace=ws, created_by=self.request.user)

    @action(detail=True, methods=["post"])
    def test_connection(self, request, pk=None):
        byok = self.get_object()
        raw_key = decrypt_secret(byok.encrypted_api_key)
        ok = bool(raw_key and len(raw_key.strip()) >= 8)
        msg = "Key decrypted and format verified." if ok else "Stored key is empty or invalid."
        if ok and request.data.get("live_ping"):
            try:
                import requests as req_lib
                if byok.provider == "gemini":
                    r = req_lib.get(f"https://generativelanguage.googleapis.com/v1beta/models?key={raw_key}", timeout=6)
                    ok = r.ok
                    msg = "Gemini API reachable and key accepted." if ok else f"Gemini API returned HTTP {r.status_code}."
                elif byok.provider in ("openai", "groq", "openrouter", "mistral", "deepseek"):
                    base_models = {
                        "openai": "https://api.openai.com/v1/models",
                        "groq": "https://api.groq.com/openai/v1/models",
                        "openrouter": "https://openrouter.ai/api/v1/models",
                        "mistral": "https://api.mistral.ai/v1/models",
                        "deepseek": "https://api.deepseek.com/v1/models",
                    }
                    r = req_lib.get(base_models[byok.provider], headers={"Authorization": f"Bearer {raw_key}"}, timeout=6)
                    ok = r.ok
                    msg = f"{byok.provider.title()} API connected." if ok else f"{byok.provider.title()} API returned HTTP {r.status_code}."
            except Exception as exc:
                ok = False
                msg = f"Connection check failed: {exc}"
        byok.last_tested_at = timezone.now()
        byok.last_test_ok = ok
        byok.save(update_fields=["last_tested_at", "last_test_ok"])
        return Response({"ok": ok, "provider": byok.provider, "model": byok.preferred_model, "message": msg, "last_tested_at": byok.last_tested_at})


class AIAgentViewSet(viewsets.ModelViewSet):
    serializer_class = AIAgentSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return AIAgent.objects.filter(workspace=ws) if ws else AIAgent.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        serializer.save(workspace=ws, created_by=self.request.user)

    @action(detail=True, methods=["post"])
    def propose_action(self, request, pk=None):
        agent = self.get_object()
        payload = request.data.get("payload", {}) or {}
        import hashlib as _hl
        digest = _hl.sha256(json.dumps(payload, sort_keys=True, default=str).encode("utf-8")).hexdigest()
        proposal = AIActionProposal.objects.create(
            workspace=agent.workspace,
            agent=agent,
            action_type=request.data.get("action_type", "draft_reply"),
            summary=request.data.get("summary", f"Proposed action by {agent.name}"),
            proposed_payload={**payload, "_payload_sha256": digest},
            status="pending",
        )
        return Response(AIActionProposalSerializer(proposal).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def execute(self, request, pk=None):
        """
        Bounded, scope-enforced AI Agent execution & testing sandbox.
        Never executes arbitrary code, shell commands, or out-of-scope database queries.
        """
        import hashlib as _hl
        import time as _time
        from apps.core.models import log_audit
        from apps.data_studio.models import DataTable
        from apps.forms_studio.models import FormResponse

        agent = self.get_object()
        ws = agent.workspace
        sandbox = bool(request.data.get("sandbox", False))
        task = str(request.data.get("task", "summarize")).strip().lower()
        input_text = str(request.data.get("input_text", "")).strip()[:4000]
        form_id = request.data.get("form_id")
        table_id = request.data.get("table_id")
        handoff_agent_id = request.data.get("handoff_agent_id")
        depth = int(request.data.get("_depth", 0))
        if depth >= 3:
            return Response({"detail": "Maximum multi-agent handoff depth (3) reached. Loop prevented."}, status=status.HTTP_400_BAD_REQUEST)

        allowed = set(agent.allowed_scopes or ["read_responses", "summarize", "draft_replies"])
        scope_map = {
            "classify_enquiry": "read_responses",
            "summarize": "summarize",
            "summarize_responses": "read_responses",
            "draft_reply": "draft_replies",
            "prepare_document_draft": "draft_replies",
            "analyze_dataset": "read_tables",
            "bulk_update": "propose_updates",
        }
        required_scope = scope_map.get(task, "summarize")
        if required_scope not in allowed:
            return Response(
                {
                    "detail": f"Permission boundary blocked: agent '{agent.name}' does not have scope '{required_scope}'.",
                    "allowed_scopes": sorted(allowed),
                    "required_scope": required_scope,
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        t0 = _time.monotonic()
        steps = []
        evidence = {}

        if sandbox:
            steps.append({
                "step": 1,
                "tool": "sandbox_mock_context",
                "status": "ok",
                "summary": "Isolated synthetic test context loaded; all external actions and live writes intercepted.",
            })
            evidence["sample_records_analyzed"] = 3
        elif form_id:
            form = Form.objects.filter(id=form_id, workspace=ws).first()
            if not form:
                return Response({"detail": "Form not found in active workspace."}, status=status.HTTP_404_NOT_FOUND)
            cnt = FormResponse.objects.filter(form=form, is_simulation=False).count()
            evidence["form_title"] = form.title
            evidence["response_count"] = cnt
            steps.append({"step": 1, "tool": "read_authorized_form_responses", "status": "ok", "summary": f"Read {cnt} response(s) from '{form.title}'."})
        elif table_id:
            tbl = DataTable.objects.filter(id=table_id, workspace=ws).first()
            if not tbl:
                return Response({"detail": "Data table not found in active workspace."}, status=status.HTTP_404_NOT_FOUND)
            rcnt = tbl.records.filter(is_trashed=False).count()
            evidence["table_name"] = tbl.name
            evidence["record_count"] = rcnt
            steps.append({"step": 1, "tool": "read_authorized_data_table", "status": "ok", "summary": f"Inspected {rcnt} record(s) in '{tbl.name}'."})
        else:
            steps.append({"step": 1, "tool": "workspace_context_check", "status": "ok", "summary": "Scoped to active workspace context only."})

        # Deterministic, grounded structured output (no fabricated external side effects)
        if task == "classify_enquiry":
            lower = input_text.lower()
            category = "enterprise_sales" if any(k in lower for k in ("quote", "bulk", "enterprise", "price", "order")) else ("support" if any(k in lower for k in ("bug", "issue", "help", "error")) else "general_enquiry")
            priority = "high" if any(k in lower for k in ("urgent", "asap", "enterprise", "100")) else "normal"
            output = {"category": category, "priority": priority, "recommended_next_action": "prepare_document_draft" if category == "enterprise_sales" else "draft_reply"}
        elif task in ("draft_reply", "prepare_document_draft"):
            output = {
                "draft_title": f"Draft prepared by {agent.name}",
                "draft_body": f"Thank you for reaching out. Regarding: {input_text[:200] or 'your workspace request'}. Our team has reviewed the verified workspace details and prepared this draft for human approval.",
                "requires_human_approval": True,
            }
        else:
            output = {
                "summary": f"Agent '{agent.name}' analyzed {evidence or 'provided input'} for task '{task}'.",
                "evidence": evidence,
                "input_excerpt": input_text[:200],
            }

        steps.append({"step": 2, "tool": f"execute_{task}", "status": "ok", "summary": f"Completed bounded task '{task}'."})

        sensitive_tasks = {"draft_reply", "prepare_document_draft", "bulk_update"}
        created_proposal = None
        if not sandbox and (agent.require_human_approval or task in sensitive_tasks):
            digest = _hl.sha256(json.dumps(output, sort_keys=True, default=str).encode("utf-8")).hexdigest()
            prop = AIActionProposal.objects.create(
                workspace=ws,
                agent=agent,
                action_type=task,
                summary=f"[{agent.name}] {task.replace('_', ' ').title()}",
                proposed_payload={**output, "_payload_sha256": digest, "evidence": evidence},
                status="pending",
            )
            created_proposal = AIActionProposalSerializer(prop).data
            steps.append({"step": 3, "tool": "human_approval_gate", "status": "pending_approval", "summary": "Created immutable approval proposal bound to payload SHA-256."})

        handoff_result = None
        if handoff_agent_id and str(handoff_agent_id) != str(agent.id):
            next_agent = AIAgent.objects.filter(id=handoff_agent_id, workspace=ws, is_active=True).first()
            if next_agent:
                handoff_result = {
                    "handoff_to": next_agent.name,
                    "depth": depth + 1,
                    "max_depth": 3,
                    "status": "ready_for_bounded_handoff",
                }
                steps.append({"step": len(steps) + 1, "tool": "bounded_handoff", "status": "ok", "summary": f"Validated handoff to '{next_agent.name}' (depth {depth + 1}/3)."})

        duration_ms = int((_time.monotonic() - t0) * 1000)
        AIUsageLog.objects.create(
            workspace=ws,
            user=request.user,
            provider="local_agent_runtime",
            model_name="anvaya-bounded-agent",
            feature=f"agent_{task}",
            used_byok=False,
            tokens_estimated=max(50, len(input_text) // 4),
            credits_charged=0,
            execution_mode="sandbox" if sandbox else "bounded_sync",
        )
        log_audit("ai_agent.executed", "ai_agent", agent.id, actor=request.user, workspace_id=ws.id, metadata={"task": task, "sandbox": sandbox}, request=request)

        return Response({
            "agent_id": str(agent.id),
            "agent_name": agent.name,
            "sandbox": sandbox,
            "task": task,
            "duration_ms": duration_ms,
            "steps": steps,
            "output": output,
            "proposal": created_proposal,
            "handoff": handoff_result,
            "hosting_note": "Executed synchronously within PythonAnywhere Free bounds. Continuous background autonomous loops require dedicated workers.",
        })

    @action(detail=False, methods=["get"], url_path="observability")
    def workspace_observability(self, request):
        ws = get_active_workspace(request)
        if not ws:
            return Response({"detail": "No active workspace."}, status=status.HTTP_404_NOT_FOUND)
        agents_qs = AIAgent.objects.filter(workspace=ws)
        props = AIActionProposal.objects.filter(workspace=ws)
        return Response({
            "workspace_id": str(ws.id),
            "total_agents": agents_qs.count(),
            "active_agents": agents_qs.filter(is_active=True).count(),
            "total_proposals": props.count(),
            "pending_proposals": props.filter(status="pending").count(),
            "approved_proposals": props.filter(status="approved").count(),
            "rejected_proposals": props.filter(status="rejected").count(),
            "recent_proposals": AIActionProposalSerializer(props[:15], many=True).data,
            "hosting_capability": "Synchronous bounded execution supported on PythonAnywhere Free; scheduled autonomous runs require upgraded worker infrastructure.",
        })

    @action(detail=True, methods=["get"])
    def observability(self, request, pk=None):
        agent = self.get_object()
        props = agent.proposals.all()
        return Response({
            "agent_id": str(agent.id),
            "total_proposals": props.count(),
            "pending_proposals": props.filter(status="pending").count(),
            "approved_proposals": props.filter(status="approved").count(),
            "rejected_proposals": props.filter(status="rejected").count(),
            "recent_proposals": AIActionProposalSerializer(props[:15], many=True).data,
            "hosting_capability": "Synchronous bounded execution supported on PythonAnywhere Free; scheduled autonomous runs require upgraded worker infrastructure.",
        })


class AIActionProposalViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AIActionProposalSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return AIActionProposal.objects.filter(workspace=ws) if ws else AIActionProposal.objects.none()

    @action(detail=True, methods=["post"])
    def review(self, request, pk=None):
        from apps.accounts.permissions import has_workspace_role
        from apps.core.models import log_audit
        from rest_framework.exceptions import PermissionDenied

        prop = self.get_object()
        if not has_workspace_role(request.user, prop.workspace_id, "editor"):
            raise PermissionDenied("Editor role or higher is required to review AI agent proposals.")
        if prop.status != "pending":
            return Response({"detail": f"Proposal is already '{prop.status}' and cannot be modified."}, status=status.HTTP_400_BAD_REQUEST)
        decision = str(request.data.get("decision", "")).lower()
        if decision not in ("approved", "rejected"):
            return Response({"detail": "Decision must be approved or rejected."}, status=status.HTTP_400_BAD_REQUEST)
        prop.status = decision
        prop.reviewed_by = request.user
        prop.save(update_fields=["status", "reviewed_by"])
        log_audit(f"ai_proposal.{decision}", "ai_proposal", prop.id, actor=request.user, workspace_id=prop.workspace_id, request=request)
        return Response(AIActionProposalSerializer(prop).data)


@api_view(["POST"])
def ai_generate_form_view(request):
    ws = get_active_workspace(request)
    prompt = str(request.data.get("prompt", "")).strip()
    if not ws or not prompt:
        return Response({"detail": "Workspace and prompt are required."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(generate_form_from_prompt(ws, request.user, prompt))


@api_view(["POST"])
def ai_architect_view(request):
    ws = get_active_workspace(request)
    form_id = request.data.get("form_id")
    instruction = str(request.data.get("instruction", "")).strip()
    form = Form.objects.filter(id=form_id, workspace=ws).first()
    if not form or not instruction:
        return Response({"detail": "Valid form_id and instruction are required."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(architect_modify_form(form, instruction))


@api_view(["POST"])
def ai_analyst_view(request):
    ws = get_active_workspace(request)
    question = str(request.data.get("question", "")).strip()
    if not ws or not question:
        return Response({"detail": "Workspace and question are required."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(run_ai_business_analyst(ws, question))


@api_view(["POST"])
def voice_extract_view(request):
    """Extract structured field answers from browser Web Speech API transcript."""
    transcript = str(request.data.get("transcript", "")).strip()
    fields = request.data.get("fields", [])
    extracted = {}
    import re
    email_match = re.search(r"[\w\.-]+@[\w\.-]+\.\w+", transcript)
    phone_match = re.search(r"\+?\d[\d\s\-]{8,14}", transcript)
    num_match = re.search(r"\b\d+(?:\.\d+)?\b", transcript)
    for f in fields:
        key = f.get("key")
        ftype = f.get("type")
        if ftype == "email" and email_match:
            extracted[key] = email_match.group(0)
        elif ftype == "phone" and phone_match:
            extracted[key] = phone_match.group(0).strip()
        elif ftype in ("number", "quantity", "currency", "rating", "nps") and num_match:
            extracted[key] = num_match.group(0)
        elif ftype in ("short_text", "long_text") and key not in extracted and transcript:
            extracted[key] = transcript
    return Response({"transcript": transcript, "suggested_answers": extracted, "requires_user_confirmation": True})


@api_view(["POST"])
def ai_generate_from_file_view(request):
    """Multimodal form generator from uploaded .txt, .csv, .json, or .pdf (treated strictly as untrusted data)."""
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace."}, status=status.HTTP_400_BAD_REQUEST)
    upload = request.FILES.get("file")
    raw_text = str(request.data.get("text_content", "")).strip()
    filename = upload.name if upload else "pasted-document.txt"
    if upload:
        ext = os.path.splitext(upload.name or "")[1].lower()
        if ext not in (".txt", ".csv", ".json", ".pdf"):
            return Response({"detail": "Only .txt, .csv, .json, or .pdf files are supported."}, status=status.HTTP_400_BAD_REQUEST)
        content_bytes = upload.read(512 * 1024)
        if ext == ".csv":
            decoded = content_bytes.decode("utf-8", errors="replace")
            reader = csv.reader(io.StringIO(decoded))
            headers = next(reader, [])
            raw_text = "CSV columns: " + ", ".join(h.strip() for h in headers if h.strip())
        elif ext == ".json":
            try:
                parsed = json.loads(content_bytes.decode("utf-8", errors="replace"))
                if isinstance(parsed, list) and parsed and isinstance(parsed[0], dict):
                    raw_text = "JSON fields: " + ", ".join(str(k) for k in parsed[0].keys())
                elif isinstance(parsed, dict):
                    raw_text = "JSON fields: " + ", ".join(str(k) for k in parsed.keys())
            except Exception:
                raw_text = content_bytes.decode("utf-8", errors="replace")[:4000]
        elif ext == ".pdf":
            text_chunks = re.findall(rb"\(([A-Za-z0-9 ,.:;?!_\-/]{3,})\)", content_bytes)
            raw_text = " ".join(c.decode("latin-1", errors="ignore") for c in text_chunks)[:4000] or f"PDF Document: {filename}"
        else:
            raw_text = content_bytes.decode("utf-8", errors="replace")[:4000]
    if not raw_text:
        return Response({"detail": "Provide a supported file or text_content."}, status=status.HTTP_400_BAD_REQUEST)
    result = generate_form_from_prompt(ws, request.user, f"Create a structured form from this document ({filename}): {raw_text[:1500]}")
    result["source_filename"] = filename
    return Response(result)


@api_view(["POST"])
def ai_audit_form_view(request):
    """Audit a form for quality, duplicate labels/keys, accessibility, logic health, and translations."""
    ws = get_active_workspace(request)
    form = Form.objects.filter(id=request.data.get("form_id"), workspace=ws).first()
    if not form:
        return Response({"detail": "Form not found."}, status=status.HTTP_404_NOT_FOUND)
    fields = get_form_fields(form.schema)
    issues = []
    seen_labels = set()
    for f in fields:
        lbl = (f.get("label") or "").strip()
        if not lbl:
            issues.append({"severity": "error", "category": "accessibility", "field": f.get("key"), "message": "Field is missing an accessible label."})
        elif lbl.lower() in seen_labels:
            issues.append({"severity": "warning", "category": "quality", "field": f.get("key"), "message": f"Duplicate label '{lbl}' detected."})
        seen_labels.add(lbl.lower())
        if f.get("type") in ("single_choice", "multi_choice", "dropdown") and not (f.get("options") or []):
            issues.append({"severity": "warning", "category": "completeness", "field": f.get("key"), "message": f"Choice field '{lbl or f.get('key')}' has no options."})
    health = analyze_logic_health(form.schema, form.logic_rules)
    for w in health.get("warnings", []):
        issues.append({"severity": "warning", "category": "logic", "message": str(w)})
    if not form.translations:
        issues.append({"severity": "info", "category": "localization", "message": "No secondary language translations configured yet."})
    score = max(10, 100 - sum(15 if i["severity"] == "error" else 8 if i["severity"] == "warning" else 3 for i in issues))
    return Response({
        "form_id": str(form.id),
        "form_title": form.title,
        "quality_score": score,
        "field_count": len(fields),
        "logic_rule_count": len(form.logic_rules or []),
        "issues": issues,
    })


@api_view(["GET"])
def ai_usage_summary_view(request):
    """Return AI usage intelligence: requests, tokens, credits, BYOK vs platform split."""
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace."}, status=status.HTTP_404_NOT_FOUND)
    logs = AIUsageLog.objects.filter(workspace=ws)
    agg = logs.aggregate(total_tokens=Sum("tokens_estimated"), total_credits=Sum("credits_charged"))
    byok_count = logs.filter(used_byok=True).count()
    platform_count = logs.filter(used_byok=False).count()
    ent = get_workspace_entitlements(ws)
    recent = list(logs.values("id", "provider", "model_name", "feature", "used_byok", "tokens_estimated", "credits_charged", "execution_mode", "created_at")[:25])
    return Response({
        "total_requests": logs.count(),
        "byok_requests": byok_count,
        "platform_requests": platform_count,
        "total_tokens_estimated": agg["total_tokens"] or 0,
        "total_credits_charged": agg["total_credits"] or 0,
        "credits_remaining": ent.get("ai_credits_remaining", 0),
        "monthly_ai_credits": ent.get("monthly_ai_credits", 0),
        "recent_logs": recent,
    })
