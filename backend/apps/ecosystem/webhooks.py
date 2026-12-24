"""HMAC-SHA256 Webhook Dispatcher with SSRF Protection, Delivery Logs & Manual Retry."""
import hashlib
import hmac
import json
import time
import uuid

import requests
from django.utils import timezone

from apps.core.crypto import decrypt_secret
from apps.core.ssrf import validate_outbound_url
from apps.ecosystem.models import WebhookDeliveryLog, WebhookEndpoint


def sign_webhook_payload(secret: str, timestamp: str, body_bytes: bytes) -> str:
    msg = f"{timestamp}.".encode("utf-8") + body_bytes
    return hmac.new(secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def deliver_webhook(
    endpoint: WebhookEndpoint,
    event_name: str,
    payload: dict,
    attempt_number: int = 1,
    delivery_id: str | None = None,
) -> WebhookDeliveryLog:
    """Deliver a single signed HMAC-SHA256 webhook event with SSRF blocking."""
    deliv_id = delivery_id or str(uuid.uuid4())
    ok, err_msg = validate_outbound_url(endpoint.url)
    if not ok:
        log = WebhookDeliveryLog.objects.create(
            delivery_id=deliv_id,
            endpoint=endpoint,
            event=event_name,
            payload=payload,
            status_code=None,
            success=False,
            attempt_number=attempt_number,
            duration_ms=0,
            response_snippet=f"Blocked by SSRF guard: {err_msg}",
        )
        endpoint.failure_count = (endpoint.failure_count or 0) + 1
        endpoint.last_triggered_at = timezone.now()
        endpoint.save(update_fields=["failure_count", "last_triggered_at"])
        return log

    secret = decrypt_secret(endpoint.signing_secret_encrypted) or ""
    ts = str(int(time.time()))
    envelope = {
        "delivery_id": deliv_id,
        "event": event_name,
        "timestamp": ts,
        "workspace_id": str(endpoint.workspace_id),
        "data": payload,
    }
    body_bytes = json.dumps(envelope, separators=(",", ":"), default=str).encode("utf-8")
    sig = sign_webhook_payload(secret, ts, body_bytes)

    headers = {
        "Content-Type": "application/json",
        "User-Agent": "Anvaya-Webhooks/1.0",
        "X-Anvaya-Event": event_name,
        "X-Anvaya-Delivery-ID": deliv_id,
        "X-Anvaya-Timestamp": ts,
        "X-Anvaya-Signature": f"v1={sig}",
    }

    started = time.monotonic()
    status_code = None
    success = False
    snippet = ""
    try:
        resp = requests.post(endpoint.url, data=body_bytes, headers=headers, timeout=5)
        status_code = resp.status_code
        success = 200 <= resp.status_code < 300
        snippet = (resp.text or "")[:400]
    except Exception as exc:
        snippet = f"Delivery error: {str(exc)[:300]}"
    duration_ms = int((time.monotonic() - started) * 1000)

    log = WebhookDeliveryLog.objects.create(
        delivery_id=deliv_id,
        endpoint=endpoint,
        event=event_name,
        payload=payload,
        status_code=status_code,
        success=success,
        attempt_number=attempt_number,
        duration_ms=duration_ms,
        response_snippet=snippet,
    )
    endpoint.last_triggered_at = timezone.now()
    if success:
        endpoint.failure_count = 0
    else:
        endpoint.failure_count = (endpoint.failure_count or 0) + 1
    endpoint.save(update_fields=["failure_count", "last_triggered_at"])
    return log


def dispatch_workspace_webhooks(workspace, event_name: str, payload: dict) -> list[WebhookDeliveryLog]:
    """Dispatch an event to all active workspace webhook endpoints subscribed to event_name."""
    endpoints = WebhookEndpoint.objects.filter(workspace=workspace, is_active=True)
    logs = []
    for ep in endpoints:
        subscribed = ep.events or []
        if "*" in subscribed or event_name in subscribed:
            logs.append(deliver_webhook(ep, event_name, payload))
    return logs
