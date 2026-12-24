"""
ANVAYA — Complete Deep Verification, API Contract, 72-Field Matrix,
10 Cross-Module Workflows (A-J), and Security Regression Test Suite.
"""
import hashlib
import hmac
import io
import json
import secrets

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import Workspace, WorkspaceMembership
from apps.billing.models import Plan, Subscription
from apps.forms_studio.field_types import FIELD_TYPES, NON_INPUT_FIELD_TYPES
from apps.forms_studio.models import Form, FormResponse

User = get_user_model()


def _rand_pw() -> str:
    return f"Anv@{secrets.token_hex(6)}9Z"


def _make_sample_upload(ftype: str) -> SimpleUploadedFile:
    if ftype == "image_upload":
        # Minimal 1x1 PNG header bytes
        png_bytes = (
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
            b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xff\xff?"
            b"\x00\x05\xfe\x02\xfeA\x89\x18\xb7\x00\x00\x00\x00IEND\xaeB`\x82"
        )
        return SimpleUploadedFile("photo.png", png_bytes, content_type="image/png")
    if ftype == "audio_recording":
        return SimpleUploadedFile("clip.wav", b"RIFF\x24\x00\x00\x00WAVEfmt ", content_type="audio/wav")
    if ftype == "video_upload":
        return SimpleUploadedFile("demo.mp4", b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42", content_type="video/mp4")
    if ftype == "document_upload":
        return SimpleUploadedFile("contract.pdf", b"%PDF-1.4\n%AnvayaTest\n%%EOF", content_type="application/pdf")
    return SimpleUploadedFile(f"{ftype}.txt", b"Anvaya verified upload content", content_type="text/plain")


class DeepVerificationTestCase(TestCase):
    """End-to-end API contract, 72-field, 24-module, 10-workflow, and security verification."""

    def setUp(self):
        self.client = APIClient()
        self.pw = _rand_pw()
        self.owner_email = f"owner_{secrets.token_hex(4)}@anvaya.test"
        res = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": self.owner_email,
                "password": self.pw,
                "full_name": "Anvaya Owner",
                "workspace_name": "Anvaya Primary WS",
            },
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.content)
        self.access = res.data["tokens"]["access"]
        self.ws_id = res.data["workspaces"][0]["id"]
        self.user = User.objects.get(email=self.owner_email)
        self.workspace = Workspace.objects.get(id=self.ws_id)
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {self.access}",
            HTTP_X_WORKSPACE_ID=str(self.ws_id),
        )

    def test_01_api_contract_canonical_routes_and_no_fake_aliases(self):
        """BUG-01, BUG-02, BUG-03, BUG-06, BUG-08 regression checks."""
        # Canonical field-types route returns 200 with all 72 types
        res_ok = self.client.get("/api/v1/forms/field-types/")
        self.assertEqual(res_ok.status_code, 200)
        self.assertEqual(res_ok.data["count"], 72)
        self.assertEqual(len(res_ok.data["field_types"]), 72)

        # Wrong legacy path must remain 404 (no fake alias masking broken tests)
        res_404 = self.client.get("/api/v1/field-types/")
        self.assertEqual(res_404.status_code, 404)

        # Health endpoint
        res_health = self.client.get("/api/v1/health/")
        self.assertEqual(res_health.status_code, 200)

        # Create, publish, submit, update (PATCH & POST), debug_logic, and export CSV/JSON/XLSX
        f_res = self.client.post(
            "/api/v1/forms/",
            {
                "title": "Contract Test Form",
                "schema": {
                    "fields": [
                        {"key": "qty", "type": "number", "label": "Qty", "required": True},
                        {"key": "price", "type": "number", "label": "Price", "required": True},
                        {"key": "total", "type": "calculated", "label": "Total", "formula": "qty * price"},
                        {"key": "note_field", "type": "short_text", "label": "Note"},
                    ]
                },
                "logic_rules": [
                    {
                        "name": "High Order",
                        "when": {"operator": "AND", "conditions": [{"field": "qty", "op": "gt", "value": "5"}]},
                        "then": [{"action": "require", "target": "note_field"}],
                    }
                ],
            },
            format="json",
        )
        self.assertEqual(f_res.status_code, 201)
        form_id = f_res.data["id"]
        slug = f_res.data["slug"]

        pub = self.client.post(f"/api/v1/forms/{form_id}/publish/", {}, format="json")
        self.assertEqual(pub.status_code, 200)

        # debug_logic returns computed_values & rule_traces (BUG-08)
        dbg = self.client.post(
            f"/api/v1/forms/{form_id}/debug_logic/",
            {"answers": {"qty": 10, "price": 25}},
            format="json",
        )
        self.assertEqual(dbg.status_code, 200)
        self.assertEqual(dbg.data["computed_values"]["total"], 250)
        self.assertEqual(len(dbg.data["rule_traces"]), 1)
        self.assertTrue(dbg.data["rule_traces"][0]["matched"])

        # Canonical public submit route
        sub = self.client.post(
            f"/api/v1/forms/public/{slug}/submit/",
            {"answers": {"qty": 2, "price": 50, "note_field": "ok"}},
            format="json",
        )
        self.assertEqual(sub.status_code, 201, sub.content)
        resp_id = sub.data["response"]["id"]

        # PATCH and POST on responses/<id>/update/ both work with metadata.note & statuses (BUG-06)
        upd_patch = self.client.patch(
            f"/api/v1/forms/{form_id}/responses/{resp_id}/update/",
            {"status": "reviewed", "metadata": {"note": "Verified via PATCH"}},
            format="json",
        )
        self.assertEqual(upd_patch.status_code, 200, upd_patch.content)
        self.assertEqual(upd_patch.data["status"], "reviewed")
        self.assertEqual(upd_patch.data["metadata"]["note"], "Verified via PATCH")

        upd_post = self.client.post(
            f"/api/v1/forms/{form_id}/responses/{resp_id}/update/",
            {"status": "approved", "note": "Approved via POST"},
            format="json",
        )
        self.assertEqual(upd_post.status_code, 200)
        self.assertEqual(upd_post.data["status"], "approved")
        self.assertEqual(upd_post.data["metadata"]["note"], "Approved via POST")

        # Export CSV / JSON / XLSX
        for fmt, expected_ct in [
            ("csv", "text/csv"),
            ("json", "application/json"),
            ("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
        ]:
            exp = self.client.get(f"/api/v1/forms/{form_id}/export_csv/?export_format={fmt}")
            self.assertEqual(exp.status_code, 200, f"Export failed for {fmt}")
            self.assertIn(expected_ct, exp["Content-Type"])

    def test_02_all_72_field_types_end_to_end_verification(self):
        """Verifies all 72 registered field types: schema, publish, upload, valid/invalid validation, DB storage, export."""
        self.assertEqual(len(FIELD_TYPES), 72)

        schema_fields = []
        for idx, ft in enumerate(FIELD_TYPES):
            ftype = ft["type"]
            fdef = {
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

        create_res = self.client.post(
            "/api/v1/forms/",
            {"title": "All 72 Fields Master Form", "schema": {"fields": schema_fields}},
            format="json",
        )
        self.assertEqual(create_res.status_code, 201, create_res.content)
        form_id = create_res.data["id"]
        slug = create_res.data["slug"]
        self.assertEqual(create_res.data["field_count"], 72)

        # Publish
        pub_res = self.client.post(f"/api/v1/forms/{form_id}/publish/", {}, format="json")
        self.assertEqual(pub_res.status_code, 200)

        # Public detail
        pub_get = self.client.get(f"/api/v1/forms/public/{slug}/")
        self.assertEqual(pub_get.status_code, 200)
        self.assertEqual(len(pub_get.data["schema"]["fields"]), 72)

        # 1. Negative test: empty submission must reject required fields
        empty_sub = self.client.post(f"/api/v1/forms/public/{slug}/submit/", {"answers": {}}, format="json")
        self.assertEqual(empty_sub.status_code, 400)
        self.assertIn("f_email", empty_sub.data["errors"])
        self.assertIn("f_file_upload", empty_sub.data["errors"])
        self.assertIn("f_document_upload", empty_sub.data["errors"])
        self.assertIn("f_consent_checkbox", empty_sub.data["errors"])
        self.assertIn("f_anti_spam", empty_sub.data["errors"])

        # 2. Negative test: invalid formats rejected
        bad_sub = self.client.post(
            f"/api/v1/forms/public/{slug}/submit/",
            {
                "answers": {
                    "f_email": "bad-email",
                    "f_url": "not-a-url",
                    "f_phone": "123",
                    "f_date": "12/09/2026",
                    "f_time": "99",
                    "f_date_range": {"start": "2026-12-20", "end": "2026-12-10"},
                    "f_emoji_rating": 99,
                    "f_file_upload": "fake-text-not-a-file",
                }
            },
            format="json",
        )
        self.assertEqual(bad_sub.status_code, 400)
        for bad_key in ("f_email", "f_url", "f_phone", "f_date", "f_time", "f_date_range", "f_emoji_rating", "f_file_upload"):
            self.assertIn(bad_key, bad_sub.data["errors"], f"Expected validation error for {bad_key}")

        # 3. Real file uploads for all 6 upload types bound to session token
        session_tok = secrets.token_urlsafe(16)
        upload_types = ["file_upload", "multi_file_upload", "image_upload", "audio_recording", "video_upload", "document_upload"]
        uploaded_answers = {}
        for ut in upload_types:
            u_res = self.client.post(
                f"/api/v1/forms/public/{slug}/upload/",
                {
                    "field_key": f"f_{ut}",
                    "upload_session_token": session_tok,
                    "file": _make_sample_upload(ut),
                },
                format="multipart",
            )
            self.assertEqual(u_res.status_code, 201, f"Upload failed for {ut}: {u_res.content}")
            meta = {
                "file_id": u_res.data["file_id"],
                "original_name": u_res.data["original_name"],
                "mime_type": u_res.data["mime_type"],
                "size_bytes": u_res.data["size_bytes"],
                "upload_session_token": session_tok,
            }
            uploaded_answers[f"f_{ut}"] = [meta] if ut == "multi_file_upload" else meta

        # 4. Build valid answers for all input field types
        valid_answers = {
            "f_short_text": "Suman",
            "f_long_text": "Detailed paragraph response for Anvaya.",
            "f_rich_text": "<p>Safe <b>HTML</b></p><script>alert(1)</script>",
            "f_email": "respondent@anvaya.test",
            "f_phone": "+919876543210",
            "f_url": "https://anvaya.thesuman.in",
            "f_masked_code": "ANV-2026",
            "f_number": 10,
            "f_decimal": 12.5,
            "f_currency": 499.99,
            "f_percentage": 75,
            "f_quantity": 5,
            "f_single_choice": "Option A",
            "f_multiple_choice": ["Option A", "Option B"],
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
            "f_address": {"line1": "123 Main St", "city": "Mysuru", "postal_code": "570001"},
            "f_location_consent": {"lat": 12.2958, "lng": 76.6394},
            "f_date": "2026-12-09",
            "f_time": "14:30",
            "f_datetime": "2026-12-09T14:30",
            "f_date_range": {"start": "2026-12-09", "end": "2026-12-15"},
            "f_appointment": "Option A",
            "f_availability": ["Mon AM", "Wed PM"],
            "f_slider": 60,
            "f_rating": 4,
            "f_star_rating": 5,
            "f_emoji_rating": 5,
            "f_nps": 9,
            "f_opinion_scale": 6,
            "f_likert": "Option A",
            "f_matrix": {"Row 1": "Col 1"},
            "f_ranking": ["Option A", "Option B"],
            "f_drawing": "data:image/png;base64,iVBORw0KGgo=",
            "f_signature": "data:image/png;base64,iVBORw0KGgo=",
            "f_consent_checkbox": True,
            "f_terms_acceptance": True,
            "f_anti_spam": True,
            "f_custom_validation": "CUSTOM-OK",
            "f_hidden": "utm_source=test",
            "f_repeating_group": [{"item": "Item 1"}],
            "f_dynamic_collection": [{"name": "Entry 1"}],
            "f_relational_record": "rec-001",
            "f_payment_checkout": {"status": "sandbox_pending", "amount": 499},
            "f_quiz_question": "Yes",
            "f_scored_question": "Yes",
            **uploaded_answers,
        }

        sub_res = self.client.post(
            f"/api/v1/forms/public/{slug}/submit/",
            {"answers": valid_answers, "upload_session_token": session_tok, "completion_seconds": 45},
            format="json",
        )
        self.assertEqual(sub_res.status_code, 201, sub_res.content)
        resp_data = sub_res.data["response"]

        # Verify formula, unique_id, quiz_score, XSS sanitization, and 6 attached files
        self.assertEqual(resp_data["computed_values"]["f_calculated"], 15)
        self.assertEqual(resp_data["computed_values"]["f_formula"], 15)
        self.assertTrue(str(resp_data["answers"]["f_unique_id"]).startswith("ANV-"))
        self.assertEqual(resp_data["quiz_score"], 20.0)
        self.assertNotIn("<script>", resp_data["answers"]["f_rich_text"])
        self.assertEqual(len(resp_data["attachments"]), 6)

        # Verify response dashboard retrieval & CSV export
        r_list = self.client.get(f"/api/v1/forms/{form_id}/responses/")
        self.assertEqual(r_list.status_code, 200)
        self.assertEqual(len(r_list.data), 1)

        csv_res = self.client.get(f"/api/v1/forms/{form_id}/export_csv/")
        self.assertEqual(csv_res.status_code, 200)
        csv_text = csv_res.content.decode("utf-8")
        self.assertIn("f_unique_id", csv_text)
        self.assertIn("respondent@anvaya.test", csv_text)

        # Verify form duplication
        dup_res = self.client.post(f"/api/v1/forms/{form_id}/duplicate/", {}, format="json")
        self.assertEqual(dup_res.status_code, 201)
        self.assertEqual(dup_res.data["field_count"], 72)

    def test_03_all_24_module_endpoints_smoke_and_workflows_A_to_J(self):
        """Verifies all 24 user-facing modules and cross-module workflows A-J."""
        # --- Workflow A: Form -> Data Studio Mapping -> Flow Engine -> Insights ---
        t_res = self.client.post(
            "/api/v1/data/tables/",
            {
                "name": "Leads",
                "columns": [
                    {"key": "name", "label": "Name", "type": "text"},
                    {"key": "email", "label": "Email", "type": "email"},
                ],
            },
            format="json",
        )
        self.assertEqual(t_res.status_code, 201, t_res.content)
        table_id = t_res.data["id"]

        f_res = self.client.post(
            "/api/v1/forms/",
            {
                "title": "Lead Capture",
                "schema": {
                    "fields": [
                        {"key": "full_name", "type": "short_text", "label": "Name", "required": True},
                        {"key": "work_email", "type": "email", "label": "Email", "required": True},
                    ]
                },
            },
            format="json",
        )
        self.assertEqual(f_res.status_code, 201)
        form_id = f_res.data["id"]
        slug = f_res.data["slug"]
        self.client.post(f"/api/v1/forms/{form_id}/publish/", {}, format="json")

        map_res = self.client.post(
            "/api/v1/data/mappings/",
            {
                "form": form_id,
                "table": table_id,
                "field_mappings": [
                    {"form_field": "full_name", "table_column": "name", "transform": "trim"},
                    {"form_field": "work_email", "table_column": "email", "transform": "lower"},
                ],
            },
            format="json",
        )
        self.assertEqual(map_res.status_code, 201, map_res.content)

        wf_res = self.client.post(
            "/api/v1/flows/workflows/",
            {
                "name": "Lead Router",
                "status": "active",
                "trigger_type": "form_submitted",
                "trigger_config": {"form_id": form_id},
                "nodes": [
                    {"id": "n1", "type": "trigger", "label": "On Submit"},
                    {"id": "n2", "type": "log", "label": "Log Lead", "config": {"message": "Lead received"}},
                ],
                "edges": [{"source": "n1", "target": "n2"}],
            },
            format="json",
        )
        self.assertEqual(wf_res.status_code, 201, wf_res.content)

        sub = self.client.post(
            f"/api/v1/forms/public/{slug}/submit/",
            {"answers": {"full_name": "Aarav", "work_email": "aarav@company.test"}},
            format="json",
        )
        self.assertEqual(sub.status_code, 201)

        # Verify Data Studio record created by mapping
        recs = self.client.get(f"/api/v1/data/tables/{table_id}/records/")
        self.assertEqual(recs.status_code, 200)
        rec_list = recs.data if isinstance(recs.data, list) else recs.data.get("results", [])
        self.assertGreaterEqual(len(rec_list), 1)
        self.assertEqual(rec_list[0]["data"]["email"], "aarav@company.test")

        # Verify Insights & Overview
        ov = self.client.get("/api/v1/forms/insights/overview/")
        self.assertEqual(ov.status_code, 200)
        self.assertGreaterEqual(ov.data["total_responses"], 1)
        self.assertGreaterEqual(ov.data["data_records"], 1)

        ins = self.client.get("/api/v1/forms/insights/report/")
        self.assertEqual(ins.status_code, 200)

        # --- Workflow B: AI Intelligence & Voice Forms ---
        ai_gen = self.client.post(
            "/api/v1/ai/generate-form/",
            {"prompt": "Create a 3-field event registration form with name, email, and feedback"},
            format="json",
        )
        self.assertEqual(ai_gen.status_code, 200, ai_gen.content)
        self.assertTrue(ai_gen.data.get("requires_creator_approval"))
        self.assertGreaterEqual(len(ai_gen.data["proposal"]["fields"]), 3)

        voice_res = self.client.post(
            "/api/v1/ai/voice/extract/",
            {"transcript": "My name is Priya and my email is priya@anvaya.test", "form_id": form_id},
            format="json",
        )
        self.assertEqual(voice_res.status_code, 200, voice_res.content)

        # --- Workflow C: Simulation Lab & Digital Twin isolation ---
        before_count = FormResponse.objects.filter(form_id=form_id, is_simulation=False).count()
        sim = self.client.post(
            f"/api/v1/forms/{form_id}/simulate/",
            {"synthetic_count": 10, "seed": 42},
            format="json",
        )
        self.assertEqual(sim.status_code, 201)
        after_count = FormResponse.objects.filter(form_id=form_id, is_simulation=False).count()
        self.assertEqual(before_count, after_count, "Simulation must not pollute real responses")

        twin = self.client.post(
            f"/api/v1/forms/{form_id}/digital_twin_compare/",
            {"synthetic_count": 10, "seed": 42},
            format="json",
        )
        self.assertEqual(twin.status_code, 200)

        # --- Workflow D: Versions & Experiments ---
        v_res = self.client.post(
            f"/api/v1/forms/{form_id}/versions/",
            {"branch_name": "feature-v2", "commit_message": "Branch snapshot"},
            format="json",
        )
        self.assertEqual(v_res.status_code, 201)
        versions = self.client.get(f"/api/v1/forms/{form_id}/versions/").data
        self.assertGreaterEqual(len(versions), 2)
        rb = self.client.post(
            f"/api/v1/forms/{form_id}/rollback/",
            {"version_id": versions[-1]["id"]},
            format="json",
        )
        self.assertEqual(rb.status_code, 200)

        exp = self.client.post(
            f"/api/v1/forms/{form_id}/experiments/",
            {"name": "Hero Layout Test", "traffic_split_percent": 50},
            format="json",
        )
        self.assertEqual(exp.status_code, 201)
        exp_id = exp.data["id"]
        self.assertEqual(
            self.client.post(f"/api/v1/forms/{form_id}/experiments/{exp_id}/action/", {"action": "start"}, format="json").status_code,
            200,
        )
        self.assertEqual(
            self.client.get(f"/api/v1/forms/{form_id}/experiments/{exp_id}/analytics/").status_code,
            200,
        )

        # --- Workflow E, F, G: Ecosystem Modules (Apps, Blueprints, Agents, Docs, Files, Marketplace, Network) ---
        for path in [
            "/api/v1/ecosystem/applications/",
            "/api/v1/ecosystem/blueprints/",
            "/api/v1/ai/agents/",
            "/api/v1/ai/agents/observability/",
            "/api/v1/ecosystem/documents/",
            "/api/v1/ecosystem/files/",
            "/api/v1/ecosystem/marketplace/",
            "/api/v1/ecosystem/network/",
        ]:
            r = self.client.get(path)
            self.assertEqual(r.status_code, 200, f"GET {path} failed: {r.status_code}")

        # Verify collection-level AI Agents observability & scoped execution (BUG-12, BUG-13)
        ag = self.client.post(
            "/api/v1/ai/agents/",
            {
                "name": "Lead Qualifier",
                "instructions": "Summarize incoming leads",
                "allowed_scopes": ["read_responses", "summarize", "draft_replies"],
                "require_human_approval": True,
            },
            format="json",
        )
        self.assertEqual(ag.status_code, 201)
        ag_id = ag.data["id"]
        ag_exec = self.client.post(
            f"/api/v1/ai/agents/{ag_id}/execute/",
            {"task": "summarize", "input_text": "Enterprise inquiry for 50 seats", "sandbox": True},
            format="json",
        )
        self.assertEqual(ag_exec.status_code, 200)
        self.assertGreaterEqual(len(ag_exec.data["steps"]), 2)
        obs = self.client.get("/api/v1/ai/agents/observability/")
        self.assertEqual(obs.status_code, 200)
        self.assertEqual(obs.data["active_agents"], 1)

        # --- Workflow H, I, J: Workspace Modules (Developers, Team, Agency, Domains, Privacy, Billing, Settings) ---
        for path in [
            "/api/v1/ecosystem/api-keys/",
            "/api/v1/ecosystem/webhooks/",
            f"/api/v1/auth/workspaces/{self.ws_id}/members/",
            "/api/v1/auth/agency/clients/",
            "/api/v1/ecosystem/domains/",
            "/api/v1/ecosystem/privacy/",
            "/api/v1/billing/plans/",
            "/api/v1/billing/subscription/",
            "/api/v1/auth/sessions/",
            "/api/v1/auth/security-activity/",
        ]:
            r = self.client.get(path)
            self.assertEqual(r.status_code, 200, f"GET {path} failed: {r.status_code}")

    def test_04_security_regressions_isolation_rbac_and_uploads(self):
        """Verifies cross-workspace isolation, RBAC enforcement, private upload binding, and webhook SSRF/HMAC."""
        # Create a form in Workspace A
        f_res = self.client.post(
            "/api/v1/forms/",
            {
                "title": "Secret Form A",
                "schema": {"fields": [{"key": "doc", "type": "document_upload", "label": "Doc", "required": True}]},
            },
            format="json",
        )
        self.assertEqual(f_res.status_code, 201)
        form_a_id = f_res.data["id"]
        slug_a = f_res.data["slug"]
        self.client.post(f"/api/v1/forms/{form_a_id}/publish/", {}, format="json")

        # Register User B in Workspace B
        client_b = APIClient()
        res_b = client_b.post(
            "/api/v1/auth/register/",
            {
                "email": f"userb_{secrets.token_hex(4)}@anvaya.test",
                "password": _rand_pw(),
                "full_name": "User B",
                "workspace_name": "Workspace B",
            },
            format="json",
        )
        self.assertEqual(res_b.status_code, 201)
        client_b.credentials(
            HTTP_AUTHORIZATION=f"Bearer {res_b.data['tokens']['access']}",
            HTTP_X_WORKSPACE_ID=str(res_b.data["workspaces"][0]["id"]),
        )

        # Cross-workspace read/modify must be blocked (404)
        self.assertEqual(client_b.get(f"/api/v1/forms/{form_a_id}/").status_code, 404)
        self.assertEqual(client_b.patch(f"/api/v1/forms/{form_a_id}/", {"title": "Hacked"}, format="json").status_code, 404)

        # Upload session token mismatch must be rejected on submit
        tok_1 = secrets.token_urlsafe(12)
        tok_2 = secrets.token_urlsafe(12)
        up = self.client.post(
            f"/api/v1/forms/public/{slug_a}/upload/",
            {"field_key": "doc", "upload_session_token": tok_1, "file": _make_sample_upload("document_upload")},
            format="multipart",
        )
        self.assertEqual(up.status_code, 201)
        bad_submit = self.client.post(
            f"/api/v1/forms/public/{slug_a}/submit/",
            {
                "answers": {"doc": {"file_id": up.data["file_id"], "original_name": "contract.pdf", "upload_session_token": tok_2}},
                "upload_session_token": tok_2,
            },
            format="json",
        )
        self.assertEqual(bad_submit.status_code, 400)

        # Executable upload extension (.exe / .sh / .svg) must be rejected
        exe_up = self.client.post(
            f"/api/v1/forms/public/{slug_a}/upload/",
            {"field_key": "doc", "file": SimpleUploadedFile("bad.exe", b"MZ", content_type="application/octet-stream")},
            format="multipart",
        )
        self.assertEqual(exe_up.status_code, 400)

        # Viewer role cannot create forms in Workspace A
        viewer_email = f"viewer_{secrets.token_hex(4)}@anvaya.test"
        viewer = User.objects.create_user(email=viewer_email, password=_rand_pw(), full_name="Viewer")
        WorkspaceMembership.objects.create(user=viewer, workspace=self.workspace, role="viewer")
        client_v = APIClient()
        client_v.force_authenticate(user=viewer)
        client_v.credentials(HTTP_X_WORKSPACE_ID=str(self.ws_id))
        v_create = client_v.post("/api/v1/forms/", {"title": "Unauthorized Form", "schema": {"fields": []}}, format="json")
        self.assertEqual(v_create.status_code, 403)

        # Webhook SSRF check: loopback/localhost URL must be blocked
        ssrf = self.client.post(
            "/api/v1/ecosystem/webhooks/",
            {"name": "Bad Hook", "target_url": "http://localhost:8000/internal", "events": ["form.submitted"]},
            format="json",
        )
        self.assertEqual(ssrf.status_code, 400)

        # SampattuPay webhook tampering check: invalid signature rejected
        bad_wh = self.client.post(
            "/api/v1/billing/webhooks/sampattupay/",
            {"order_id": "ORD-FAKE", "status": "success", "amount_inr": 1},
            format="json",
            HTTP_X_SAMPATTUPAY_SIGNATURE="invalid-sig",
        )
        self.assertIn(bad_wh.status_code, (400, 401, 403, 503))
