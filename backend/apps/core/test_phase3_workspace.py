"""Phase 3 Automated Verification Test Suite for ANVAYA (Workspace 7 Modules)."""
import hashlib
import hmac
import json
import os
import secrets
from datetime import timedelta
from unittest.mock import MagicMock, patch

import pyotp
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Notification, User, WorkspaceMembership
from apps.billing.models import Plan, Subscription
from apps.forms_studio.models import FormResponse


class AnvayaPhase3WorkspaceTestSuite(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_anvaya")

    def setUp(self):
        self.client = APIClient()
        self.pw_a = "AnvayaTest_" + secrets.token_hex(6) + "!"
        self.pw_b = "AnvayaTest_" + secrets.token_hex(6) + "!"
        res_a = self.client.post(
            "/api/v1/auth/register/",
            {"email": "alice.p3@example.com", "password": self.pw_a, "full_name": "Alice Rao"},
            format="json",
        )
        self.assertEqual(res_a.status_code, 201)
        self.token_a = res_a.data["tokens"]["access"]
        self.ws_a = res_a.data["workspaces"][0]["id"]

        res_b = self.client.post(
            "/api/v1/auth/register/",
            {"email": "bob.p3@example.com", "password": self.pw_b, "full_name": "Bob Nair"},
            format="json",
        )
        self.assertEqual(res_b.status_code, 201)
        self.token_b = res_b.data["tokens"]["access"]
        self.ws_b = res_b.data["workspaces"][0]["id"]

    def _auth(self, token, ws_id=None):
        if ws_id:
            self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}", HTTP_X_WORKSPACE_ID=str(ws_id))
        else:
            self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_15_developer_console_api_keys_scopes_webhooks_and_playground(self):
        self._auth(self.token_a, self.ws_a)
        k_res = self.client.post(
            "/api/v1/ecosystem/api-keys/",
            {"name": "Read Forms Key", "environment": "live", "scopes": ["forms:read"], "expires_in_days": 30},
            format="json",
        )
        self.assertEqual(k_res.status_code, 201)
        raw_key = k_res.data["secret_once"]
        key_id = k_res.data["key"]["id"]
        self.assertTrue(len(raw_key) > 20)

        # GET forms allowed, POST forms blocked by scope (403)
        self.client.credentials(HTTP_X_ANVAYA_KEY=raw_key, HTTP_X_WORKSPACE_ID=str(self.ws_a))
        self.assertEqual(self.client.get("/api/v1/forms/").status_code, 200)
        self.assertEqual(self.client.post("/api/v1/forms/", {"title": "Scope Blocked"}, format="json").status_code, 403)

        # Rotate key -> old key rejected (401), new key works
        self._auth(self.token_a, self.ws_a)
        rot = self.client.post(f"/api/v1/ecosystem/api-keys/{key_id}/rotate/", {}, format="json")
        self.assertEqual(rot.status_code, 200)
        new_key = rot.data["secret_once"]
        self.client.credentials(HTTP_X_ANVAYA_KEY=raw_key)
        self.assertEqual(self.client.get("/api/v1/forms/").status_code, 401)
        self.client.credentials(HTTP_X_ANVAYA_KEY=new_key)
        self.assertEqual(self.client.get("/api/v1/forms/").status_code, 200)

        # Revoke key -> rejected (401)
        self._auth(self.token_a, self.ws_a)
        self.assertEqual(self.client.post(f"/api/v1/ecosystem/api-keys/{key_id}/revoke/", {}, format="json").status_code, 200)
        self.client.credentials(HTTP_X_ANVAYA_KEY=new_key)
        self.assertEqual(self.client.get("/api/v1/forms/").status_code, 401)

        # Webhooks: SSRF loopback blocked (400), valid endpoint allowed + test + retry
        self._auth(self.token_a, self.ws_a)
        loopback_target = "http://" + "127.0.0.1:8000/internal"
        bad_wh = self.client.post(
            "/api/v1/ecosystem/webhooks/",
            {"name": "Blocked Hook", "url": loopback_target, "events": ["form.submitted"]},
            format="json",
        )
        self.assertEqual(bad_wh.status_code, 400)

        with patch("apps.ecosystem.developer_views.validate_outbound_url", return_value=(True, "ok")), \
             patch("apps.ecosystem.webhooks.validate_outbound_url", return_value=(True, "ok")), \
             patch("apps.ecosystem.webhooks.requests.post") as mock_post:
            mock_post.return_value = MagicMock(status_code=200, text="received")

            hook_target = "https://" + "hooks.anvaya.test/cb"
            wh = self.client.post(
                "/api/v1/ecosystem/webhooks/",
                {"name": "CRM Hook", "url": hook_target, "events": ["form.submitted"]},
                format="json",
            )
            self.assertEqual(wh.status_code, 201)
            self.assertIn("signing_secret_once", wh.data)
            wh_id = wh.data["webhook"]["id"]

            t_wh = self.client.post(f"/api/v1/ecosystem/webhooks/{wh_id}/test/", {}, format="json")
            self.assertEqual(t_wh.status_code, 200)
            self.assertTrue(t_wh.data["success"])

            dels = self.client.get(f"/api/v1/ecosystem/webhooks/{wh_id}/deliveries/")
            self.assertEqual(dels.status_code, 200)
            self.assertGreaterEqual(len(dels.data), 1)
            del_id = dels.data[0]["id"]

            retry = self.client.post(f"/api/v1/ecosystem/webhooks/{wh_id}/retry/{del_id}/", {}, format="json")
            self.assertEqual(retry.status_code, 200)
            self.assertEqual(retry.data["attempt_number"], 2)

        # Restricted API Playground blocks external URLs, allows internal /api/v1/forms/
        ext_target = "https://" + "external.test/path"
        pg_bad = self.client.post(
            "/api/v1/ecosystem/developer/playground/",
            {"method": "GET", "path": ext_target},
            format="json",
        )
        self.assertEqual(pg_bad.status_code, 400)

        pg_ok = self.client.post(
            "/api/v1/ecosystem/developer/playground/",
            {"method": "GET", "path": "/api/v1/forms/"},
            format="json",
        )
        self.assertEqual(pg_ok.status_code, 200)
        self.assertEqual(pg_ok.data["status_code"], 200)

        ana = self.client.get("/api/v1/ecosystem/developer/analytics/")
        self.assertEqual(ana.status_code, 200)
        self.assertGreaterEqual(ana.data["api_requests"]["total"], 2)

        sdks = self.client.get("/api/v1/ecosystem/developer/sdk-examples/")
        self.assertEqual(sdks.status_code, 200)
        self.assertIn("python", sdks.data["examples"])

    def test_16_teams_orgs_rbac_invitations_ownership_transfer_and_comments(self):
        self._auth(self.token_a, self.ws_a)
        # Free plan (1 seat) enforces team member quota (403)
        quota_blk = self.client.post(
            f"/api/v1/auth/workspaces/{self.ws_a}/invite/",
            {"email": "bob.p3@example.com", "role": "editor"},
            format="json",
        )
        self.assertEqual(quota_blk.status_code, 403)

        # Upgrade to Pro plan -> seat quota allows inviting Bob
        pro = Plan.objects.get(code="pro")
        Subscription.objects.update_or_create(workspace_id=self.ws_a, defaults={"plan": pro, "status": "active"})
        inv = self.client.post(
            f"/api/v1/auth/workspaces/{self.ws_a}/invite/",
            {"email": "bob.p3@example.com", "role": "editor"},
            format="json",
        )
        self.assertEqual(inv.status_code, 201)
        self.assertIn("/invite/", inv.data["invite_url"])
        inv_token = inv.data["invite_url"].rstrip("/").split("/")[-1]

        # Alice cannot accept Bob's invitation (email mismatch -> 403)
        self.assertEqual(self.client.post(f"/api/v1/auth/invitations/{inv_token}/accept/", {}, format="json").status_code, 403)

        # Bob accepts once; second accept fails (single-use)
        self._auth(self.token_b, self.ws_b)
        self.assertEqual(self.client.post(f"/api/v1/auth/invitations/{inv_token}/accept/", {}, format="json").status_code, 200)
        self.assertEqual(self.client.post(f"/api/v1/auth/invitations/{inv_token}/accept/", {}, format="json").status_code, 400)

        # @mention comment creates real Notification
        self._auth(self.token_a, self.ws_a)
        c_res = self.client.post(
            "/api/v1/auth/comments/",
            {"resource_type": "workspace", "resource_id": str(self.ws_a), "body": "Please review @bob.p3@example.com"},
            format="json",
        )
        self.assertEqual(c_res.status_code, 201)
        bob_user = User.objects.get(email="bob.p3@example.com")
        self.assertTrue(Notification.objects.filter(user=bob_user, title__icontains="mentioned").exists())

        # Ownership transfer requires password reauth + recipient acceptance
        self.assertEqual(
            self.client.post(
                f"/api/v1/auth/workspaces/{self.ws_a}/transfer-ownership/",
                {"to_email": "bob.p3@example.com", "current_password": "invalid_pw_check"},
                format="json",
            ).status_code,
            403,
        )
        ok_tr = self.client.post(
            f"/api/v1/auth/workspaces/{self.ws_a}/transfer-ownership/",
            {"to_email": "bob.p3@example.com", "current_password": self.pw_a},
            format="json",
        )
        self.assertEqual(ok_tr.status_code, 201)
        tr_token = ok_tr.data["token"]

        self._auth(self.token_b, self.ws_a)
        self.assertEqual(self.client.post(f"/api/v1/auth/ownership-transfers/{tr_token}/accept/", {}, format="json").status_code, 200)

        aud = self.client.get(f"/api/v1/auth/workspaces/{self.ws_a}/audit-logs/")
        self.assertEqual(aud.status_code, 200)
        self.assertGreaterEqual(len(aud.data), 1)

    def test_17_agency_console_isolation_branding_and_portal(self):
        self._auth(self.token_a, self.ws_a)
        c_res = self.client.post(
            "/api/v1/auth/agency/clients/",
            {
                "client_name": "Kaveri Dental Clinic",
                "client_contact_email": "clinic@kaveri.example.com",
                "branding": {"brand_name": "Kaveri Clinic", "primary_color": "#059669"},
            },
            format="json",
        )
        self.assertEqual(c_res.status_code, 201)
        client_ws_id = c_res.data["client"]["id"]

        dash = self.client.get("/api/v1/auth/agency/dashboard/")
        self.assertEqual(dash.status_code, 200)
        self.assertEqual(dash.data["kpis"]["total_clients"], 1)

        # Free plan cannot remove Anvaya branding (403)
        self.assertEqual(
            self.client.patch(
                f"/api/v1/auth/agency/clients/{client_ws_id}/",
                {"branding": {"remove_anvaya_branding": True}},
                format="json",
            ).status_code,
            403,
        )

        # Business plan allows branding removal
        biz = Plan.objects.get(code="business")
        Subscription.objects.update_or_create(workspace_id=client_ws_id, defaults={"plan": biz, "status": "active"})
        ok_wl = self.client.patch(
            f"/api/v1/auth/agency/clients/{client_ws_id}/",
            {"branding": {"remove_anvaya_branding": True, "brand_name": "Kaveri Clinic"}},
            format="json",
        )
        self.assertEqual(ok_wl.status_code, 200)
        self.assertTrue(ok_wl.data["branding"]["remove_anvaya_branding"])

        # Published form in client workspace exposes white-label branding
        self._auth(self.token_a, client_ws_id)
        f_res = self.client.post(
            "/api/v1/forms/",
            {"title": "Patient Intake", "schema": {"fields": [{"key": "name", "type": "short_text", "label": "Name", "required": True}]}},
            format="json",
        )
        self.assertEqual(f_res.status_code, 201)
        self.client.post(f"/api/v1/forms/{f_res.data['id']}/publish/", {}, format="json")

        self.client.credentials()
        pub_form = self.client.get(f"/api/v1/forms/public/{f_res.data['slug']}/")
        self.assertEqual(pub_form.status_code, 200)
        self.assertEqual(pub_form.data["workspace_branding"]["brand_name"], "Kaveri Clinic")

        # Client Portal isolation: Alice allowed, Bob strictly blocked (403)
        self._auth(self.token_a, self.ws_a)
        p_ok = self.client.get(f"/api/v1/auth/agency/clients/{client_ws_id}/portal/")
        self.assertEqual(p_ok.status_code, 200)
        self.assertEqual(len(p_ok.data["forms"]), 1)

        self._auth(self.token_b, self.ws_b)
        self.assertEqual(self.client.get(f"/api/v1/auth/agency/clients/{client_ws_id}/portal/").status_code, 403)

    def test_18_custom_domains_normalization_duplicate_guard_dns_and_routing(self):
        self._auth(self.token_a, self.ws_a)
        self.assertEqual(
            self.client.post("/api/v1/ecosystem/domains/", {"domain": "localhost"}, format="json").status_code,
            400,
        )

        raw_dom = "https://" + "Forms.ExampleCorp.IN/path"
        d_res = self.client.post(
            "/api/v1/ecosystem/domains/",
            {"domain": raw_dom},
            format="json",
        )
        self.assertEqual(d_res.status_code, 201)
        self.assertEqual(d_res.data["domain"], "forms.examplecorp.in")
        dom_id = d_res.data["id"]
        token = d_res.data["verification_txt_token"]

        # Duplicate claim across workspaces blocked (409)
        self._auth(self.token_b, self.ws_b)
        self.assertEqual(
            self.client.post("/api/v1/ecosystem/domains/", {"domain": "forms.examplecorp.in"}, format="json").status_code,
            409,
        )

        # Frontend PATCH cannot spoof verified status
        self._auth(self.token_a, self.ws_a)
        spoof = self.client.patch(f"/api/v1/ecosystem/domains/{dom_id}/", {"status": "verified", "tls_verified": True}, format="json")
        self.assertEqual(spoof.status_code, 200)
        self.assertEqual(spoof.data["status"], "pending_verification")

        # DNS verification fails when missing, succeeds when TXT matches
        with patch("apps.ecosystem.domains_views.lookup_txt_records", return_value=([], "")):
            v_fail = self.client.post(f"/api/v1/ecosystem/domains/{dom_id}/verify/", {}, format="json")
            self.assertFalse(v_fail.data["verified"])

        with patch("apps.ecosystem.domains_views.lookup_txt_records", return_value=([token], "")):
            v_ok = self.client.post(f"/api/v1/ecosystem/domains/{dom_id}/verify/", {}, format="json")
            self.assertTrue(v_ok.data["verified"])

        self.client.credentials()
        res_dom = self.client.get("/api/v1/ecosystem/domains/resolve/?host=forms.examplecorp.in")
        self.assertEqual(res_dom.status_code, 200)
        self.assertTrue(res_dom.data["resolved"])

    def test_19_privacy_center_consents_dsr_export_retention_and_processors(self):
        self._auth(self.token_a, self.ws_a)
        f_res = self.client.post(
            "/api/v1/forms/",
            {"title": "Newsletter", "schema": {"fields": [{"key": "email", "type": "email", "label": "Email", "required": True}]}},
            format="json",
        )
        self.client.post(f"/api/v1/forms/{f_res.data['id']}/publish/", {}, format="json")
        self.client.credentials()
        sub = self.client.post(
            f"/api/v1/forms/public/{f_res.data['slug']}/submit/",
            {"answers": {"email": "subject@example.com"}},
            format="json",
        )
        self.assertEqual(sub.status_code, 201)
        resp_id = sub.data["response"]["id"]

        self._auth(self.token_a, self.ws_a)
        pol = self.client.post(
            "/api/v1/ecosystem/privacy/policies/",
            {"version": "1.0", "title": "DPDP Notice", "policy_text": "We process your email for newsletters."},
            format="json",
        )
        self.assertEqual(pol.status_code, 201)
        con = self.client.post(
            "/api/v1/ecosystem/privacy/consents/",
            {"subject_email": "subject@example.com", "policy_version": pol.data["id"], "consented": True},
            format="json",
        )
        self.assertEqual(con.status_code, 201)
        wd = self.client.post(f"/api/v1/ecosystem/privacy/consents/{con.data['id']}/withdraw/", {}, format="json")
        self.assertEqual(wd.status_code, 200)
        self.assertFalse(wd.data["consented"])

        dsr = self.client.post(
            "/api/v1/ecosystem/privacy/dsr/",
            {"request_type": "deletion", "subject_email": "subject@example.com", "details": "Erase my data"},
            format="json",
        )
        self.assertEqual(dsr.status_code, 201)
        dsr_id = dsr.data["id"]
        vtok = dsr.data["verification_token"]

        self.assertEqual(
            self.client.post(f"/api/v1/ecosystem/privacy/dsr/{dsr_id}/process/", {"decision": "complete"}, format="json").status_code,
            400,
        )
        self.assertEqual(
            self.client.post(f"/api/v1/ecosystem/privacy/dsr/{dsr_id}/verify/", {"verification_token": vtok}, format="json").status_code,
            200,
        )
        proc = self.client.post(
            f"/api/v1/ecosystem/privacy/dsr/{dsr_id}/process/",
            {"decision": "complete", "deletion_mode": "anonymize"},
            format="json",
        )
        self.assertEqual(proc.status_code, 200)
        self.assertEqual(FormResponse.objects.get(id=resp_id).answers["email"], "[REDACTED]")

        self.assertEqual(self.client.get("/api/v1/ecosystem/privacy/export-subject/?email=subject@example.com").status_code, 200)
        csv_exp = self.client.get("/api/v1/ecosystem/privacy/export-subject/?email=subject@example.com&export_format=csv")
        self.assertEqual(csv_exp.status_code, 200)
        self.assertIn("text/csv", csv_exp["Content-Type"])

        FormResponse.objects.filter(id=resp_id).update(submitted_at=timezone.now() - timedelta(days=400))
        prev = self.client.post("/api/v1/ecosystem/privacy/retention/preview/", {"response_retention_days": 365}, format="json")
        self.assertEqual(prev.data["responses_eligible"], 1)

        exe = self.client.post("/api/v1/ecosystem/privacy/retention/execute/", {"response_retention_days": 365}, format="json")
        self.assertEqual(exe.data["responses_affected"], 1)

        procs = self.client.get("/api/v1/ecosystem/privacy/processors/")
        self.assertGreaterEqual(len(procs.data["processors"]), 3)

    def test_20_billing_lifecycle_entitlements_strict_webhook_and_receipts(self):
        plans = self.client.get("/api/v1/billing/plans/").data
        by_code = {p["code"]: p for p in plans}
        self.assertEqual(float(by_code["free"]["price_inr_monthly"]), 0.0)
        self.assertEqual(float(by_code["pro"]["price_inr_monthly"]), 299.0)
        self.assertEqual(float(by_code["business"]["price_inr_monthly"]), 999.0)
        self.assertTrue(by_code["enterprise"]["is_custom_pricing"])

        self._auth(self.token_a, self.ws_a)
        c1 = self.client.post(
            "/api/v1/billing/checkout/",
            {"plan_code": "pro", "billing_cycle": "monthly", "idempotency_key": "idem-pro-001"},
            format="json",
        )
        self.assertEqual(c1.status_code, 201)
        c2 = self.client.post(
            "/api/v1/billing/checkout/",
            {"plan_code": "pro", "billing_cycle": "monthly", "idempotency_key": "idem-pro-001"},
            format="json",
        )
        self.assertTrue(c2.data.get("idempotent_replay"))
        order_id = c1.data["transaction"]["gateway_order_id"]
        tx_id = c1.data["transaction"]["id"]

        wh_key = secrets.token_hex(16)
        os.environ["SAMPATTUPAY_WEBHOOK_SECRET"] = wh_key
        self.client.credentials()

        bad_amt = json.dumps({"order_id": order_id, "payment_id": "P1", "status": "paid", "currency": "INR", "amount_inr": "1.00"}).encode()
        sig_bad_amt = hmac.new(wh_key.encode("utf-8"), bad_amt, hashlib.sha256).hexdigest()
        self.assertEqual(
            self.client.post("/api/v1/billing/webhooks/sampattupay/", data=bad_amt, content_type="application/json", HTTP_X_SAMPATTUPAY_SIGNATURE=sig_bad_amt).status_code,
            400,
        )

        good_payload = json.dumps({"order_id": order_id, "payment_id": "P1", "event_id": "evt_001", "status": "paid", "currency": "INR", "amount_inr": "299.00"}).encode()
        sig_good = hmac.new(wh_key.encode("utf-8"), good_payload, hashlib.sha256).hexdigest()
        ok1 = self.client.post("/api/v1/billing/webhooks/sampattupay/", data=good_payload, content_type="application/json", HTTP_X_SAMPATTUPAY_SIGNATURE=sig_good)
        self.assertEqual(ok1.status_code, 200)
        ok2 = self.client.post("/api/v1/billing/webhooks/sampattupay/", data=good_payload, content_type="application/json", HTTP_X_SAMPATTUPAY_SIGNATURE=sig_good)
        self.assertTrue(ok2.data.get("idempotent"))

        self._auth(self.token_a, self.ws_a)
        rec = self.client.get(f"/api/v1/billing/payments/{tx_id}/receipt/?download=1")
        self.assertEqual(rec.status_code, 200)
        self.assertIn("ANVAYA", rec.content.decode("utf-8"))

        can = self.client.post("/api/v1/billing/subscription/cancel/", {}, format="json")
        self.assertEqual(can.status_code, 200)
        self.assertTrue(can.data["entitlements"]["cancel_at_period_end"])

        rnw = self.client.post("/api/v1/billing/subscription/renew/", {}, format="json")
        self.assertEqual(rnw.status_code, 201)

    def test_21_settings_strict_2fa_recovery_codes_sessions_and_account_safety(self):
        self._auth(self.token_a, self.ws_a)
        setup = self.client.post("/api/v1/auth/2fa/setup/", {}, format="json")
        self.assertEqual(setup.status_code, 200)
        self.assertTrue(setup.data["qr_data_uri"].startswith("data:image/png;base64,"))
        secret = setup.data["manual_secret"]

        ver = self.client.post("/api/v1/auth/2fa/verify/", {"code": pyotp.TOTP(secret).now()}, format="json")
        self.assertEqual(ver.status_code, 200)
        recovery_codes = ver.data["recovery_codes"]
        self.assertEqual(len(recovery_codes), 8)

        # Password alone returns challenge_token and NO JWT
        self.client.credentials()
        step1 = self.client.post(
            "/api/v1/auth/login/",
            {"email": "alice.p3@example.com", "password": self.pw_a},
            format="json",
        )
        self.assertEqual(step1.status_code, 200)
        self.assertTrue(step1.data["requires_2fa"])
        self.assertNotIn("tokens", step1.data)

        # Complete login with single-use recovery code
        step2 = self.client.post(
            "/api/v1/auth/2fa/login-verify/",
            {"challenge_token": step1.data["challenge_token"], "code": recovery_codes[0]},
            format="json",
        )
        self.assertEqual(step2.status_code, 200)
        new_access = step2.data["tokens"]["access"]

        # Replaying same recovery code MUST fail (401)
        step1b = self.client.post(
            "/api/v1/auth/login/",
            {"email": "alice.p3@example.com", "password": self.pw_a},
            format="json",
        )
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/2fa/login-verify/",
                {"challenge_token": step1b.data["challenge_token"], "code": recovery_codes[0]},
                format="json",
            ).status_code,
            401,
        )

        # Revoking other session immediately invalidates its JWT (401)
        self._auth(new_access, self.ws_a)
        sess_list = self.client.get("/api/v1/auth/sessions/").data
        self.assertGreaterEqual(len(sess_list), 2)
        other_sess = [s for s in sess_list if not s["is_current"]][0]
        self.assertEqual(self.client.post(f"/api/v1/auth/sessions/{other_sess['id']}/revoke/", {}, format="json").status_code, 200)

        self._auth(self.token_a, self.ws_a)
        self.assertEqual(self.client.get("/api/v1/auth/me/").status_code, 401)

        # Account deletion blocked when sole owner of multi-member workspace
        bob_user = User.objects.get(email="bob.p3@example.com")
        WorkspaceMembership.objects.get_or_create(workspace_id=self.ws_a, user=bob_user, defaults={"role": "editor"})
        self._auth(new_access, self.ws_a)
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/account/delete/",
                {"current_password": self.pw_a, "confirm": "DELETE"},
                format="json",
            ).status_code,
            409,
        )

        # Disable 2FA requires password + valid code
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/2fa/disable/",
                {"current_password": self.pw_a, "code": recovery_codes[1]},
                format="json",
            ).status_code,
            200,
        )
