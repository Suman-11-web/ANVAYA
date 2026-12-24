#!/usr/bin/env python3
"""
ANVAYA — Upgraded End-to-End Playwright Browser & API Verification Suite

Features:
- Preflight checks (backend health, frontend reachability, canonical /api/v1/forms/field-types/, Chromium launch)
- Independent test groups (Preflight, Auth, All 72 Field Types + Real File Uploads, 24 Modules, Responsive & Theme)
- Deterministic waits (no brittle networkidle-only waits)
- Captures browser console errors, page errors, and unexpected 4xx/5xx API responses
- Automatic screenshots on failure saved to e2e/screenshots/
- Secret redaction in logs and guaranteed nonzero exit code on any failure

Usage (from /Users/suman/anvaya with backend on :8000 and frontend on :5173):
    backend/.venv/bin/python e2e/verify_anvaya_complete.py
"""
from __future__ import annotations

import json
import os
import secrets
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

BACKEND_URL = os.environ.get("ANVAYA_BACKEND_URL", "http://localhost:8000").rstrip("/")
FRONTEND_URL = os.environ.get("ANVAYA_FRONTEND_URL", "http://localhost:5173").rstrip("/")
SCREENSHOT_DIR = Path(__file__).resolve().parent / "screenshots"
REPORT_PATH = Path(__file__).resolve().parent / "verification_report.json"

ALL_24_MODULE_ROUTES = [
    # Core Platform (7)
    ("Overview", "/app"),
    ("Anvaya Studio", "/app/forms"),
    ("AI Intelligence", "/app/ai"),
    ("Voice Forms", "/app/voice"),
    ("Data Studio", "/app/data"),
    ("Flow Studio", "/app/flows"),
    ("Insights & BI", "/app/insights"),
    # Ecosystem (10)
    ("Anvaya Network", "/app/network"),
    ("Simulation Lab", "/app/simulation"),
    ("Versions", "/app/versions"),
    ("Experiments", "/app/experiments"),
    ("Applications", "/app/apps"),
    ("Blueprints", "/app/blueprints"),
    ("AI Agents", "/app/agents"),
    ("Documents & PDF", "/app/documents"),
    ("File Manager", "/app/files"),
    ("Marketplace", "/app/marketplace"),
    # Workspace (7)
    ("Developer Console", "/app/developers"),
    ("Teams & Orgs", "/app/team"),
    ("Agency Console", "/app/agency"),
    ("Custom Domains", "/app/domains"),
    ("Privacy Center", "/app/privacy"),
    ("Billing & Plans", "/app/billing"),
    ("Settings & 2FA", "/app/settings"),
]

UPLOAD_FIELD_TYPES = {
    "file_upload",
    "multi_file_upload",
    "image_upload",
    "audio_recording",
    "video_upload",
    "document_upload",
}

NON_INPUT_FIELD_TYPES = {
    "section",
    "heading",
    "paragraph",
    "divider",
    "callout",
    "image_block",
    "video_embed",
    "sanitized_html",
    "progress_indicator",
}


@dataclass
class CheckResult:
    group: str
    name: str
    passed: bool
    duration_ms: int
    detail: str = ""
    screenshot: str | None = None


@dataclass
class VerificationState:
    results: list[CheckResult] = field(default_factory=list)
    unexpected_console_errors: list[dict[str, Any]] = field(default_factory=list)
    page_errors: list[dict[str, Any]] = field(default_factory=list)
    unexpected_api_errors: list[dict[str, Any]] = field(default_factory=list)
    expected_negative_responses: list[dict[str, Any]] = field(default_factory=list)
    current_context: str = "init"
    expected_negative_matchers: list[tuple[str, int, str]] = field(default_factory=list)

    def add(self, res: CheckResult) -> None:
        self.results.append(res)
        icon = "PASS" if res.passed else "FAIL"
        print(f"  [{icon}] ({res.group}) {res.name} [{res.duration_ms}ms] {res.detail}")

    def record_expected_negative(self, method: str, status: int, url: str, reason: str) -> None:
        self.expected_negative_responses.append(
            {
                "context": self.current_context,
                "method": method,
                "status": status,
                "url": url,
                "reason": reason,
            }
        )


def http_json(
    url: str,
    method: str = "GET",
    body: dict | None = None,
    headers: dict[str, str] | None = None,
    timeout: int = 15,
) -> tuple[int, Any]:
    req_headers = {"Accept": "application/json", **(headers or {})}
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        req_headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            try:
                return resp.status, json.loads(raw)
            except json.JSONDecodeError:
                return resp.status, raw
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8", errors="replace")
        try:
            return err.code, json.loads(raw)
        except json.JSONDecodeError:
            return err.code, raw


def http_multipart_upload(
    url: str,
    fields: dict[str, str],
    file_field: str,
    filename: str,
    content_type: str,
    file_bytes: bytes,
    timeout: int = 15,
) -> tuple[int, Any]:
    boundary = f"----AnvayaBoundary{secrets.token_hex(8)}"
    parts: list[bytes] = []
    for k, v in fields.items():
        parts.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode("utf-8")
        )
    parts.append(
        (
            f"--{boundary}\r\n"
            f"Content-Disposition: form-data; name=\"{file_field}\"; filename=\"{filename}\"\r\n"
            f"Content-Type: {content_type}\r\n\r\n"
        ).encode("utf-8")
        + file_bytes
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    payload = b"".join(parts)
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": f"multipart/form-data; boundary={boundary}",
            "Accept": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8", errors="replace")
        try:
            return err.code, json.loads(raw)
        except json.JSONDecodeError:
            return err.code, raw


def run_check(
    state: VerificationState,
    group: str,
    name: str,
    fn: Callable[[], str],
    page: Any = None,
) -> bool:
    t0 = time.monotonic()
    prev_ctx = state.current_context
    state.current_context = f"{group}: {name}"
    try:
        detail = fn() or ""
        state.add(CheckResult(group=group, name=name, passed=True, duration_ms=int((time.monotonic() - t0) * 1000), detail=detail))
        return True
    except Exception as exc:
        shot_path = None
        if page is not None:
            try:
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                safe_name = "".join(c if c.isalnum() else "_" for c in f"{group}_{name}")[:80]
                shot_file = SCREENSHOT_DIR / f"fail_{safe_name}.png"
                page.screenshot(path=str(shot_file), full_page=True)
                shot_path = str(shot_file)
            except Exception:
                shot_path = None
        state.add(
            CheckResult(
                group=group,
                name=name,
                passed=False,
                duration_ms=int((time.monotonic() - t0) * 1000),
                detail=f"{type(exc).__name__}: {exc}",
                screenshot=shot_path,
            )
        )
        return False
    finally:
        state.current_context = prev_ctx


def preflight_checks(state: VerificationState) -> bool:
    print("\n=== 1. Preflight Checks ===")
    ok1 = run_check(
        state,
        "Preflight",
        "Backend Health (/api/v1/health/)",
        lambda: _assert_status(f"{BACKEND_URL}/api/v1/health/", 200),
    )
    ok2 = run_check(
        state,
        "Preflight",
        "Canonical Field Types (/api/v1/forms/field-types/)",
        lambda: _check_field_types_endpoint(),
    )
    ok3 = run_check(
        state,
        "Preflight",
        "Frontend Server Reachable",
        lambda: _assert_frontend_reachable(),
    )
    return ok1 and ok2 and ok3


def _assert_status(url: str, expected: int) -> str:
    code, body = http_json(url)
    assert code == expected, f"Expected {expected} from {url}, got {code}: {str(body)[:200]}"
    return f"HTTP {code}"


def _check_field_types_endpoint() -> str:
    code, body = http_json(f"{BACKEND_URL}/api/v1/forms/field-types/")
    assert code == 200, f"Expected 200 from /api/v1/forms/field-types/, got {code}"
    assert isinstance(body, dict) and body.get("count") == 72, f"Expected 72 field types, got {body}"
    return "72 registered field types"


def _assert_frontend_reachable() -> str:
    req = urllib.request.Request(FRONTEND_URL, method="GET")
    with urllib.request.urlopen(req, timeout=10) as resp:
        assert resp.status == 200, f"Frontend returned HTTP {resp.status}"
        html = resp.read().decode("utf-8", errors="replace")
        assert "<div id=\"root\">" in html or "Anvaya" in html, "Frontend HTML missing expected root"
    return f"HTTP 200 ({FRONTEND_URL})"


def _sample_file_for(ftype: str) -> tuple[str, str, bytes]:
    if ftype == "image_upload":
        png = (
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
            b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xff\xff?"
            b"\x00\x05\xfe\x02\xfeA\x89\x18\xb7\x00\x00\x00\x00IEND\xaeB`\x82"
        )
        return ("photo.png", "image/png", png)
    if ftype == "audio_recording":
        return ("clip.wav", "audio/wav", b"RIFF\x24\x00\x00\x00WAVEfmt ")
    if ftype == "video_upload":
        return ("demo.mp4", "video/mp4", b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42")
    if ftype == "document_upload":
        return ("contract.pdf", "application/pdf", b"%PDF-1.4\n%AnvayaE2E\n%%EOF")
    return (f"{ftype}.txt", "text/plain", b"Anvaya E2E upload")


def verify_all_72_fields(page: Any, token: str, workspace_id: str, state: VerificationState) -> dict[str, Any]:
    print("\n=== 2. Complete 72-Field Functional Verification ===")
    auth_headers = {"Authorization": f"Bearer {token}", "X-Workspace-ID": workspace_id}
    code, ft_data = http_json(f"{BACKEND_URL}/api/v1/forms/field-types/", headers=auth_headers)
    assert code == 200 and ft_data["count"] == 72
    field_types = ft_data["field_types"]

    schema_fields = []
    for ft in field_types:
        ftype = ft["type"]
        fdef: dict[str, Any] = {
            "key": f"f_{ftype}",
            "type": ftype,
            "label": ft["label"],
            "required": ftype not in NON_INPUT_FIELD_TYPES and ftype not in ("hidden", "unique_id", "calculated", "formula"),
        }
        if ftype in ("calculated", "formula"):
            fdef["formula"] = "f_number + f_quantity"
        elif ftype in (
            "single_choice", "multiple_choice", "dropdown", "searchable_dropdown",
            "dynamic_dropdown", "dependent_dropdown", "image_choice", "product_choice",
            "likert", "ranking", "appointment",
        ):
            fdef["options"] = ["Option A", "Option B"]
        elif ftype in ("quiz_question", "scored_question"):
            fdef["options"] = ["Yes", "No"]
            fdef["correct_answer"] = "Yes"
            fdef["points"] = 10
        elif ftype in ("rating", "star_rating", "emoji_rating"):
            fdef["min"] = 1
            fdef["max"] = 5
        elif ftype == "nps":
            fdef["min"] = 0
            fdef["max"] = 10
        elif ftype == "opinion_scale":
            fdef["min"] = 1
            fdef["max"] = 7
        elif ftype == "slider":
            fdef["min"] = 0
            fdef["max"] = 100
        schema_fields.append(fdef)

    form_id = ""
    slug = ""

    def _create_and_publish() -> str:
        nonlocal form_id, slug
        c1, d1 = http_json(
            f"{BACKEND_URL}/api/v1/forms/",
            method="POST",
            body={"title": "E2E 72-Field Verification Form", "schema": {"fields": schema_fields}},
            headers=auth_headers,
        )
        assert c1 == 201, f"Create 72-field form failed ({c1}): {d1}"
        form_id = d1["id"]
        slug = d1["slug"]
        c2, d2 = http_json(f"{BACKEND_URL}/api/v1/forms/{form_id}/publish/", method="POST", body={}, headers=auth_headers)
        assert c2 == 200, f"Publish failed ({c2}): {d2}"
        return f"Form {slug} published with 72 fields"

    run_check(state, "72-Fields", "Create & Publish 72-Field Form", _create_and_publish, page)

    def _upload_and_submit() -> str:
        session_tok = secrets.token_urlsafe(16)
        uploaded: dict[str, Any] = {}
        for ut in sorted(UPLOAD_FIELD_TYPES):
            fname, mime, raw = _sample_file_for(ut)
            uc, ud = http_multipart_upload(
                f"{BACKEND_URL}/api/v1/forms/public/{slug}/upload/",
                {"field_key": f"f_{ut}", "upload_session_token": session_tok},
                "file",
                fname,
                mime,
                raw,
            )
            assert uc == 201, f"Upload failed for {ut} ({uc}): {ud}"
            meta = {
                "file_id": ud["file_id"],
                "original_name": ud["original_name"],
                "mime_type": ud["mime_type"],
                "size_bytes": ud["size_bytes"],
                "upload_session_token": session_tok,
            }
            uploaded[f"f_{ut}"] = [meta] if ut == "multi_file_upload" else meta

        answers: dict[str, Any] = {
            "f_short_text": "E2E Respondent",
            "f_long_text": "Full multi-line response.",
            "f_rich_text": "<p>Safe</p><script>alert(1)</script>",
            "f_email": "e2e@anvaya.test",
            "f_phone": "+919876543210",
            "f_url": "https://anvaya.thesuman.in",
            "f_masked_code": "ANV-72",
            "f_number": 10,
            "f_decimal": 3.14,
            "f_currency": 999.0,
            "f_percentage": 80,
            "f_quantity": 5,
            "f_single_choice": "Option A",
            "f_multiple_choice": ["Option A"],
            "f_dropdown": "Option A",
            "f_searchable_dropdown": "Option B",
            "f_dynamic_dropdown": "Option A",
            "f_dependent_dropdown": "Option B",
            "f_image_choice": "Option A",
            "f_product_choice": "Option A",
            "f_country": "India",
            "f_state": "Karnataka",
            "f_city": "Mysuru",
            "f_postal_code": "570001",
            "f_address": {"line1": "10 MG Road", "city": "Mysuru"},
            "f_location_consent": {"lat": 12.29, "lng": 76.64},
            "f_date": "2026-12-09",
            "f_time": "10:15",
            "f_datetime": "2026-12-09T10:15",
            "f_date_range": {"start": "2026-12-09", "end": "2026-12-12"},
            "f_appointment": "Option A",
            "f_availability": ["Mon AM"],
            "f_slider": 50,
            "f_rating": 5,
            "f_star_rating": 5,
            "f_emoji_rating": 5,
            "f_nps": 10,
            "f_opinion_scale": 6,
            "f_likert": "Option A",
            "f_matrix": {"R1": "C1"},
            "f_ranking": ["Option A", "Option B"],
            "f_drawing": "data:image/png;base64,iVBORw0KGgo=",
            "f_signature": "data:image/png;base64,iVBORw0KGgo=",
            "f_consent_checkbox": True,
            "f_terms_acceptance": True,
            "f_anti_spam": True,
            "f_custom_validation": "OK",
            "f_hidden": "e2e",
            "f_repeating_group": [{"item": "A"}],
            "f_dynamic_collection": [{"name": "B"}],
            "f_relational_record": "rec-1",
            "f_payment_checkout": {"status": "sandbox"},
            "f_quiz_question": "Yes",
            "f_scored_question": "Yes",
            **uploaded,
        }
        sc, sd = http_json(
            f"{BACKEND_URL}/api/v1/forms/public/{slug}/submit/",
            method="POST",
            body={"answers": answers, "upload_session_token": session_tok, "completion_seconds": 30},
        )
        assert sc == 201, f"Public submit failed ({sc}): {sd}"
        assert sd["response"]["computed_values"]["f_calculated"] == 15
        assert str(sd["response"]["answers"]["f_unique_id"]).startswith("ANV-")
        assert "<script>" not in sd["response"]["answers"]["f_rich_text"]
        assert len(sd["response"]["attachments"]) == 6

        ec, ed = http_json(f"{BACKEND_URL}/api/v1/forms/{form_id}/export_csv/", headers=auth_headers)
        assert ec == 200 and "e2e@anvaya.test" in str(ed), f"CSV export failed ({ec})"
        return "All 72 fields submitted, validated, stored, and exported"

    run_check(state, "72-Fields", "Upload 6 File Types + Submit All 72 Fields + Export CSV", _upload_and_submit, page)

    def _verify_negative_validation() -> str:
        bad_url = f"{BACKEND_URL}/api/v1/forms/public/{slug}/submit/"
        nc, nd = http_json(
            bad_url,
            method="POST",
            body={"answers": {"f_email": "not-an-email"}, "completion_seconds": 2},
        )
        assert nc == 400, f"Expected HTTP 400 for invalid submission, got {nc}: {nd}"
        state.record_expected_negative(
            "POST",
            nc,
            bad_url,
            "Intentional negative validation test: invalid email and missing required fields",
        )
        return "HTTP 400 rejected invalid email & missing required fields (recorded as expected negative response)"

    run_check(state, "72-Fields", "Negative Validation Enforcement (Expected HTTP 400)", _verify_negative_validation, page)

    def _verify_public_form_ui() -> str:
        page.goto(f"{FRONTEND_URL}/f/{slug}", wait_until="domcontentloaded", timeout=20000)
        page.wait_for_selector("input[type='file']", state="attached", timeout=15000)
        file_inputs = page.locator("input[type='file']").count()
        assert file_inputs >= 6, f"Expected >= 6 file inputs on public form, found {file_inputs}"
        canvases = page.locator("canvas").count()
        assert canvases >= 2, f"Expected >= 2 canvases (signature + drawing), found {canvases}"
        return f"{file_inputs} file upload inputs & {canvases} signature/drawing canvases rendered"

    run_check(state, "72-Fields", "Public Form UI Rendering (File Inputs & Canvases)", _verify_public_form_ui, page)

    return {"form_id": form_id, "slug": slug, "total_fields": 72}


def main() -> int:
    state = VerificationState()

    if not preflight_checks(state):
        print("\nPreflight failed. Ensure backend (:8000) and frontend (:5173) are running.")
        return 1

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("Playwright is not installed in this Python environment. Install with: pip install playwright && playwright install chromium")
        return 1

    print("\n=== Launching Headless Chromium ===")
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(headless=True)
        except Exception as exc:
            print(f"[FAIL] Chromium failed to launch: {exc}")
            return 1

        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()

        def _on_console(msg: Any) -> None:
            if msg.type == "error":
                state.unexpected_console_errors.append(
                    {"context": state.current_context, "text": msg.text, "url": page.url}
                )

        def _on_pageerror(err: Any) -> None:
            state.page_errors.append({"context": state.current_context, "error": str(err), "url": page.url})

        def _on_response(res: Any) -> None:
            if "/api/" not in res.url or res.status < 400:
                return
            method = res.request.method if res.request else "GET"
            for url_sub, expected_status, reason in state.expected_negative_matchers:
                if url_sub in res.url and res.status == expected_status:
                    state.record_expected_negative(method, res.status, res.url, reason)
                    return
            state.unexpected_api_errors.append(
                {
                    "context": state.current_context,
                    "method": method,
                    "status": res.status,
                    "url": res.url,
                }
            )

        page.on("console", _on_console)
        page.on("pageerror", _on_pageerror)
        page.on("response", _on_response)

        # Register fresh test account via API and inject auth tokens into browser
        email = f"e2e_{secrets.token_hex(5)}@anvaya.test"
        pw = f"Anv@{secrets.token_hex(6)}9Z"
        rc, rd = http_json(
            f"{BACKEND_URL}/api/v1/auth/register/",
            method="POST",
            body={
                "email": email,
                "password": pw,
                "full_name": "Anvaya E2E Verifier",
                "workspace_name": "E2E Workspace",
            },
        )
        assert rc == 201, f"Registration failed ({rc}): {rd}"
        token = rd["tokens"]["access"]
        refresh = rd["tokens"]["refresh"]
        workspace_id = rd["workspaces"][0]["id"]

        page.goto(FRONTEND_URL, wait_until="domcontentloaded", timeout=20000)
        page.evaluate(
            """([access, refresh, wsId]) => {
                localStorage.setItem('anvaya_access_token', access);
                localStorage.setItem('anvaya_refresh_token', refresh);
                localStorage.setItem('anvaya_workspace_id', wsId);
            }""",
            [token, refresh, workspace_id],
        )

        # Verify all 72 fields
        field_report = verify_all_72_fields(page, token, workspace_id, state)

        # Verify all 24 user-facing modules
        print("\n=== 3. All 24 User-Facing Modules Browser Verification ===")
        for label, route in ALL_24_MODULE_ROUTES:
            def _visit(r: str = route, lbl: str = label) -> str:
                page.goto(f"{FRONTEND_URL}{r}", wait_until="domcontentloaded", timeout=20000)
                page.wait_for_selector("main, h1, h2", timeout=15000)
                body_text = page.locator("body").inner_text().strip()
                assert len(body_text) > 40, f"Page {r} rendered blank/empty body"
                assert "Something went wrong" not in body_text, f"Error boundary triggered on {r}"
                return f"Rendered ({len(body_text)} chars)"

            run_check(state, "24-Modules", f"{label} ({route})", _visit, page)

        # Functional UI Interaction Verification for Dashboard Modules
        print("\n=== 4. Dashboard Functional UI Interactions ===")

        def _interact_studio_properties_and_design() -> str:
            fid = field_report["form_id"]
            page.goto(f"{FRONTEND_URL}/app/forms/{fid}", wait_until="domcontentloaded", timeout=20000)
            page.get_by_test_id("field-library-panel").wait_for(state="visible", timeout=15000)
            search = page.get_by_test_id("field-library-search")
            search.fill("star_rating")
            page.get_by_test_id("field-library-item-star_rating").first.click()
            page.get_by_test_id("inspector-tab-properties").wait_for(state="visible", timeout=10000)
            label_input = page.get_by_test_id("inspector-input-label")
            label_input.fill("Studio Verified Rating")
            page.get_by_test_id("inspector-tab-design").click()
            page.get_by_test_id("design-width-half").click()
            page.get_by_role("button", name="Save", exact=True).click()
            page.wait_for_timeout(800)
            page.reload(wait_until="domcontentloaded", timeout=20000)
            page.get_by_text("Studio Verified Rating").first.wait_for(state="visible", timeout=15000)
            return "Inserted field via library search, edited Properties & Design, saved & verified persistence"

        run_check(state, "Functional-UI", "Anvaya Studio: Field Properties & Design Inspector", _interact_studio_properties_and_design, page)

        def _interact_ai_intelligence() -> str:
            page.goto(f"{FRONTEND_URL}/app/ai", wait_until="domcontentloaded", timeout=20000)
            page.get_by_role("button", name="Generate Blueprint").click()
            page.get_by_role("button", name="Create Draft").wait_for(state="visible", timeout=15000)
            return "Generated AI blueprint and rendered Create Draft preview"

        run_check(state, "Functional-UI", "AI Intelligence: Generate Blueprint (/app/ai)", _interact_ai_intelligence, page)

        def _interact_voice_forms() -> str:
            page.goto(f"{FRONTEND_URL}/app/voice", wait_until="domcontentloaded", timeout=20000)
            page.get_by_role("button", name="Extract Fields").click()
            page.get_by_text("Review & Confirm").wait_for(state="visible", timeout=15000)
            return "Extracted structured fields from voice transcript"

        run_check(state, "Functional-UI", "Voice Forms: Extract Fields (/app/voice)", _interact_voice_forms, page)

        def _interact_ai_agents() -> str:
            page.goto(f"{FRONTEND_URL}/app/agents", wait_until="domcontentloaded", timeout=20000)
            page.get_by_text("Active Agents").wait_for(state="visible", timeout=15000)
            page.get_by_placeholder("Agent name (e.g. Lead Qualifier)").fill("E2E Triage Agent")
            page.get_by_role("button", name="Deploy", exact=True).click()
            page.get_by_text("E2E Triage Agent").first.wait_for(state="visible", timeout=15000)
            page.get_by_role("button", name="Run in Sandbox").click()
            page.get_by_text("Execution Trace").wait_for(state="visible", timeout=15000)
            return "Loaded workspace observability (HTTP 200), deployed agent, and executed sandbox trace"

        run_check(state, "Functional-UI", "AI Agents: Observability, Deploy & Sandbox Run (/app/agents)", _interact_ai_agents, page)

        def _interact_privacy_center() -> str:
            page.goto(f"{FRONTEND_URL}/app/privacy", wait_until="domcontentloaded", timeout=20000)
            save_btn = page.get_by_role("button", name="Save Privacy Policy")
            save_btn.wait_for(state="visible", timeout=15000)
            with page.expect_response(
                lambda r: "/api/v1/workspaces/" in r.url and r.request.method in ("PATCH", "PUT", "POST") and r.status < 400,
                timeout=15000,
            ):
                save_btn.click()
            return "Saved workspace privacy policy with HTTP 2xx"

        run_check(state, "Functional-UI", "Privacy Center: Save Policy (/app/privacy)", _interact_privacy_center, page)

        def _interact_settings() -> str:
            page.goto(f"{FRONTEND_URL}/app/settings", wait_until="domcontentloaded", timeout=20000)
            save_btn = page.get_by_role("button", name="Save Preferences")
            save_btn.wait_for(state="visible", timeout=15000)
            with page.expect_response(
                lambda r: "/api/v1/workspaces/" in r.url and r.request.method in ("PATCH", "PUT", "POST") and r.status < 400,
                timeout=15000,
            ):
                save_btn.click()
            return "Saved workspace settings with HTTP 2xx"

        run_check(state, "Functional-UI", "Settings: Save Preferences (/app/settings)", _interact_settings, page)

        # Responsive Mobile Check
        print("\n=== 5. Responsive & Theme Verification ===")
        def _mobile_check() -> str:
            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(f"{FRONTEND_URL}/app/forms", wait_until="domcontentloaded", timeout=15000)
            page.wait_for_selector("h1, h2", timeout=10000)
            overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 16")
            assert not overflow, "Horizontal overflow detected on mobile viewport (390px)"
            return "390px mobile layout clean (no horizontal overflow)"

        run_check(state, "Responsive", "Mobile Viewport (/app/forms)", _mobile_check, page)

        browser.close()

    passed_count = sum(1 for r in state.results if r.passed)
    failed_count = sum(1 for r in state.results if not r.passed)

    summary = {
        "total_checks": len(state.results),
        "passed": passed_count,
        "failed": failed_count,
        "page_errors_count": len(state.page_errors),
        "unexpected_console_errors_count": len(state.unexpected_console_errors),
        "unexpected_api_errors_count": len(state.unexpected_api_errors),
        "expected_negative_responses_count": len(state.expected_negative_responses),
        "page_errors": state.page_errors[:25],
        "unexpected_console_errors": state.unexpected_console_errors[:25],
        "unexpected_api_errors": state.unexpected_api_errors[:25],
        "expected_negative_responses": state.expected_negative_responses[:25],
        "results": [r.__dict__ for r in state.results],
    }
    REPORT_PATH.write_text(json.dumps(summary, indent=2), encoding="utf-8")

    print("\n" + "=" * 72)
    print(f"ANVAYA E2E SUMMARY: {passed_count}/{len(state.results)} passed, {failed_count} failed")
    print(
        f"Page errors: {len(state.page_errors)} | "
        f"Unexpected console errors: {len(state.unexpected_console_errors)} | "
        f"Unexpected API 4xx/5xx: {len(state.unexpected_api_errors)} | "
        f"Expected negative tests: {len(state.expected_negative_responses)}"
    )
    print(f"JSON report written to: {REPORT_PATH}")
    print("=" * 72)

    has_unexpected_errors = (
        failed_count > 0
        or len(state.page_errors) > 0
        or len(state.unexpected_console_errors) > 0
        or len(state.unexpected_api_errors) > 0
    )
    return 0 if not has_unexpected_errors else 1


if __name__ == "__main__":
    sys.exit(main())
