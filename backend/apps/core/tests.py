"""Comprehensive Automated Verification Test Suite for ANVAYA (अन्वय)."""
import hashlib
import hmac
import json
import os
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.expressions import safe_eval_formula
from apps.data_studio.models import DataLineageEvent, DataRecord
from apps.forms_studio.models import FormResponse


class AnvayaFullPlatformTestSuite(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_anvaya")

    def setUp(self):
        self.client = APIClient()
        # Register User A
        res_a = self.client.post(
            "/api/v1/auth/register/",
            {"email": "alice@example.com", "password": "StrongPassword123!", "full_name": "Alice Rao"},
            format="json",
        )
        self.assertEqual(res_a.status_code, 201)
        self.token_a = res_a.data["tokens"]["access"]
        self.ws_a = res_a.data["workspaces"][0]["id"]

        # Register User B (separate tenant)
        res_b = self.client.post(
            "/api/v1/auth/register/",
            {"email": "bob@example.com", "password": "StrongPassword123!", "full_name": "Bob Nair"},
            format="json",
        )
        self.assertEqual(res_b.status_code, 201)
        self.token_b = res_b.data["tokens"]["access"]
        self.ws_b = res_b.data["workspaces"][0]["id"]

        # Super Admin
        self.superadmin = User.objects.create_superuser("admin@anvaya.local", "SuperAdminPass123!", full_name="Platform Owner")
        res_adm = self.client.post(
            "/api/v1/auth/login/",
            {"email": "admin@anvaya.local", "password": "SuperAdminPass123!"},
            format="json",
        )
        self.token_admin = res_adm.data["tokens"]["access"]

    def _auth(self, token, ws_id=None):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        if ws_id:
            self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}", HTTP_X_WORKSPACE_ID=str(ws_id))

    def test_01_health_capabilities_and_field_registry(self):
        r1 = self.client.get("/api/v1/health/")
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.data["status"], "healthy")

        r2 = self.client.get("/api/v1/capabilities/")
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.data["database"]["engine"], "sqlite")
        self.assertFalse(r2.data["capabilities"]["realtime_websockets"]["available"])

        r3 = self.client.get("/api/v1/forms/field-types/")
        self.assertEqual(r3.status_code, 200)
        self.assertGreaterEqual(r3.data["count"], 60)

    def test_02_safe_expression_evaluator_blocks_code_execution(self):
        self.assertEqual(safe_eval_formula("quantity * unit_price + 50", {"quantity": 4, "unit_price": 250}), 1050.0)
        with self.assertRaises(ValueError):
            safe_eval_formula("__import__('os').system('echo hacked')", {})

    def test_03_form_lifecycle_logic_calculations_versions_simulation_and_isolation(self):
        self._auth(self.token_a, self.ws_a)
        # Create form with conditional GST rule and calculated total
        create_res = self.client.post(
            "/api/v1/forms/",
            {
                "title": "Enterprise Order Form",
                "experience_mode": "classic",
                "schema": {
                    "fields": [
                        {"key": "customer", "type": "short_text", "label": "Customer", "required": True},
                        {"key": "business_type", "type": "single_choice", "label": "Type", "required": True, "options": ["Individual", "Registered Business"]},
                        {"key": "gstin", "type": "short_text", "label": "GSTIN", "required": False},
                        {"key": "qty", "type": "quantity", "label": "Qty", "required": True, "min": 1},
                        {"key": "price", "type": "currency", "label": "Unit Price", "required": True, "min": 1},
                        {"key": "total", "type": "calculated", "label": "Total", "formula": "qty * price"},
                    ]
                },
                "logic_rules": [
                    {
                        "name": "Require GST for business",
                        "when": {"operator": "AND", "conditions": [{"field": "business_type", "op": "eq", "value": "Registered Business"}]},
                        "then": [{"action": "show", "target": "gstin"}, {"action": "require", "target": "gstin"}],
                    }
                ],
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, 201)
        form_id = create_res.data["id"]
        slug = create_res.data["slug"]

        # Cross-tenant isolation check: Bob MUST NOT see Alice's form
        self._auth(self.token_b, self.ws_b)
        iso_res = self.client.get(f"/api/v1/forms/{form_id}/")
        self.assertEqual(iso_res.status_code, 404)

        # Back to Alice: Publish form
        self._auth(self.token_a, self.ws_a)
        pub = self.client.post(f"/api/v1/forms/{form_id}/publish/", {"tag_name": "v1.0"}, format="json")
        self.assertEqual(pub.status_code, 200)
        self.assertEqual(pub.data["form"]["status"], "published")

        # Create Data Studio Table + Mapping to verify end-to-end form->table lineage
        t_res = self.client.post(
            "/api/v1/data/tables/",
            {"name": "Orders", "columns": [{"key": "customer", "label": "Customer", "type": "text"}, {"key": "total", "label": "Total", "type": "number"}]},
            format="json",
        )
        self.assertEqual(t_res.status_code, 201)
        table_id = t_res.data["id"]
        m_res = self.client.post(
            "/api/v1/data/mappings/",
            {
                "form": form_id,
                "table": table_id,
                "field_mappings": [
                    {"form_field": "customer", "table_column": "customer", "transform": "trim"},
                    {"form_field": "total", "table_column": "total", "transform": "none"},
                ],
            },
            format="json",
        )
        self.assertEqual(m_res.status_code, 201)

        # Impact Analysis on 'qty' should detect formula dependency
        imp = self.client.post(f"/api/v1/forms/{form_id}/impact_analysis/", {"field_key": "qty"}, format="json")
        self.assertEqual(imp.status_code, 200)
        self.assertFalse(imp.data["safe_to_delete"])
        self.assertGreaterEqual(len(imp.data["affected_formulas"]), 1)

        # Simulation Lab (must NOT pollute real responses)
        sim = self.client.post(f"/api/v1/forms/{form_id}/simulate/", {"synthetic_count": 15}, format="json")
        self.assertEqual(sim.status_code, 201)
        self.assertEqual(FormResponse.objects.filter(form_id=form_id, is_simulation=False).count(), 0)

        # Public submission: conditional required check (Registered Business without GSTIN should fail)
        self.client.credentials()
        bad_sub = self.client.post(
            f"/api/v1/forms/public/{slug}/submit/",
            {"answers": {"customer": "Acme Corp", "business_type": "Registered Business", "qty": 3, "price": 500}},
            format="json",
        )
        self.assertEqual(bad_sub.status_code, 400)
        self.assertIn("gstin", bad_sub.data["errors"])

        # Valid public submission
        good_sub = self.client.post(
            f"/api/v1/forms/public/{slug}/submit/",
            {
                "idempotency_key": "sub-order-001",
                "answers": {"customer": "Acme Corp", "business_type": "Registered Business", "gstin": "29ABCDE1234F1Z5", "qty": 3, "price": 500},
                "completion_seconds": 18,
            },
            format="json",
        )
        self.assertEqual(good_sub.status_code, 201)
        self.assertEqual(good_sub.data["response"]["computed_values"]["total"], 1500.0)

        # Verify Data Studio record & Lineage were automatically created
        self.assertEqual(DataRecord.objects.filter(table_id=table_id).count(), 1)
        self.assertEqual(DataLineageEvent.objects.filter(source_type="form", source_id=str(form_id)).count(), 1)

        # Offline Sync Idempotency check
        sync_res = self.client.post(
            f"/api/v1/forms/public/{slug}/offline-sync/",
            {
                "submissions": [
                    {"idempotency_key": "sub-order-001", "answers": {"customer": "Acme Corp", "business_type": "Individual", "qty": 1, "price": 100}},
                    {"idempotency_key": "sub-order-002", "answers": {"customer": "Offline User", "business_type": "Individual", "qty": 2, "price": 300}},
                ]
            },
            format="json",
        )
        self.assertEqual(sync_res.status_code, 200)
        self.assertEqual(sync_res.data["synced_count"], 2)
        self.assertEqual(FormResponse.objects.filter(form_id=form_id, is_simulation=False).count(), 2)

    def test_04_workflow_engine_cycle_detection_dry_run_and_approvals(self):
        self._auth(self.token_a, self.ws_a)
        # Reject cyclic workflow
        cyc = self.client.post(
            "/api/v1/flows/workflows/",
            {
                "name": "Cyclic Bad Flow",
                "nodes": [{"id": "n1", "type": "trigger"}, {"id": "n2", "type": "transform"}],
                "edges": [{"source": "n1", "target": "n2"}, {"source": "n2", "target": "n1"}],
            },
            format="json",
        )
        self.assertEqual(cyc.status_code, 400)

        # Create valid approval workflow
        wf_res = self.client.post(
            "/api/v1/flows/workflows/",
            {
                "name": "Order Approval Flow",
                "status": "active",
                "nodes": [
                    {"id": "n1", "type": "trigger", "data": {"label": "Form Trigger"}},
                    {"id": "n2", "type": "approval", "data": {"label": "Manager Approval", "title": "Approve Order"}},
                ],
                "edges": [{"source": "n1", "target": "n2"}],
            },
            format="json",
        )
        self.assertEqual(wf_res.status_code, 201)
        wf_id = wf_res.data["id"]

        # Dry run completes without creating approval task
        dry = self.client.post(f"/api/v1/flows/workflows/{wf_id}/execute/", {"is_dry_run": True, "payload": {"amount": 500}}, format="json")
        self.assertEqual(dry.status_code, 201)
        self.assertEqual(dry.data["status"], "completed")

        # Live run pauses at awaiting_approval
        live = self.client.post(f"/api/v1/flows/workflows/{wf_id}/execute/", {"is_dry_run": False, "payload": {"amount": 500}}, format="json")
        self.assertEqual(live.status_code, 201)
        self.assertEqual(live.data["status"], "awaiting_approval")

    def test_05_ai_byok_encryption_generator_and_grounded_analyst(self):
        self._auth(self.token_a, self.ws_a)
        byok = self.client.post(
            "/api/v1/ai/byok/",
            {"provider": "gemini", "preferred_model": "gemini-2.5-flash", "api_key": "test-secret-key-987654321"},
            format="json",
        )
        self.assertEqual(byok.status_code, 201)
        # Never return plaintext secret to browser
        self.assertNotIn("test-secret-key-987654321", json.dumps(byok.data))
        self.assertIn("••••", byok.data["key_mask"])

        gen = self.client.post("/api/v1/ai/generate-form/", {"prompt": "Build a B2B order form with GST and total cost"}, format="json")
        self.assertEqual(gen.status_code, 200)
        self.assertTrue(gen.data["requires_creator_approval"])
        self.assertGreaterEqual(len(gen.data["proposal"]["fields"]), 4)

        analyst = self.client.post("/api/v1/ai/analyst/", {"question": "Summarize my workspace forms"}, format="json")
        self.assertEqual(analyst.status_code, 200)
        self.assertIn("verified_calculations", analyst.data)

    def test_06_sampattupay_hmac_verification_and_subscription_activation(self):
        self._auth(self.token_a, self.ws_a)
        checkout = self.client.post("/api/v1/billing/checkout/", {"plan_code": "pro"}, format="json")
        self.assertEqual(checkout.status_code, 201)
        order_id = checkout.data["transaction"]["gateway_order_id"]

        os.environ["SAMPATTUPAY_WEBHOOK_SECRET"] = "test_sampattupay_hmac_secret"
        payload = json.dumps({"order_id": order_id, "payment_id": "SP_PAY_123", "status": "paid"}).encode("utf-8")

        # Forged signature must be rejected (403)
        self.client.credentials()
        forged = self.client.post(
            "/api/v1/billing/webhooks/sampattupay/",
            data=payload,
            content_type="application/json",
            HTTP_X_SAMPATTUPAY_SIGNATURE="forged_sig",
        )
        self.assertEqual(forged.status_code, 403)

        # Valid HMAC signature activates subscription
        valid_sig = hmac.new(b"test_sampattupay_hmac_secret", payload, hashlib.sha256).hexdigest()
        ok = self.client.post(
            "/api/v1/billing/webhooks/sampattupay/",
            data=payload,
            content_type="application/json",
            HTTP_X_SAMPATTUPAY_SIGNATURE=valid_sig,
        )
        self.assertEqual(ok.status_code, 200)
        self.assertIn("INV-ANV-", ok.data["invoice_number"])

        self._auth(self.token_a, self.ws_a)
        sub = self.client.get("/api/v1/billing/subscription/")
        self.assertEqual(sub.data["entitlements"]["plan_code"], "pro")

    def test_07_file_upload_security_and_superadmin_db_backup(self):
        self._auth(self.token_a, self.ws_a)
        bad_file = SimpleUploadedFile("malware.exe", b"MZ\x90\x00", content_type="application/x-msdownload")
        res = self.client.post("/api/v1/ecosystem/files/", {"file": bad_file})
        self.assertEqual(res.status_code, 400)

        # Ordinary user blocked from Super Admin console
        sa_denied = self.client.get("/api/v1/superadmin/overview/")
        self.assertEqual(sa_denied.status_code, 403)

        # Super Admin allowed
        self._auth(self.token_admin)
        sa_ok = self.client.get("/api/v1/superadmin/overview/")
        self.assertEqual(sa_ok.status_code, 200)
        self.assertGreaterEqual(sa_ok.data["metrics"]["total_users"], 3)

        # Database backup requires reauthentication
        no_pw = self.client.post("/api/v1/superadmin/database/backup/", {}, format="json")
        self.assertEqual(no_pw.status_code, 403)

    def test_08_public_form_file_upload_quota_authorization_and_72_fields(self):
        from apps.accounts.models import Workspace
        from apps.ecosystem.models import WorkspaceFile
        from apps.forms_studio.engine import validate_form_schema
        from apps.forms_studio.field_types import FIELD_TYPES

        # 1. Verify all 72 registered field types pass schema validation
        all_fields_schema = {"fields": [{"key": f"f_{i}", "type": ft["type"], "label": ft["label"]} for i, ft in enumerate(FIELD_TYPES)]}
        self.assertEqual(len(FIELD_TYPES), 72)
        self.assertEqual(validate_form_schema(all_fields_schema), [])

        # 2. Alice creates & publishes a form with File Upload & Document Upload
        self._auth(self.token_a, self.ws_a)
        created = self.client.post(
            "/api/v1/forms/",
            {
                "title": "Vendor Document Intake",
                "schema": {
                    "fields": [
                        {"key": "vendor_name", "type": "short_text", "label": "Vendor Name", "required": True},
                        {"key": "compliance_pdf", "type": "document_upload", "label": "Compliance PDF", "required": True, "allowed_types": ".pdf", "max_size_mb": 1},
                        {"key": "supporting_file", "type": "file_upload", "label": "Supporting File", "required": False, "max_size_mb": 2},
                    ]
                },
                "theme": {"accent": "#059669", "radius": "0.75rem"},
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        form_id = created.data["id"]
        slug = created.data["slug"]
        pub = self.client.post(f"/api/v1/forms/{form_id}/publish/", {}, format="json")
        self.assertEqual(pub.status_code, 200)

        # 3. Public upload rejects executable & wrong extension
        self.client.credentials()
        exe = SimpleUploadedFile("bad.exe", b"MZ\x90", content_type="application/x-msdownload")
        r_exe = self.client.post(f"/api/v1/forms/public/{slug}/upload/", {"file": exe, "field_key": "compliance_pdf"})
        self.assertEqual(r_exe.status_code, 400)

        txt = SimpleUploadedFile("notes.txt", b"hello", content_type="text/plain")
        r_wrong_ext = self.client.post(f"/api/v1/forms/public/{slug}/upload/", {"file": txt, "field_key": "compliance_pdf"})
        self.assertEqual(r_wrong_ext.status_code, 400)

        # 4. Public upload rejects oversized file (> 1 MB configured on field)
        big_pdf = SimpleUploadedFile("huge.pdf", b"%PDF-1.4\n" + (b"0" * (1024 * 1024 + 100)), content_type="application/pdf")
        r_big = self.client.post(f"/api/v1/forms/public/{slug}/upload/", {"file": big_pdf, "field_key": "compliance_pdf"})
        self.assertEqual(r_big.status_code, 413)

        # 5. Valid PDF upload returns metadata WITHOUT exposing any public file URL
        good_pdf = SimpleUploadedFile("iso27001.pdf", b"%PDF-1.4\n%ValidTestContent", content_type="application/pdf")
        r_ok = self.client.post(f"/api/v1/forms/public/{slug}/upload/", {"file": good_pdf, "field_key": "compliance_pdf"})
        self.assertEqual(r_ok.status_code, 201)
        self.assertIn("file_id", r_ok.data)
        self.assertNotIn("url", r_ok.data)
        self.assertNotIn("file", r_ok.data)
        file_id = r_ok.data["file_id"]

        # 6. Plain-text string for document_upload must be rejected on submit
        r_plain = self.client.post(
            f"/api/v1/forms/public/{slug}/submit/",
            {"answers": {"vendor_name": "Kaveri Labs", "compliance_pdf": "fake-filename.pdf"}},
            format="json",
        )
        self.assertEqual(r_plain.status_code, 400)
        self.assertIn("compliance_pdf", r_plain.data["errors"])

        # 7. Real uploaded file metadata succeeds & links WorkspaceFile -> FormResponse
        r_sub = self.client.post(
            f"/api/v1/forms/public/{slug}/submit/",
            {"answers": {"vendor_name": "Kaveri Labs", "compliance_pdf": r_ok.data}},
            format="json",
        )
        self.assertEqual(r_sub.status_code, 201)
        resp_id = r_sub.data["response"]["id"]
        wf = WorkspaceFile.objects.get(id=file_id)
        self.assertEqual(str(wf.response_id), resp_id)
        self.assertTrue(wf.is_private)

        # 8. Unauthenticated download -> 401; Cross-tenant Bob -> 404; Authorized Alice -> 200
        self.client.credentials()
        self.assertEqual(self.client.get(f"/api/v1/forms/{form_id}/files/{file_id}/download/").status_code, 401)

        self._auth(self.token_b, self.ws_b)
        self.assertEqual(self.client.get(f"/api/v1/forms/{form_id}/files/{file_id}/download/").status_code, 404)

        self._auth(self.token_a, self.ws_a)
        dl = self.client.get(f"/api/v1/forms/{form_id}/files/{file_id}/download/")
        self.assertEqual(dl.status_code, 200)
        self.assertIn("attachment", dl["Content-Disposition"])
        dl.close()

        # 9. Workspace storage quota enforcement blocks upload when full
        Workspace.objects.filter(id=self.ws_a).update(storage_used_bytes=200 * 1024 * 1024)
        self.client.credentials()
        another_pdf = SimpleUploadedFile("extra.pdf", b"%PDF-1.4\nExtra", content_type="application/pdf")
        r_quota = self.client.post(f"/api/v1/forms/public/{slug}/upload/", {"file": another_pdf, "field_key": "compliance_pdf"})
        self.assertEqual(r_quota.status_code, 413)

    def test_09_upload_session_binding_reuse_media_blocking_cleanup_and_rbac(self):
        from datetime import timedelta
        from django.utils import timezone
        from apps.accounts.models import Workspace, WorkspaceMembership
        from apps.ecosystem.models import WorkspaceFile
        from apps.ecosystem.services import cleanup_abandoned_uploads

        # 1. Alice creates & publishes a form with 2 upload fields
        self._auth(self.token_a, self.ws_a)
        created = self.client.post(
            "/api/v1/forms/",
            {
                "title": "Security Binding Intake",
                "schema": {
                    "fields": [
                        {"key": "primary_doc", "type": "document_upload", "label": "Primary PDF", "required": True, "allowed_types": ".pdf"},
                        {"key": "secondary_file", "type": "file_upload", "label": "Secondary File", "required": False},
                    ]
                },
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        form_id = created.data["id"]
        slug = created.data["slug"]
        self.assertEqual(self.client.post(f"/api/v1/forms/{form_id}/publish/", {}, format="json").status_code, 200)

        # 2. Public respondent uploads primary_doc & secondary_file
        self.client.credentials()
        up1 = self.client.post(
            f"/api/v1/forms/public/{slug}/upload/",
            {"file": SimpleUploadedFile("doc1.pdf", b"%PDF-1.4\nDoc1", content_type="application/pdf"), "field_key": "primary_doc"},
        )
        self.assertEqual(up1.status_code, 201)
        self.assertIn("upload_session_token", up1.data)

        up2 = self.client.post(
            f"/api/v1/forms/public/{slug}/upload/",
            {"file": SimpleUploadedFile("sec.pdf", b"%PDF-1.4\nSec", content_type="application/pdf"), "field_key": "secondary_file"},
        )
        self.assertEqual(up2.status_code, 201)

        # 3. Direct public /media/ URL access MUST return 404
        wf1 = WorkspaceFile.objects.get(id=up1.data["file_id"])
        self.assertEqual(self.client.get(f"/media/{wf1.file.name}").status_code, 404)

        # 4. Submitting with a forged upload_session_token MUST be rejected (400)
        forged_meta = {**up1.data, "upload_session_token": "forged-token-123"}
        r_forged = self.client.post(
            f"/api/v1/forms/public/{slug}/submit/",
            {"answers": {"primary_doc": forged_meta}},
            format="json",
        )
        self.assertEqual(r_forged.status_code, 400)

        # 5. Cross-field hijacking (attaching secondary_file's file_id into primary_doc) MUST be rejected (400)
        r_cross_field = self.client.post(
            f"/api/v1/forms/public/{slug}/submit/",
            {"answers": {"primary_doc": up2.data}},
            format="json",
        )
        self.assertEqual(r_cross_field.status_code, 400)

        # 6. Legitimate submission succeeds and binds wf1 to the response
        r_ok = self.client.post(
            f"/api/v1/forms/public/{slug}/submit/",
            {"answers": {"primary_doc": up1.data}},
            format="json",
        )
        self.assertEqual(r_ok.status_code, 201)

        # 7. Reusing an already-submitted file_id on a second submission MUST be rejected (400)
        r_reuse = self.client.post(
            f"/api/v1/forms/public/{slug}/submit/",
            {"answers": {"primary_doc": up1.data}},
            format="json",
        )
        self.assertEqual(r_reuse.status_code, 400)

        # 8. Abandoned upload cleanup removes old unattached up2, keeps attached up1, and reclaims quota
        WorkspaceFile.objects.filter(id=up2.data["file_id"]).update(created_at=timezone.now() - timedelta(hours=30))
        ws_before = Workspace.objects.get(id=self.ws_a).storage_used_bytes
        clean_res = cleanup_abandoned_uploads(max_age_hours=24, workspace=Workspace.objects.get(id=self.ws_a))
        self.assertEqual(clean_res["deleted_files"], 1)
        self.assertFalse(WorkspaceFile.objects.filter(id=up2.data["file_id"]).exists())
        self.assertTrue(WorkspaceFile.objects.filter(id=up1.data["file_id"]).exists())
        ws_after = Workspace.objects.get(id=self.ws_a).storage_used_bytes
        self.assertLess(ws_after, ws_before)

        # 9. RBAC enforcement: Viewer role in Alice's workspace cannot create/publish forms or API keys
        bob_user = User.objects.get(email="bob@example.com")
        WorkspaceMembership.objects.create(workspace_id=self.ws_a, user=bob_user, role="viewer")
        self._auth(self.token_b, self.ws_a)
        self.assertEqual(self.client.post("/api/v1/forms/", {"title": "Unauthorized Form"}, format="json").status_code, 403)
        self.assertEqual(self.client.post(f"/api/v1/forms/{form_id}/publish/", {}, format="json").status_code, 403)
        self.assertEqual(self.client.post("/api/v1/ecosystem/api-keys/", {"name": "Sneaky Key"}, format="json").status_code, 403)
        self.assertEqual(self.client.patch("/api/v1/ecosystem/privacy/", {"anonymize_ip_addresses": False}, format="json").status_code, 403)

    def test_10_phase2_network_simulation_versions_and_experiments(self):
        self._auth(self.token_a, self.ws_a)
        # 1. Create & publish form + linked DataTable for Network & Simulation
        f_res = self.client.post(
            "/api/v1/forms/",
            {
                "title": "Admission Application",
                "schema": {
                    "fields": [
                        {"key": "applicant", "type": "short_text", "label": "Applicant Name", "required": True},
                        {"key": "program", "type": "single_choice", "label": "Program", "required": True, "options": ["B.Tech", "MBA"]},
                        {"key": "fee", "type": "currency", "label": "Application Fee", "required": True, "min": 100},
                    ]
                },
            },
            format="json",
        )
        self.assertEqual(f_res.status_code, 201)
        form_id = f_res.data["id"]
        slug = f_res.data["slug"]
        self.assertEqual(self.client.post(f"/api/v1/forms/{form_id}/publish/", {"tag_name": "v1.0"}, format="json").status_code, 200)

        t_res = self.client.post(
            "/api/v1/data/tables/",
            {"name": "Admissions", "columns": [{"key": "applicant", "label": "Applicant", "type": "text"}]},
            format="json",
        )
        self.assertEqual(t_res.status_code, 201)
        table_id = t_res.data["id"]
        self.assertEqual(
            self.client.post(
                "/api/v1/data/mappings/",
                {"form": form_id, "table": table_id, "field_mappings": [{"form_field": "applicant", "table_column": "applicant"}]},
                format="json",
            ).status_code,
            201,
        )

        # 2. Anvaya Network: graph, health_issues, stats, impact-simulate, lineage
        net = self.client.get("/api/v1/ecosystem/network/")
        self.assertEqual(net.status_code, 200)
        self.assertIn("nodes", net.data)
        self.assertIn("edges", net.data)
        self.assertIn("health_issues", net.data)
        self.assertIn("stats", net.data)

        imp = self.client.post(
            "/api/v1/ecosystem/network/impact-simulate/",
            {"node_id": f"form-{form_id}", "change_type": "delete_field", "field_key": "applicant"},
            format="json",
        )
        self.assertEqual(imp.status_code, 200)
        self.assertIn("direct_impacts", imp.data)
        self.assertGreaterEqual(imp.data["affected_count"], 1)

        lin = self.client.get("/api/v1/ecosystem/network/lineage/")
        self.assertEqual(lin.status_code, 200)
        self.assertIn("lineage", lin.data)

        # 3. Simulation Lab: seeded run + custom scenario + Digital Twin + CSV/JSON export + zero DB pollution
        sim1 = self.client.post(
            f"/api/v1/forms/{form_id}/simulate/",
            {
                "synthetic_count": 10,
                "seed": 42,
                "custom_scenarios": [{"name": "MBA Rush", "answers": {"applicant": "Test", "program": "MBA", "fee": 500}}],
            },
            format="json",
        )
        self.assertEqual(sim1.status_code, 201)
        run_id = sim1.data["id"]
        self.assertEqual(FormResponse.objects.filter(form_id=form_id, is_simulation=False).count(), 0)

        twin = self.client.post(
            f"/api/v1/forms/{form_id}/digital_twin_compare/",
            {
                "proposed_schema": {
                    "fields": [
                        {"key": "applicant", "type": "short_text", "label": "Applicant Name", "required": True},
                        {"key": "program", "type": "single_choice", "label": "Program", "required": True, "options": ["B.Tech", "MBA"]},
                        {"key": "fee", "type": "currency", "label": "Application Fee", "required": True, "min": 100},
                        {"key": "scholarship", "type": "short_text", "label": "Scholarship Code", "required": False},
                    ]
                },
                "synthetic_count": 8,
                "seed": 42,
            },
            format="json",
        )
        self.assertEqual(twin.status_code, 200)
        self.assertIn("baseline", twin.data)
        self.assertIn("proposed", twin.data)

        exp_json = self.client.get(f"/api/v1/forms/{form_id}/simulations/{run_id}/export/?export_format=json")
        self.assertEqual(exp_json.status_code, 200)
        exp_csv = self.client.get(f"/api/v1/forms/{form_id}/simulations/{run_id}/export/?export_format=csv")
        self.assertEqual(exp_csv.status_code, 200)
        self.assertIn("text/csv", exp_csv["Content-Type"])

        # 4. Versions: branch creation, semantic diff, review/approve, safe rollback
        v_main = self.client.post(
            f"/api/v1/forms/{form_id}/versions/",
            {"branch_name": "main", "tag_name": "v1.1", "changelog": "Main baseline"},
            format="json",
        )
        self.assertEqual(v_main.status_code, 201)
        v_main_id = v_main.data["id"]

        self.client.patch(
            f"/api/v1/forms/{form_id}/",
            {
                "schema": {
                    "fields": [
                        {"key": "applicant", "type": "short_text", "label": "Full Legal Name", "required": True},
                        {"key": "program", "type": "single_choice", "label": "Program", "required": True, "options": ["B.Tech", "MBA", "M.Tech"]},
                        {"key": "fee", "type": "currency", "label": "Application Fee", "required": True, "min": 100},
                        {"key": "essay", "type": "long_text", "label": "Statement of Purpose", "required": False},
                    ]
                }
            },
            format="json",
        )
        v_feat = self.client.post(
            f"/api/v1/forms/{form_id}/versions/",
            {"branch_name": "feat/essay", "tag_name": "v1.2-rc1", "changelog": "Added essay field"},
            format="json",
        )
        self.assertEqual(v_feat.status_code, 201)
        v_feat_id = v_feat.data["id"]

        diff = self.client.post(
            f"/api/v1/forms/{form_id}/diff_versions/",
            {"from_version_id": v_main_id, "to_version_id": v_feat_id},
            format="json",
        )
        self.assertEqual(diff.status_code, 200)
        self.assertIn("fields_added", diff.data)
        self.assertIn("fields_modified", diff.data)

        rev = self.client.post(
            f"/api/v1/forms/{form_id}/versions/{v_feat_id}/review/",
            {"decision": "approved", "note": "Looks great"},
            format="json",
        )
        self.assertEqual(rev.status_code, 200)
        self.assertEqual(rev.data["approval_status"], "approved")

        rb = self.client.post(f"/api/v1/forms/{form_id}/rollback/", {"version_id": v_main_id}, format="json")
        self.assertEqual(rb.status_code, 200)
        self.assertIn("restored_version", rb.data)

        # 5. Experiments: create, start, deterministic public bucketing, preview exclusion, analytics, promote
        exp = self.client.post(
            f"/api/v1/forms/{form_id}/experiments/",
            {
                "name": "Header Copy Test",
                "hypothesis": "Shorter intro increases completions",
                "traffic_split_percent": 50,
                "variant_b_overrides": {"mode": "conversational"},
            },
            format="json",
        )
        self.assertEqual(exp.status_code, 201)
        exp_id = exp.data["id"]

        act_start = self.client.post(f"/api/v1/forms/{form_id}/experiments/{exp_id}/action/", {"action": "start"}, format="json")
        self.assertEqual(act_start.status_code, 200)
        self.assertEqual(act_start.data["status"], "running")

        self.client.credentials()
        p1 = self.client.get(f"/api/v1/forms/public/{slug}/?session_id=sess-abc-123")
        p2 = self.client.get(f"/api/v1/forms/public/{slug}/?session_id=sess-abc-123")
        self.assertEqual(p1.status_code, 200)
        self.assertEqual(p1.data.get("experiment_variant"), p2.data.get("experiment_variant"))
        p_prev = self.client.get(f"/api/v1/forms/public/{slug}/?session_id=sess-abc-123&preview=1")
        self.assertEqual(p_prev.data.get("experiment_variant"), "A")

        self._auth(self.token_a, self.ws_a)
        ana = self.client.get(f"/api/v1/forms/{form_id}/experiments/{exp_id}/analytics/")
        self.assertEqual(ana.status_code, 200)
        self.assertIn("variant_a", ana.data)
        self.assertFalse(ana.data.get("sample_size_sufficient"))

        act_prom = self.client.post(
            f"/api/v1/forms/{form_id}/experiments/{exp_id}/action/",
            {"action": "promote"},
            format="json",
        )
        self.assertEqual(act_prom.status_code, 200)
        self.assertEqual(act_prom.data["experiment"]["status"], "completed")

    def test_11_phase2_ai_agents_sandbox_scope_boundaries_handoff_and_proposals(self):
        self._auth(self.token_a, self.ws_a)
        a1 = self.client.post(
            "/api/v1/ai/agents/",
            {
                "name": "Triage Agent",
                "role_description": "Classifies inbound enquiries",
                "instructions": "Classify enquiries into sales or support.",
                "allowed_scopes": ["read_responses", "summarize", "draft_replies"],
                "require_human_approval": True,
            },
            format="json",
        )
        self.assertEqual(a1.status_code, 201)
        agent1_id = a1.data["id"]

        a2 = self.client.post(
            "/api/v1/ai/agents/",
            {
                "name": "Quote Drafter",
                "role_description": "Prepares proposal drafts",
                "instructions": "Draft enterprise quotes.",
                "allowed_scopes": ["draft_replies", "summarize"],
                "require_human_approval": True,
            },
            format="json",
        )
        self.assertEqual(a2.status_code, 201)
        agent2_id = a2.data["id"]

        # 1. Permission boundary: out-of-scope task MUST return 403
        blocked = self.client.post(
            f"/api/v1/ai/agents/{agent1_id}/execute/",
            {"task": "bulk_update", "input_text": "Update all rows"},
            format="json",
        )
        self.assertEqual(blocked.status_code, 403)

        # 2. Sandbox mode executes without creating a live proposal
        sb = self.client.post(
            f"/api/v1/ai/agents/{agent1_id}/execute/",
            {"task": "classify_enquiry", "input_text": "Urgent enterprise quote for 100 seats", "sandbox": True},
            format="json",
        )
        self.assertEqual(sb.status_code, 200)
        self.assertTrue(sb.data["sandbox"])
        self.assertIsNone(sb.data["proposal"])
        self.assertEqual(sb.data["output"]["category"], "enterprise_sales")

        # 3. Live execution with multi-agent handoff creates tamper-evident proposal
        live = self.client.post(
            f"/api/v1/ai/agents/{agent1_id}/execute/",
            {
                "task": "draft_reply",
                "input_text": "Need quote for 100 seats",
                "sandbox": False,
                "handoff_agent_id": agent2_id,
            },
            format="json",
        )
        self.assertEqual(live.status_code, 200)
        self.assertIsNotNone(live.data["proposal"])
        self.assertIn("_payload_sha256", live.data["proposal"]["proposed_payload"])
        self.assertEqual(live.data["handoff"]["handoff_to"], "Quote Drafter")
        prop_id = live.data["proposal"]["id"]

        # 4. Handoff depth limit (depth >= 3) blocked with 400
        loop_blk = self.client.post(
            f"/api/v1/ai/agents/{agent1_id}/execute/",
            {"task": "summarize", "input_text": "Loop test", "_depth": 3},
            format="json",
        )
        self.assertEqual(loop_blk.status_code, 400)

        # 5. Approve proposal once; second review MUST fail (immutable)
        rev1 = self.client.post(f"/api/v1/ai/proposals/{prop_id}/review/", {"decision": "approved"}, format="json")
        self.assertEqual(rev1.status_code, 200)
        self.assertEqual(rev1.data["status"], "approved")
        rev2 = self.client.post(f"/api/v1/ai/proposals/{prop_id}/review/", {"decision": "rejected"}, format="json")
        self.assertEqual(rev2.status_code, 400)

        # 6. Observability reflects real counts
        obs = self.client.get(f"/api/v1/ai/agents/{agent1_id}/observability/")
        self.assertEqual(obs.status_code, 200)
        self.assertEqual(obs.data["approved_proposals"], 1)

    def test_12_phase2_applications_runtime_and_blueprints_packaging_install(self):
        self._auth(self.token_a, self.ws_a)
        t_res = self.client.post(
            "/api/v1/data/tables/",
            {"name": "Vendors", "columns": [{"key": "name", "label": "Vendor", "type": "text"}, {"key": "status", "label": "Status", "type": "text"}]},
            format="json",
        )
        self.assertEqual(t_res.status_code, 201)
        table_id = t_res.data["id"]

        ai_prev = self.client.post(
            "/api/v1/ecosystem/applications/ai-preview/",
            {"prompt": "Vendor onboarding portal with approval tracker"},
            format="json",
        )
        self.assertEqual(ai_prev.status_code, 200)
        self.assertIn("pages", ai_prev.data)

        app_res = self.client.post(
            "/api/v1/ecosystem/applications/",
            {
                "name": "Vendor Portal",
                "description": "Internal vendor operations",
                "pages": [{"id": "p1", "title": "Directory", "widgets": [{"type": "table", "title": "Vendors", "table_id": table_id}]}],
                "allowed_roles": ["owner", "admin", "editor"],
                "is_published": True,
            },
            format="json",
        )
        self.assertEqual(app_res.status_code, 201)
        app_id = app_res.data["id"]

        dup = self.client.post(f"/api/v1/ecosystem/applications/{app_id}/duplicate/", {}, format="json")
        self.assertEqual(dup.status_code, 201)

        act = self.client.post(
            f"/api/v1/ecosystem/applications/{app_id}/execute-action/",
            {"action_type": "create_record", "table_id": table_id, "data": {"name": "Deccan Textiles", "status": "Active"}},
            format="json",
        )
        self.assertEqual(act.status_code, 201)

        rt = self.client.get(f"/api/v1/ecosystem/applications/{app_id}/runtime/")
        self.assertEqual(rt.status_code, 200)
        self.assertIn("pages", rt.data)

        pkg = self.client.post(
            "/api/v1/ecosystem/blueprints/package/",
            {
                "name": "Vendor Ops Kit",
                "category": "operations",
                "description": "Reusable vendor kit",
                "extra_config": {"api_key": "super_secret_should_be_scrubbed", "region": "IN"},
            },
            format="json",
        )
        self.assertEqual(pkg.status_code, 201)
        bp_id = pkg.data["id"]
        self.assertNotIn("super_secret_should_be_scrubbed", json.dumps(pkg.data))

        pre = self.client.post(f"/api/v1/ecosystem/blueprints/{bp_id}/preflight/", {"name_prefix": "Clone"}, format="json")
        self.assertEqual(pre.status_code, 200)
        self.assertIn("will_create", pre.data)

        inst = self.client.post(f"/api/v1/ecosystem/blueprints/{bp_id}/install/", {"name_prefix": "Clone"}, format="json")
        self.assertEqual(inst.status_code, 201)
        self.assertIn("summary", inst.data)
        self.assertGreaterEqual(len(inst.data["created_tables"]), 1)

    def test_13_phase2_documents_certificates_batch_zip_and_file_manager(self):
        self._auth(self.token_a, self.ws_a)
        doc_res = self.client.post(
            "/api/v1/ecosystem/documents/",
            {
                "name": "Completion Certificate",
                "category": "certificate",
                "body_template": "Awarded to {{recipient}} for {{course}}.",
                "page_size": "A4",
                "orientation": "portrait",
            },
            format="json",
        )
        self.assertEqual(doc_res.status_code, 201)
        doc_id = doc_res.data["id"]

        pdf_res = self.client.post(
            f"/api/v1/ecosystem/documents/{doc_id}/generate_pdf/",
            {"values": {"recipient": "Aarav Sharma", "course": "Anvaya Architecture"}, "save_to_vault": True, "issue_certificate": True},
            format="json",
        )
        self.assertEqual(pdf_res.status_code, 201)
        self.assertIn("file", pdf_res.data)
        cert_code = pdf_res.data["certificate"]["cert_code"]
        self.assertTrue(cert_code)

        self.client.credentials()
        ver1 = self.client.get(f"/api/v1/ecosystem/documents/verify/{cert_code}/")
        self.assertEqual(ver1.status_code, 200)
        self.assertTrue(ver1.data["valid"])
        self.assertEqual(ver1.data["status"], "valid")

        self._auth(self.token_a, self.ws_a)
        rev = self.client.post(f"/api/v1/ecosystem/documents/certificates/{cert_code}/revoke/", {"reason": "Issued in error"}, format="json")
        self.assertEqual(rev.status_code, 200)
        self.assertTrue(rev.data["is_revoked"])

        self.client.credentials()
        ver2 = self.client.get(f"/api/v1/ecosystem/documents/verify/{cert_code}/")
        self.assertEqual(ver2.status_code, 200)
        self.assertFalse(ver2.data["valid"])
        self.assertEqual(ver2.data["status"], "revoked")

        self._auth(self.token_a, self.ws_a)
        batch = self.client.post(
            f"/api/v1/ecosystem/documents/{doc_id}/batch-generate/",
            {"rows": [{"recipient": "User 1", "course": "C1"}, {"recipient": "User 2", "course": "C2"}]},
            format="json",
        )
        self.assertEqual(batch.status_code, 200)
        self.assertEqual(batch["Content-Type"], "application/zip")

        up = self.client.post(
            "/api/v1/ecosystem/files/",
            {"file": SimpleUploadedFile("brochure.pdf", b"%PDF-1.4\nBrochureBytes", content_type="application/pdf"), "folder_path": "/Marketing"},
        )
        self.assertEqual(up.status_code, 201)
        file_id = up.data["id"]

        summ = self.client.get("/api/v1/ecosystem/files/storage-summary/")
        self.assertEqual(summ.status_code, 200)
        self.assertIn("total_files", summ.data)

        prev = self.client.get(f"/api/v1/ecosystem/files/{file_id}/preview/")
        self.assertEqual(prev.status_code, 200)
        self.assertEqual(prev.get("X-Content-Type-Options"), "nosniff")
        prev.close()

        usage = self.client.get(f"/api/v1/ecosystem/files/{file_id}/usage/")
        self.assertEqual(usage.status_code, 200)
        self.assertTrue(usage.data.get("sha256_checksum"))

        sh = self.client.post(
            f"/api/v1/ecosystem/files/{file_id}/share-link/",
            {"expires_in_hours": 24, "max_downloads": 1},
            format="json",
        )
        self.assertEqual(sh.status_code, 201)
        share_token = sh.data["share_token"]

        self.client.credentials()
        dl1 = self.client.get(f"/api/v1/ecosystem/files/shared/{share_token}/")
        self.assertEqual(dl1.status_code, 200)
        dl1.close()
        dl2 = self.client.get(f"/api/v1/ecosystem/files/shared/{share_token}/")
        self.assertEqual(dl2.status_code, 410)

        self._auth(self.token_a, self.ws_a)
        sh_del = self.client.delete(f"/api/v1/ecosystem/files/{file_id}/share-link/")
        self.assertEqual(sh_del.status_code, 200)

    def test_14_phase2_marketplace_moderation_security_reviews_and_install(self):
        self._auth(self.token_a, self.ws_a)
        bad_item = self.client.post(
            "/api/v1/ecosystem/marketplace/",
            {
                "title": "Malicious Template",
                "item_type": "form_template",
                "category": "general",
                "description": "<script>alert(1)</script>Bad",
                "payload": {"fields": []},
            },
            format="json",
        )
        self.assertEqual(bad_item.status_code, 400)

        good_item = self.client.post(
            "/api/v1/ecosystem/marketplace/",
            {
                "title": "GST Invoice Intake Pack",
                "item_type": "form_template",
                "category": "finance",
                "description": "Ready-to-use GST invoice request form.",
                "payload": {
                    "fields": [{"key": "gstin", "type": "short_text", "label": "GSTIN", "required": True}],
                    "webhook_secret": "do_not_leak_this_secret",
                },
            },
            format="json",
        )
        self.assertEqual(good_item.status_code, 201)
        item_id = good_item.data["id"]
        self.assertEqual(good_item.data["moderation_status"], "pending_review")
        self.assertNotIn("do_not_leak_this_secret", json.dumps(good_item.data))

        self._auth(self.token_b, self.ws_b)
        blocked_inst = self.client.post(f"/api/v1/ecosystem/marketplace/{item_id}/install/", {}, format="json")
        self.assertIn(blocked_inst.status_code, (403, 404))

        self._auth(self.token_admin)
        mod = self.client.post(
            f"/api/v1/ecosystem/marketplace/{item_id}/moderate/",
            {"decision": "approve"},
            format="json",
        )
        self.assertEqual(mod.status_code, 200)
        self.assertEqual(mod.data["moderation_status"], "approved")

        self._auth(self.token_b, self.ws_b)
        inst = self.client.post(f"/api/v1/ecosystem/marketplace/{item_id}/install/", {}, format="json")
        self.assertEqual(inst.status_code, 201)

        rev = self.client.post(
            f"/api/v1/ecosystem/marketplace/{item_id}/reviews/",
            {"rating": 5, "comment": "Saved hours of setup!"},
            format="json",
        )
        self.assertEqual(rev.status_code, 201)

        detail = self.client.get(f"/api/v1/ecosystem/marketplace/{item_id}/")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(float(detail.data["rating_avg"]), 5.0)

        rep = self.client.post(
            f"/api/v1/ecosystem/marketplace/{item_id}/report/",
            {"reason": "Testing moderation report counter"},
            format="json",
        )
        self.assertEqual(rep.status_code, 200)
        self.assertGreaterEqual(rep.data["reports_count"], 1)


