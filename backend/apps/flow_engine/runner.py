"""
Anvaya Flow Durable Execution Engine.
- Cycle detection before execution
- Bounded synchronous execution (PythonAnywhere Free safe)
- Strict Dry-Run / Simulation mode (never sends real emails/webhooks or mutates external records)
- Human-in-the-loop Approval Tasks
- SSRF-protected signed webhooks
"""
import hashlib
import hmac
import json
import time
from collections import defaultdict
from django.core.mail import send_mail
from django.db.models import F
from django.utils import timezone
import requests

from apps.billing.models import Subscription
from apps.core.expressions import evaluate_condition_group, safe_eval_formula
from apps.core.ssrf import validate_outbound_url
from apps.data_studio.models import DataLineageEvent, DataRecord, DataTable
from apps.flow_engine.models import ApprovalTask, NodeExecutionLog, Workflow, WorkflowExecution

_SECRET_KEYS = {"api_key", "token", "secret", "password", "authorization", "x-api-key", "bearer"}


def _redact_secrets(obj):
    if isinstance(obj, dict):
        return {
            k: ("***REDACTED***" if str(k).lower() in _SECRET_KEYS else _redact_secrets(v))
            for k, v in obj.items()
        }
    if isinstance(obj, list):
        return [_redact_secrets(i) for i in obj]
    return obj


def detect_workflow_cycles(nodes: list[dict], edges: list[dict]) -> bool:
    adj = defaultdict(list)
    for e in (edges or []):
        src = e.get("source")
        dst = e.get("target")
        if src and dst:
            adj[src].append(dst)

    visited = set()
    rec_stack = set()

    def dfs(u):
        visited.add(u)
        rec_stack.add(u)
        for v in adj.get(u, []):
            if v not in visited:
                if dfs(v):
                    return True
            elif v in rec_stack:
                return True
        rec_stack.remove(u)
        return False

    for n in (nodes or []):
        nid = n.get("id")
        if nid and nid not in visited:
            if dfs(nid):
                return True
    return False


def execute_workflow(
    workflow: Workflow,
    trigger_payload: dict,
    is_dry_run: bool = False,
    triggered_by=None,
    idempotency_key: str = "",
) -> WorkflowExecution:
    if idempotency_key:
        existing = WorkflowExecution.objects.filter(workflow=workflow, idempotency_key=idempotency_key).first()
        if existing:
            return existing

    execution = WorkflowExecution.objects.create(
        workflow=workflow,
        status="running",
        is_dry_run=is_dry_run,
        idempotency_key=idempotency_key,
        trigger_payload=trigger_payload or {},
        context_data=dict(trigger_payload or {}),
        triggered_by=triggered_by,
    )

    t0 = time.monotonic()
    nodes = workflow.nodes or []
    edges = workflow.edges or []

    if detect_workflow_cycles(nodes, edges):
        execution.status = "failed"
        execution.error_message = "Cycle detected in workflow graph. Execution aborted."
        execution.finished_at = timezone.now()
        execution.save()
        return execution

    node_map = {n["id"]: n for n in nodes if isinstance(n, dict) and n.get("id")}
    outgoing = defaultdict(list)
    incoming_count = defaultdict(int)
    for e in edges:
        s, t = e.get("source"), e.get("target")
        if s in node_map and t in node_map:
            outgoing[s].append(e)
            incoming_count[t] += 1

    # Start from root nodes (trigger nodes or 0 in-degree)
    queue = [nid for nid in node_map if incoming_count[nid] == 0]
    visited_steps = 0
    max_steps = 40  # Strict bound for PythonAnywhere Free safety
    ctx = dict(trigger_payload or {})

    try:
        while queue and visited_steps < max_steps:
            nid = queue.pop(0)
            visited_steps += 1
            node = node_map[nid]
            ntype = node.get("type") or node.get("data", {}).get("nodeType", "action")
            data = node.get("data", {})
            label = data.get("label", ntype)
            nt0 = time.monotonic()

            out_data = {}
            branch_pass = True

            if ntype == "trigger":
                out_data = {"triggered": True, "payload_keys": list(ctx.keys())}

            elif ntype == "condition":
                cond = data.get("condition", {})
                branch_pass = evaluate_condition_group(cond, ctx.get("answers", ctx))
                out_data = {"matched": branch_pass}

            elif ntype == "transform":
                expr = data.get("formula", "")
                target_key = data.get("output_key", "transformed_value")
                val = safe_eval_formula(expr, ctx.get("answers", ctx)) if expr else None
                ctx[target_key] = val
                out_data = {target_key: val}

            elif ntype == "delay":
                seconds = int(data.get("seconds", 0))
                if seconds > 10 and not is_dry_run:
                    NodeExecutionLog.objects.create(
                        execution=execution,
                        node_id=nid,
                        node_type=ntype,
                        node_label=label,
                        status="requires_upgraded_infra",
                        input_data={"requested_delay_seconds": seconds},
                        output_data={"note": "Long delays require Redis + Celery background workers."},
                        duration_ms=int((time.monotonic() - nt0) * 1000),
                    )
                    execution.status = "requires_upgraded_infra"
                    execution.error_message = f"Delay of {seconds}s exceeds free-hosting synchronous limit (10s). Durable record preserved for worker upgrade."
                    execution.finished_at = timezone.now()
                    execution.save()
                    return execution
                out_data = {"delayed_seconds": 0 if is_dry_run else min(seconds, 2), "simulated": is_dry_run}

            elif ntype == "approval":
                if is_dry_run:
                    out_data = {"simulated_approval": "would_pause_for_human_approval"}
                else:
                    task = ApprovalTask.objects.create(
                        workspace=workflow.workspace,
                        execution=execution,
                        node_id=nid,
                        title=data.get("title", f"Approval needed for {workflow.name}"),
                        payload_preview=ctx,
                    )
                    NodeExecutionLog.objects.create(
                        execution=execution,
                        node_id=nid,
                        node_type=ntype,
                        node_label=label,
                        status="awaiting_approval",
                        input_data=ctx,
                        output_data={"approval_task_id": str(task.id)},
                        duration_ms=int((time.monotonic() - nt0) * 1000),
                    )
                    execution.status = "awaiting_approval"
                    execution.context_data = ctx
                    execution.save()
                    return execution

            elif ntype == "send_email":
                recipient = data.get("to", "")
                subject = data.get("subject", f"[Anvaya] {workflow.name}")
                body = data.get("body", json.dumps(ctx.get("answers", ctx), indent=2))
                if is_dry_run:
                    out_data = {"dry_run": True, "would_send_to": recipient, "subject": subject}
                elif recipient:
                    send_mail(subject, body, None, [recipient], fail_silently=True)
                    out_data = {"sent_to": recipient, "subject": subject}
                else:
                    out_data = {"skipped": "No recipient configured"}

            elif ntype == "create_record":
                table_id = data.get("table_id")
                if is_dry_run:
                    out_data = {"dry_run": True, "would_create_in_table": table_id}
                elif table_id:
                    table = DataTable.objects.filter(id=table_id, workspace=workflow.workspace).first()
                    if table:
                        rec = DataRecord.objects.create(table=table, data=ctx.get("answers", ctx))
                        DataLineageEvent.objects.create(
                            workspace=workflow.workspace,
                            record=rec,
                            event_type="workflow_create",
                            source_type="workflow",
                            source_id=str(workflow.id),
                            source_label=f"Workflow: {workflow.name}",
                        )
                        out_data = {"created_record_id": str(rec.id)}

            elif ntype == "webhook":
                url = data.get("url", "")
                if is_dry_run:
                    out_data = {"dry_run": True, "would_post_to": url}
                else:
                    ok, msg = validate_outbound_url(url)
                    if not ok:
                        raise ValueError(f"Webhook SSRF guard blocked URL: {msg}")
                    body_bytes = json.dumps(ctx, default=str).encode("utf-8")
                    sig = hmac.new(str(workflow.id).encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()
                    resp = requests.post(
                        url,
                        data=body_bytes,
                        headers={"Content-Type": "application/json", "X-Anvaya-Signature": sig},
                        timeout=5,
                    )
                    out_data = {"status_code": resp.status_code}

            elif ntype == "update_record":
                rec_id = data.get("record_id") or ctx.get("record_id")
                updates = data.get("updates") or ctx.get("answers", {})
                if is_dry_run:
                    out_data = {"dry_run": True, "would_update_record": rec_id, "fields": list((updates or {}).keys())}
                elif rec_id:
                    rec = DataRecord.objects.filter(id=rec_id, table__workspace=workflow.workspace).first()
                    if rec:
                        merged = {**(rec.data or {}), **(updates or {})}
                        rec.data = merged
                        rec.version += 1
                        rec.save()
                        out_data = {"updated_record_id": str(rec.id)}
                    else:
                        out_data = {"skipped": "Record not found"}
                else:
                    out_data = {"skipped": "No record_id provided"}

            elif ntype == "find_records":
                table_id = data.get("table_id")
                query = str(data.get("query", "")).strip().lower()
                matches = []
                if table_id:
                    for r in DataRecord.objects.filter(table_id=table_id, table__workspace=workflow.workspace, is_trashed=False)[:50]:
                        if not query or query in json.dumps(r.data, default=str).lower():
                            matches.append(str(r.id))
                ctx["found_record_ids"] = matches
                out_data = {"matched_count": len(matches), "record_ids": matches[:10]}

            elif ntype == "filter":
                cond = data.get("condition", {})
                passed = evaluate_condition_group(cond, ctx.get("answers", ctx))
                out_data = {"passed": passed}
                if not passed:
                    NodeExecutionLog.objects.create(
                        execution=execution, node_id=nid, node_type=ntype, node_label=label,
                        status="completed", input_data=_redact_secrets({"keys": list(ctx.keys())}),
                        output_data=_redact_secrets(out_data), duration_ms=int((time.monotonic() - nt0) * 1000),
                    )
                    continue

            elif ntype == "switch":
                field_key = data.get("field", "")
                val = str((ctx.get("answers", ctx) or {}).get(field_key, ""))
                ctx["switch_value"] = val
                out_data = {"field": field_key, "value": val}

            elif ntype == "ai_classify":
                text = json.dumps(ctx.get("answers", ctx), default=str).lower()
                sentiment = "positive" if any(w in text for w in ["great", "good", "love", "excellent"]) else (
                    "negative" if any(w in text for w in ["bad", "poor", "broken", "issue", "slow"]) else "neutral"
                )
                ctx["ai_sentiment"] = sentiment
                out_data = {"classification": sentiment, "mode": "deterministic_classifier"}

            elif ntype == "ai_summarize":
                ans = ctx.get("answers", ctx)
                summary = ", ".join(f"{k}: {v}" for k, v in (ans.items() if isinstance(ans, dict) else []) if v not in (None, ""))[:300]
                ctx["ai_summary"] = summary
                out_data = {"summary": summary, "mode": "deterministic_summarizer"}

            else:
                out_data = {"executed": True, "node_type": ntype}

            NodeExecutionLog.objects.create(
                execution=execution,
                node_id=nid,
                node_type=ntype,
                node_label=label,
                status="completed",
                input_data=_redact_secrets({"keys": list(ctx.keys())}),
                output_data=_redact_secrets(out_data),
                duration_ms=int((time.monotonic() - nt0) * 1000),
            )

            # Enqueue next nodes
            for edge in outgoing.get(nid, []):
                handle = edge.get("sourceHandle")
                if ntype == "condition":
                    if handle == "false" and branch_pass:
                        continue
                    if handle == "true" and not branch_pass:
                        continue
                queue.append(edge["target"])

        execution.status = "completed"
        execution.context_data = ctx
        execution.duration_ms = int((time.monotonic() - t0) * 1000)
        execution.finished_at = timezone.now()
        execution.save()

        if not is_dry_run:
            Subscription.objects.filter(workspace=workflow.workspace).update(
                workflow_runs_this_month=F("workflow_runs_this_month") + 1
            )
    except Exception as exc:
        execution.status = "failed"
        execution.error_message = str(exc)
        execution.duration_ms = int((time.monotonic() - t0) * 1000)
        execution.finished_at = timezone.now()
        execution.save()

    return execution


def trigger_workflows_for_event(workspace, trigger_type: str, source_id: str, payload: dict):
    workflows = Workflow.objects.filter(workspace=workspace, status="active", trigger_type=trigger_type)
    runs = []
    for wf in workflows:
        target_form = wf.trigger_config.get("form_id")
        if target_form and str(target_form) != str(source_id):
            continue
        runs.append(execute_workflow(wf, payload, is_dry_run=False))
    return runs
