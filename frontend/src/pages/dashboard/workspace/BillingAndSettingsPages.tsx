import React, { useEffect, useState } from "react";
import {
  CreditCard,
  Settings,
  CheckCircle2,
  Sparkles,
  Download,
  RefreshCw,
  Sun,
  Moon,
  Lock,
  KeyRound,
  Monitor,
  Shield,
  LogOut,
  Trash2,
  Copy,
  Mail,
} from "lucide-react";
import { apiRequest, apiUrl } from "../../../lib/api";
import { useAppStore } from "../../../stores/appStore";
import { Badge, Button, Card, Input } from "../../../components/ui/Primitives";
import { ModuleHeader, ModuleShell } from "../../../components/ui/ModuleHeader";

/* ============================================================================
   6. BILLING, QUOTAS & SAMPATTUPAY
   ============================================================================ */
export const BillingPage: React.FC = () => {
  const { addToast, activeWorkspaceId } = useAppStore();
  const [plans, setPlans] = useState<any[]>([]);
  const [sub, setSub] = useState<any>(null);
  const [cycle, setCycle] = useState<"monthly" | "annual">("monthly");
  const [coupon, setCoupon] = useState("");

  const load = async () => {
    try {
      const [pRes, sRes] = await Promise.all([
        apiRequest("/api/v1/billing/plans/", { skipAuth: true }),
        apiRequest("/api/v1/billing/subscription/"),
      ]);
      setPlans(pRes.results || pRes || []);
      setSub(sRes);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, [activeWorkspaceId]);

  const checkout = async (planCode: string) => {
    try {
      const res = await apiRequest("/api/v1/billing/checkout/", {
        method: "POST",
        body: { plan_code: planCode, billing_cycle: cycle, coupon_code: coupon.trim() || undefined },
      });
      if (res.transaction) {
        addToast(
          `SampattuPay order ${res.transaction.gateway_order_id} created (₹${res.transaction.amount_inr}). Activation requires verified server webhook.`,
          "info"
        );
      } else {
        addToast(res.detail || "Plan updated", "success");
      }
      load();
    } catch (e: any) {
      addToast(e.message || "Checkout failed", "error");
    }
  };

  const cancelSub = async () => {
    try {
      const res = await apiRequest("/api/v1/billing/subscription/cancel/", { method: "POST" });
      addToast(res.detail || "Cancellation scheduled", "info");
      load();
    } catch (e: any) {
      addToast(e.message || "Cancel failed", "error");
    }
  };

  const renewSub = async () => {
    try {
      const res = await apiRequest("/api/v1/billing/subscription/renew/", { method: "POST" });
      addToast(
        `Renewal order ${res.transaction?.gateway_order_id || ""} created. Extends after webhook verification.`,
        "info"
      );
      load();
    } catch (e: any) {
      addToast(e.message || "Renewal failed", "error");
    }
  };

  const downloadReceipt = async (paymentId: string, invoiceNumber: string) => {
    const token = localStorage.getItem("anvaya_access_token") || "";
    const wsId = localStorage.getItem("anvaya_workspace_id") || "";
    try {
      const resp = await fetch(apiUrl(`/api/v1/billing/payments/${paymentId}/receipt/?download=1`), {
        headers: { Authorization: `Bearer ${token}`, "X-Workspace-ID": wsId },
      });
      if (!resp.ok) throw new Error("Receipt unavailable");
      const blob = await resp.blob();
      const dl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = dl;
      a.download = `${invoiceNumber || paymentId}.txt`;
      a.click();
      URL.revokeObjectURL(dl);
    } catch (e: any) {
      addToast(e.message || "Receipt download failed", "error");
    }
  };

  const ent = sub?.entitlements;
  const usage = sub?.usage;

  const usageRows = usage && ent
    ? [
        { label: "Monthly Responses", used: usage.responses_this_month, limit: ent.monthly_response_limit },
        { label: "Storage (MB)", used: usage.storage_used_mb, limit: ent.storage_limit_mb },
        { label: "Team Members", used: usage.team_members, limit: ent.max_team_members },
        { label: "AI Credits (Month)", used: usage.ai_credits_used_this_month, limit: ent.ai_credits_monthly },
        { label: "API Requests (Month)", used: usage.api_requests_this_month, limit: ent.api_requests_monthly },
      ]
    : [];

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<CreditCard className="w-5 h-5" />}
        title="Billing, Quotas & SampattuPay"
        subtitle="Real workspace quota usage, plan entitlements, downloadable receipts, and strict HMAC-verified SampattuPay billing."
        actions={
          <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 p-0.5 bg-zinc-100 dark:bg-zinc-900 text-xs">
            <button
              onClick={() => setCycle("monthly")}
              className={`px-3 py-1 rounded-md font-medium ${
                cycle === "monthly" ? "bg-white dark:bg-zinc-800 shadow-sm" : "text-zinc-500"
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => setCycle("annual")}
              className={`px-3 py-1 rounded-md font-medium ${
                cycle === "annual" ? "bg-white dark:bg-zinc-800 shadow-sm" : "text-zinc-500"
              }`}
            >
              Annual (-20%)
            </button>
          </div>
        }
      />

      {sub && ent && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-zinc-500">Current Subscription</div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-lg font-bold">{ent.plan_name}</span>
                  <Badge tone={ent.status === "active" ? "green" : "amber"}>{ent.status}</Badge>
                  {ent.cancel_at_period_end && <Badge tone="amber">Cancels at period end</Badge>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {ent.plan_code !== "free" && (
                  <>
                    <Button size="sm" variant="secondary" onClick={renewSub}>
                      <RefreshCw className="w-3.5 h-3.5" /> Manual Renew
                    </Button>
                    {!ent.cancel_at_period_end && (
                      <Button size="sm" variant="ghost" onClick={cancelSub}>
                        Cancel Renewal
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>
            <div className="text-xs text-zinc-500 space-y-1">
              <div>
                Gateway: <Badge tone="amber">SampattuPay ({sub.sampattupay_status?.mode || "sandbox"})</Badge>
              </div>
              <p className="text-[11px]">{sub.sampattupay_status?.note}</p>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Input
                placeholder="Optional coupon code"
                value={coupon}
                onChange={(e) => setCoupon(e.target.value)}
                className="max-w-xs"
              />
            </div>
          </Card>

          <Card className="lg:col-span-5 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold">Live Workspace Usage vs Quotas</h3>
            {usageRows.map((row) => {
              const pct = row.limit > 0 ? Math.min(100, Math.round((row.used / row.limit) * 100)) : 0;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between">
                    <span>{row.label}</span>
                    <span className="font-mono">
                      {row.used} / {row.limit}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${pct >= 90 ? "bg-rose-500" : "bg-indigo-600"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {plans.map((p) => {
          const isCurrent = p.code === ent?.plan_code;
          const isPro = p.code === "pro";
          const monthlyPrice = Number(p.price_inr_monthly ?? 0);
          const displayPrice = cycle === "annual" ? Math.round(monthlyPrice * 0.8) : monthlyPrice;
          return (
            <Card
              key={p.code}
              className={`p-5 flex flex-col justify-between gap-5 ${
                isPro ? "border-indigo-500 ring-1 ring-indigo-500/30" : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">{p.name}</h3>
                  {isPro && (
                    <Badge tone="indigo">
                      <Sparkles className="w-3 h-3 mr-1 inline" /> Popular
                    </Badge>
                  )}
                </div>
                <div className="text-2xl font-bold mt-3">
                  {p.is_custom_pricing ? "Custom" : `₹${displayPrice.toLocaleString("en-IN")}`}
                  {!p.is_custom_pricing && (
                    <span className="text-xs font-normal text-zinc-500">/mo</span>
                  )}
                </div>
                <ul className="mt-4 space-y-2 text-xs text-zinc-500">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    {(p.monthly_response_limit ?? 0).toLocaleString()} responses/mo
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    {p.ai_credits_monthly} AI credits/mo
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    {p.storage_limit_mb} MB vault · {p.max_team_members} members
                  </li>
                </ul>
              </div>
              {isCurrent ? (
                <Button size="sm" variant="secondary" disabled>
                  Current Plan
                </Button>
              ) : !p.is_custom_pricing ? (
                <Button size="sm" variant={isPro ? "primary" : "secondary"} onClick={() => checkout(p.code)}>
                  {monthlyPrice === 0 ? "Switch to Free" : "Upgrade via SampattuPay"}
                </Button>
              ) : (
                <Button size="sm" variant="secondary" disabled>
                  Contact Sales
                </Button>
              )}
            </Card>
          );
        })}
      </div>

      {sub?.payments && (
        <Card className="p-5 space-y-3 text-xs">
          <h3 className="text-sm font-semibold">Payment & Invoice History</h3>
          {sub.payments.length === 0 ? (
            <div className="text-zinc-500">No payment transactions recorded for this workspace.</div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {sub.payments.map((tx: any) => (
                <div key={tx.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">
                      {tx.plan_name} ({tx.billing_cycle}) — ₹{tx.amount_inr}
                    </div>
                    <div className="text-[11px] text-zinc-500 font-mono">
                      Order: {tx.gateway_order_id} {tx.invoice_number ? `· ${tx.invoice_number}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={tx.status === "verified_success" ? "green" : "amber"}>
                      {tx.status}
                    </Badge>
                    {tx.status === "verified_success" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => downloadReceipt(tx.id, tx.invoice_number)}
                      >
                        <Download className="w-3.5 h-3.5" /> Receipt
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </ModuleShell>
  );
};

/* ============================================================================
   7. SETTINGS & ACCOUNT SECURITY (PROFILE + 2FA + SESSIONS + ACTIVITY)
   ============================================================================ */
type SettingsTab = "profile" | "security" | "sessions" | "activity" | "account";

export const SettingsPage: React.FC = () => {
  const { user, theme, toggleTheme, addToast, initAuth, logout } = useAppStore();
  const [tab, setTab] = useState<SettingsTab>("profile");

  // Profile
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [locale, setLocale] = useState((user as any)?.locale || "en-US");
  const [tz, setTz] = useState((user as any)?.timezone || "UTC");
  const [dateFormat, setDateFormat] = useState((user as any)?.date_format || "YYYY-MM-DD");

  // 2FA
  const [totpSetup, setTotpSetup] = useState<any>(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disablePw, setDisablePw] = useState("");
  const [disableCode, setDisableCode] = useState("");

  // Password & Email
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [emailPw, setEmailPw] = useState("");
  const [emailToken, setEmailToken] = useState("");

  // Sessions & Activity & OAuth
  const [sessions, setSessions] = useState<any[]>([]);
  const [activity, setActivity] = useState<any[]>([]);
  const [oauthAccounts, setOauthAccounts] = useState<any[]>([]);

  // Delete account
  const [deletePw, setDeletePw] = useState("");

  const loadSecurity = async () => {
    try {
      const [sRes, aRes, oRes] = await Promise.all([
        apiRequest("/api/v1/auth/sessions/"),
        apiRequest("/api/v1/auth/security-activity/"),
        apiRequest("/api/v1/auth/oauth/accounts/"),
      ]);
      setSessions(Array.isArray(sRes) ? sRes : []);
      setActivity(Array.isArray(aRes?.audit_events) ? aRes.audit_events : Array.isArray(aRes) ? aRes : []);
      setOauthAccounts(oRes.linked_accounts || oRes.accounts || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    setFullName(user?.full_name || "");
    loadSecurity();
  }, [user?.id]);

  const saveProfile = async () => {
    try {
      await apiRequest("/api/v1/auth/me/", {
        method: "PATCH",
        body: { full_name: fullName.trim(), locale, timezone: tz, date_format: dateFormat },
      });
      addToast("Profile & preferences saved", "success");
      await initAuth();
    } catch (e: any) {
      addToast(e.message || "Update failed", "error");
    }
  };

  const start2FA = async () => {
    try {
      const res = await apiRequest("/api/v1/auth/2fa/setup/", { method: "POST" });
      setTotpSetup(res);
    } catch (e: any) {
      addToast(e.message || "2FA setup failed", "error");
    }
  };

  const confirm2FA = async () => {
    try {
      const res = await apiRequest("/api/v1/auth/2fa/verify/", { method: "POST", body: { code } });
      setRecoveryCodes(res.recovery_codes || res.recovery_codes_once || []);
      setTotpSetup(null);
      setCode("");
      addToast("2FA enabled! Save your recovery codes now.", "success");
      await initAuth();
    } catch (e: any) {
      addToast(e.message || "Invalid TOTP code", "error");
    }
  };

  const regenerateRecovery = async () => {
    const pw = window.prompt("Confirm your account password to regenerate recovery codes:");
    if (!pw) return;
    try {
      const res = await apiRequest("/api/v1/auth/2fa/recovery-codes/regenerate/", {
        method: "POST",
        body: { current_password: pw },
      });
      setRecoveryCodes(res.recovery_codes || res.recovery_codes_once || []);
      addToast("New recovery codes generated (old codes invalidated)", "success");
    } catch (e: any) {
      addToast(e.message || "Regeneration failed", "error");
    }
  };

  const disable2FA = async () => {
    if (!disablePw || !disableCode) {
      addToast("Enter password and TOTP/recovery code to disable 2FA", "error");
      return;
    }
    try {
      await apiRequest("/api/v1/auth/2fa/disable/", {
        method: "POST",
        body: { current_password: disablePw, code: disableCode },
      });
      setDisablePw("");
      setDisableCode("");
      addToast("2FA disabled", "info");
      await initAuth();
    } catch (e: any) {
      addToast(e.message || "Could not disable 2FA", "error");
    }
  };

  const changePassword = async () => {
    if (!curPw || newPw.length < 8) {
      addToast("Enter current password and new password (8+ chars)", "error");
      return;
    }
    try {
      await apiRequest("/api/v1/auth/password/change/", {
        method: "POST",
        body: { current_password: curPw, new_password: newPw },
      });
      setCurPw("");
      setNewPw("");
      addToast("Password changed and all other sessions revoked", "success");
      loadSecurity();
    } catch (e: any) {
      addToast(e.message || "Password change failed", "error");
    }
  };

  const requestEmailChange = async () => {
    if (!newEmail.trim() || !emailPw) return;
    try {
      const res = await apiRequest("/api/v1/auth/email/change-request/", {
        method: "POST",
        body: { new_email: newEmail.trim(), current_password: emailPw },
      });
      if (res.verification_token) setEmailToken(res.verification_token);
      addToast(res.detail || "Email change requested", "info");
    } catch (e: any) {
      addToast(e.message || "Email change request failed", "error");
    }
  };

  const confirmEmailChange = async () => {
    if (!emailToken.trim()) return;
    try {
      await apiRequest("/api/v1/auth/email/change-confirm/", {
        method: "POST",
        body: { token: emailToken.trim() },
      });
      setNewEmail("");
      setEmailPw("");
      setEmailToken("");
      addToast("Email address updated", "success");
      await initAuth();
    } catch (e: any) {
      addToast(e.message || "Confirmation failed", "error");
    }
  };

  const revokeSession = async (id: string) => {
    try {
      await apiRequest(`/api/v1/auth/sessions/${id}/revoke/`, { method: "POST" });
      addToast("Session revoked immediately", "success");
      loadSecurity();
    } catch (e: any) {
      addToast(e.message || "Revoke failed", "error");
    }
  };

  const revokeAllOther = async () => {
    try {
      const res = await apiRequest("/api/v1/auth/sessions/revoke-all/", { method: "POST" });
      addToast(res.detail || "Other sessions revoked", "success");
      loadSecurity();
    } catch (e: any) {
      addToast(e.message || "Failed to revoke sessions", "error");
    }
  };

  const exportMyData = async () => {
    try {
      const res = await apiRequest("/api/v1/auth/export/");
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: "application/json" });
      const dl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = dl;
      a.download = `anvaya-account-export.json`;
      a.click();
      URL.revokeObjectURL(dl);
      addToast("Account export downloaded", "success");
    } catch (e: any) {
      addToast(e.message || "Export failed", "error");
    }
  };

  const deleteAccount = async () => {
    if (!deletePw) {
      addToast("Enter your password to confirm permanent deletion", "error");
      return;
    }
    try {
      await apiRequest("/api/v1/auth/account/delete/", {
        method: "POST",
        body: { current_password: deletePw, confirm: "DELETE" },
      });
      addToast("Account deleted", "info");
      logout();
    } catch (e: any) {
      addToast(e.message || "Deletion blocked", "error");
    }
  };

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Settings className="w-5 h-5" />}
        title="Account Settings & Security"
        subtitle="Persistent profile preferences, strict TOTP 2FA with hashed recovery codes, live session revocation, and security activity."
      />

      <div className="flex flex-wrap gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-2">
        {(
          [
            ["profile", "Profile & Theme"],
            ["security", "2FA, Password & Email"],
            ["sessions", "Active Sessions"],
            ["activity", "Security Activity"],
            ["account", "Export & Danger Zone"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
              tab === id
                ? "bg-indigo-600 text-white"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "profile" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 max-w-4xl text-xs">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold">Profile & Regional Preferences</h3>
            <div>
              <label className="block font-medium mb-1">Full Name</label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-medium mb-1">Locale</label>
                <Input value={locale} onChange={(e) => setLocale(e.target.value)} />
              </div>
              <div>
                <label className="block font-medium mb-1">Timezone</label>
                <Input value={tz} onChange={(e) => setTz(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="block font-medium mb-1">Date Format</label>
              <Input value={dateFormat} onChange={(e) => setDateFormat(e.target.value)} />
            </div>
            <Button size="sm" onClick={saveProfile}>
              Save Preferences
            </Button>
          </Card>

          <Card className="p-5 space-y-4">
            <h3 className="text-sm font-semibold">Interface Appearance</h3>
            <div className="grid grid-cols-2 gap-2">
              <Button
                size="sm"
                variant={theme === "light" ? "primary" : "secondary"}
                onClick={() => theme !== "light" && toggleTheme()}
              >
                <Sun className="w-3.5 h-3.5" /> Light Mode
              </Button>
              <Button
                size="sm"
                variant={theme === "dark" ? "primary" : "secondary"}
                onClick={() => theme !== "dark" && toggleTheme()}
              >
                <Moon className="w-3.5 h-3.5" /> Dark Mode
              </Button>
            </div>
            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
              <div className="font-semibold mb-1">Connected OAuth Accounts</div>
              {oauthAccounts.length === 0 ? (
                <div className="text-zinc-500">No external OAuth providers linked.</div>
              ) : (
                oauthAccounts.map((o: any) => (
                  <div key={o.id} className="flex justify-between py-1">
                    <span>{o.provider} ({o.email})</span>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === "security" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-500" />
                <span className="font-semibold text-sm">Two-Factor Authentication (TOTP)</span>
              </div>
              <Badge tone={user?.totp_enabled ? "green" : "neutral"}>
                {user?.totp_enabled ? "Enabled" : "Disabled"}
              </Badge>
            </div>

            {!user?.totp_enabled ? (
              !totpSetup ? (
                <Button size="sm" onClick={start2FA}>
                  Configure 2FA Authenticator
                </Button>
              ) : (
                <div className="space-y-3 p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  {(totpSetup.qr_data_uri || totpSetup.qr_code_data_uri) && (
                    <img
                      src={totpSetup.qr_data_uri || totpSetup.qr_code_data_uri}
                      alt="2FA QR Code"
                      className="w-40 h-40 rounded border bg-white p-1"
                    />
                  )}
                  <div>
                    <div className="text-[11px] text-zinc-500 mb-1">Manual Setup Secret</div>
                    <code className="font-mono break-all font-semibold">{totpSetup.manual_secret}</code>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="6-digit authenticator code"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                    />
                    <Button size="sm" onClick={confirm2FA}>
                      Verify & Enable
                    </Button>
                  </div>
                </div>
              )
            ) : (
              <div className="space-y-3">
                <Button size="sm" variant="secondary" onClick={regenerateRecovery}>
                  <KeyRound className="w-3.5 h-3.5" /> Regenerate Recovery Codes
                </Button>
                <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-2">
                  <div className="font-semibold text-rose-500">Disable 2FA</div>
                  <Input
                    type="password"
                    placeholder="Current password"
                    value={disablePw}
                    onChange={(e) => setDisablePw(e.target.value)}
                  />
                  <Input
                    placeholder="Current 6-digit TOTP or recovery code"
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value)}
                  />
                  <Button size="sm" variant="secondary" onClick={disable2FA}>
                    Disable 2FA
                  </Button>
                </div>
              </div>
            )}

            {recoveryCodes && (
              <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Save these single-use recovery codes (shown once):
                </div>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                  {recoveryCodes.map((rc) => (
                    <code key={rc} className="px-2 py-1 rounded bg-white/70 dark:bg-zinc-900">
                      {rc}
                    </code>
                  ))}
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    navigator.clipboard?.writeText(recoveryCodes.join("\n"));
                    addToast("Recovery codes copied", "info");
                  }}
                >
                  <Copy className="w-3.5 h-3.5" /> Copy All
                </Button>
              </div>
            )}
          </Card>

          <div className="space-y-5">
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold">Change Password</h3>
              <Input
                type="password"
                placeholder="Current password"
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
              />
              <Input
                type="password"
                placeholder="New password (8+ characters)"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
              />
              <Button size="sm" onClick={changePassword}>
                Update Password
              </Button>
            </Card>

            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-indigo-500" /> Secure Email Change
              </h3>
              <Input
                type="email"
                placeholder="New email address"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
              <Input
                type="password"
                placeholder="Current password"
                value={emailPw}
                onChange={(e) => setEmailPw(e.target.value)}
              />
              <Button size="sm" variant="secondary" onClick={requestEmailChange}>
                Request Email Change
              </Button>
              {emailToken && (
                <div className="pt-2 flex gap-2">
                  <Input
                    placeholder="Verification token"
                    value={emailToken}
                    onChange={(e) => setEmailToken(e.target.value)}
                  />
                  <Button size="sm" onClick={confirmEmailChange}>
                    Confirm
                  </Button>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === "sessions" && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Monitor className="w-4 h-4 text-indigo-500" /> Active Sessions
            </h3>
            <Button size="sm" variant="secondary" onClick={revokeAllOther}>
              <LogOut className="w-3.5 h-3.5" /> Sign Out All Other Devices
            </Button>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {sessions.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium flex items-center gap-2">
                    <span>{s.ip_address || "Unknown IP"}</span>
                    {s.is_current && <Badge tone="green">Current Session</Badge>}
                    {s.is_revoked && <Badge tone="neutral">Revoked</Badge>}
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate max-w-lg">{s.user_agent}</div>
                </div>
                {!s.is_revoked && !s.is_current && (
                  <Button size="sm" variant="ghost" onClick={() => revokeSession(s.id)}>
                    Revoke
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "activity" && (
        <Card className="p-5 space-y-3 text-xs">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Shield className="w-4 h-4 text-indigo-500" /> Security Activity Log
          </h3>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {activity.length === 0 ? (
              <div className="text-zinc-500">No security activity recorded yet.</div>
            ) : (
              activity.map((a) => (
                <div key={a.id} className="py-2 flex items-center justify-between">
                  <span className="font-mono text-[11px]">{a.action}</span>
                  <span className="text-[11px] text-zinc-500">
                    {a.ip_address || ""} · {new Date(a.created_at).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {tab === "account" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold">Export Personal Account Data</h3>
            <p className="text-zinc-500">
              Download a JSON archive of your profile, memberships, login history, and notifications.
            </p>
            <Button size="sm" variant="secondary" onClick={exportMyData}>
              <Download className="w-3.5 h-3.5" /> Download Account JSON
            </Button>
          </Card>

          <Card className="p-5 space-y-3 border-rose-500/40">
            <h3 className="text-sm font-semibold text-rose-600 dark:text-rose-400">
              Permanent Account Deletion
            </h3>
            <p className="text-zinc-500">
              Blocked automatically if you are the sole owner of any multi-member workspace (transfer ownership first).
            </p>
            <Input
              type="password"
              placeholder="Enter password to confirm"
              value={deletePw}
              onChange={(e) => setDeletePw(e.target.value)}
            />
            <Button size="sm" variant="secondary" onClick={deleteAccount}>
              <Trash2 className="w-3.5 h-3.5 text-rose-500" /> Permanently Delete Account
            </Button>
          </Card>
        </div>
      )}
    </ModuleShell>
  );
};
