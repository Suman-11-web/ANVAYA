import React, { useEffect, useState } from "react";
import {
  Globe,
  ShieldCheck,
  Plus,
  RefreshCw,
  Trash2,
  Copy,
  Download,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Database,
  Play,
  RotateCw,
  Activity,
} from "lucide-react";
import { apiRequest, apiUrl } from "../../../lib/api";
import { useAppStore } from "../../../stores/appStore";
import { Badge, Button, Card, Input } from "../../../components/ui/Primitives";
import { ModuleHeader, ModuleShell } from "../../../components/ui/ModuleHeader";

/* ============================================================================
   4. CUSTOM DOMAINS (DNS TXT VERIFICATION + DIAGNOSTICS + ROUTING)
   ============================================================================ */
export const CustomDomainsPage: React.FC = () => {
  const { addToast, activeWorkspaceId } = useAppStore();
  const [domains, setDomains] = useState<any[]>([]);
  const [domainName, setDomainName] = useState("");
  const [targetType, setTargetType] = useState("workspace_portal");
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<any>(null);

  const load = () =>
    apiRequest("/api/v1/ecosystem/domains/")
      .then((r) => setDomains(r.results || r || []))
      .catch(() => {});

  useEffect(() => {
    load();
  }, [activeWorkspaceId]);

  const addDomain = async () => {
    if (!domainName.trim()) return;
    try {
      await apiRequest("/api/v1/ecosystem/domains/", {
        method: "POST",
        body: { domain: domainName.trim(), target_type: targetType },
      });
      setDomainName("");
      addToast("Domain registered — configure the TXT record below and verify DNS", "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Could not register domain", "error");
    }
  };

  const verifyDomain = async (id: string) => {
    setVerifyingId(id);
    try {
      const res = await apiRequest(`/api/v1/ecosystem/domains/${id}/verify/`, { method: "POST" });
      addToast(res.detail || `Verified: ${res.verified}`, res.verified ? "success" : "info");
      load();
    } catch (e: any) {
      addToast(e.message || "DNS verification failed", "error");
    } finally {
      setVerifyingId(null);
    }
  };

  const regenerateToken = async (id: string) => {
    try {
      await apiRequest(`/api/v1/ecosystem/domains/${id}/regenerate-token/`, { method: "POST" });
      addToast("Verification TXT token regenerated", "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Token regeneration failed", "error");
    }
  };

  const removeDomain = async (id: string) => {
    try {
      await apiRequest(`/api/v1/ecosystem/domains/${id}/`, { method: "DELETE" });
      addToast("Custom domain removed", "success");
      setDiagnostics(null);
      load();
    } catch (e: any) {
      addToast(e.message || "Delete failed", "error");
    }
  };

  const runDiagnostics = async (id: string) => {
    try {
      const res = await apiRequest(`/api/v1/ecosystem/domains/${id}/diagnostics/`);
      setDiagnostics(res);
    } catch (e: any) {
      addToast(e.message || "Diagnostics failed", "error");
    }
  };

  const copyText = (text: string) => {
    navigator.clipboard?.writeText(text);
    addToast("Copied to clipboard", "info");
  };

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Globe className="w-5 h-5" />}
        title="Custom Domains"
        subtitle="Connect branded subdomains with real DNS TXT ownership verification, diagnostics, and verified workspace routing."
        badge={<Badge tone="indigo">{domains.length} Configured</Badge>}
      />

      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <Input
            className="flex-1 min-w-[220px]"
            placeholder="e.g. forms.yourdomain.com"
            value={domainName}
            onChange={(e) => setDomainName(e.target.value)}
          />
          <select
            value={targetType}
            onChange={(e) => setTargetType(e.target.value)}
            className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
          >
            <option value="workspace_portal">Workspace Portal</option>
            <option value="form">Specific Published Form</option>
            <option value="application">Published Application</option>
          </select>
          <Button size="sm" onClick={addDomain}>
            <Plus className="w-3.5 h-3.5" /> Add Domain
          </Button>
        </div>
        <div className="text-[11px] text-zinc-500 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          Hosting note: On Vercel Free + PythonAnywhere Free, DNS TXT verification runs here, while HTTPS/TLS must be attached manually in Vercel Project Settings -&gt; Domains (CNAME -&gt; cname.vercel-dns.com).
        </div>
      </Card>

      <Card className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {domains.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            No custom domains added yet. Register a subdomain above to generate a DNS TXT verification token.
          </div>
        ) : (
          domains.map((d) => (
            <div key={d.id} className="p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm">{d.domain}</span>
                  <Badge tone={d.status === "verified" || d.status === "active" ? "green" : d.status === "failed" ? "amber" : "neutral"}>
                    {d.status}
                  </Badge>
                  <Badge tone="neutral">{d.target_type}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => verifyDomain(d.id)}
                    disabled={verifyingId === d.id}
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> {verifyingId === d.id ? "Checking..." : "Verify DNS"}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => runDiagnostics(d.id)}>
                    <Activity className="w-3.5 h-3.5" /> Diagnostics
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => regenerateToken(d.id)}>
                    <RotateCw className="w-3.5 h-3.5" /> New Token
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => removeDomain(d.id)}>
                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                  </Button>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    <strong className="text-zinc-500">TXT Host:</strong> {d.txt_record_host}
                  </span>
                  <button onClick={() => copyText(d.txt_record_host)} className="text-indigo-500 hover:underline">
                    <Copy className="w-3 h-3 inline" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="break-all">
                    <strong className="text-zinc-500">TXT Value:</strong> {d.verification_txt_token}
                  </span>
                  <button onClick={() => copyText(d.verification_txt_token)} className="text-indigo-500 hover:underline">
                    <Copy className="w-3 h-3 inline" />
                  </button>
                </div>
              </div>

              {d.last_error && (
                <div className="text-[11px] text-amber-600 dark:text-amber-400">{d.last_error}</div>
              )}
            </div>
          ))
        )}
      </Card>

      {diagnostics && (
        <Card className="p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">DNS & Hosting Diagnostics: {diagnostics.domain}</h3>
            <Button size="sm" variant="ghost" onClick={() => setDiagnostics(null)}>
              Close
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-1">
              <div className="font-semibold">TXT Lookup</div>
              <div className="font-mono text-[11px] text-zinc-500">Host: {diagnostics.dns_check?.txt_host}</div>
              <div className="text-[11px]">
                Records found: {(diagnostics.dns_check?.txt_records_found || []).length}
              </div>
              {diagnostics.dns_check?.txt_lookup_error && (
                <div className="text-[11px] text-amber-600">{diagnostics.dns_check.txt_lookup_error}</div>
              )}
            </div>
            <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-1">
              <div className="font-semibold">Resolved IPs & TLS</div>
              <div className="font-mono text-[11px] text-zinc-500">
                {(diagnostics.dns_check?.resolved_ips || []).join(", ") || "No A/AAAA records resolved"}
              </div>
              <div className="text-[11px]">
                Auto TLS from backend: {diagnostics.auto_tls_provisioning_supported ? "Supported" : "Manual via Vercel"}
              </div>
            </div>
          </div>
          <p className="text-[11px] text-zinc-500">{diagnostics.hosting_instructions}</p>
        </Card>
      )}
    </ModuleShell>
  );
};

/* ============================================================================
   5. PRIVACY & GOVERNANCE CENTER (CONSENTS + DSR + RETENTION + EXPORT)
   ============================================================================ */
type PrivacyTab = "overview" | "consents" | "dsr" | "retention" | "processors";

export const PrivacyCenterPage: React.FC = () => {
  const { addToast, activeWorkspaceId } = useAppStore();
  const [tab, setTab] = useState<PrivacyTab>("overview");
  const [data, setData] = useState<any>(null);
  const [cfg, setCfg] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  // Consents
  const [policies, setPolicies] = useState<any[]>([]);
  const [consents, setConsents] = useState<any[]>([]);
  const [polVersion, setPolVersion] = useState("1.0");
  const [polTitle, setPolTitle] = useState("Privacy & Data Processing Notice");
  const [polText, setPolText] = useState("");
  const [consentEmail, setConsentEmail] = useState("");

  // DSR
  const [dsrs, setDsrs] = useState<any[]>([]);
  const [dsrType, setDsrType] = useState("access");
  const [dsrEmail, setDsrEmail] = useState("");
  const [dsrDetails, setDsrDetails] = useState("");
  const [exportEmail, setExportEmail] = useState("");

  // Retention & Processors & Audit
  const [preview, setPreview] = useState<any>(null);
  const [retLogs, setRetLogs] = useState<any[]>([]);
  const [processors, setProcessors] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  const loadAll = async () => {
    try {
      const [pCenter, pPol, pCon, pDsr, pRet, pProc, pAud] = await Promise.all([
        apiRequest("/api/v1/ecosystem/privacy/"),
        apiRequest("/api/v1/ecosystem/privacy/policies/"),
        apiRequest("/api/v1/ecosystem/privacy/consents/"),
        apiRequest("/api/v1/ecosystem/privacy/dsr/"),
        apiRequest("/api/v1/ecosystem/privacy/retention/logs/"),
        apiRequest("/api/v1/ecosystem/privacy/processors/"),
        apiRequest("/api/v1/ecosystem/privacy/audit-logs/"),
      ]);
      setData(pCenter);
      setCfg(pCenter.config || pCenter);
      setPolicies(pPol.results || pPol || []);
      setConsents(pCon.results || pCon || []);
      setDsrs(pDsr.results || pDsr || []);
      setRetLogs(Array.isArray(pRet) ? pRet : []);
      setProcessors(pProc.processors || []);
      setAuditLogs(Array.isArray(pAud) ? pAud : []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAll();
  }, [activeWorkspaceId]);

  const saveConfig = async () => {
    if (!cfg) return;
    setSaving(true);
    try {
      await apiRequest("/api/v1/ecosystem/privacy/", {
        method: "PATCH",
        body: {
          response_retention_days: Number(cfg.response_retention_days),
          file_retention_days: Number(cfg.file_retention_days),
          require_explicit_consent: Boolean(cfg.require_explicit_consent),
          anonymize_ip_addresses: Boolean(cfg.anonymize_ip_addresses),
          allow_ai_processing: Boolean(cfg.allow_ai_processing),
          gdpr_enabled: Boolean(cfg.gdpr_enabled),
          dpdp_enabled: Boolean(cfg.dpdp_enabled),
          dpo_email: cfg.dpo_email || "",
        },
      });
      addToast("Privacy governance settings saved", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Failed to save settings", "error");
    } finally {
      setSaving(false);
    }
  };

  const createPolicy = async () => {
    if (!polText.trim()) {
      addToast("Enter consent policy text", "error");
      return;
    }
    try {
      await apiRequest("/api/v1/ecosystem/privacy/policies/", {
        method: "POST",
        body: { version: polVersion.trim() || "1.0", title: polTitle.trim(), policy_text: polText.trim(), is_active: true },
      });
      setPolText("");
      addToast("Consent policy version published", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Policy creation failed", "error");
    }
  };

  const recordConsent = async () => {
    if (!consentEmail.trim()) return;
    const activePol = policies.find((p) => p.is_active);
    try {
      await apiRequest("/api/v1/ecosystem/privacy/consents/", {
        method: "POST",
        body: {
          subject_email: consentEmail.trim(),
          policy_version: activePol?.id || null,
          consented: true,
        },
      });
      setConsentEmail("");
      addToast("Consent record stored", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Failed to record consent", "error");
    }
  };

  const withdrawConsent = async (id: string) => {
    try {
      await apiRequest(`/api/v1/ecosystem/privacy/consents/${id}/withdraw/`, { method: "POST" });
      addToast("Consent withdrawn", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Withdrawal failed", "error");
    }
  };

  const createDsr = async () => {
    if (!dsrEmail.trim()) return;
    try {
      await apiRequest("/api/v1/ecosystem/privacy/dsr/", {
        method: "POST",
        body: { request_type: dsrType, subject_email: dsrEmail.trim(), details: dsrDetails.trim() },
      });
      setDsrEmail("");
      setDsrDetails("");
      addToast("Data Subject Request logged (requires identity verification)", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Failed to create DSR", "error");
    }
  };

  const verifyDsr = async (d: any) => {
    try {
      await apiRequest(`/api/v1/ecosystem/privacy/dsr/${d.id}/verify/`, {
        method: "POST",
        body: { verification_token: d.verification_token },
      });
      addToast("Subject identity verified", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Verification failed", "error");
    }
  };

  const processDsr = async (d: any, decision: "complete" | "reject") => {
    try {
      await apiRequest(`/api/v1/ecosystem/privacy/dsr/${d.id}/process/`, {
        method: "POST",
        body: { decision, deletion_mode: "anonymize" },
      });
      addToast(`DSR ${decision === "complete" ? "processed" : "rejected"}`, "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Processing failed", "error");
    }
  };

  const exportSubject = async (format: "json" | "csv") => {
    if (!exportEmail.trim()) {
      addToast("Enter subject email to export", "error");
      return;
    }
    const token = localStorage.getItem("anvaya_access_token") || "";
    const wsId = localStorage.getItem("anvaya_workspace_id") || "";
    const url = apiUrl(
      `/api/v1/ecosystem/privacy/export-subject/?email=${encodeURIComponent(exportEmail.trim())}&export_format=${format}`
    );
    try {
      const resp = await fetch(url, {
        headers: { Authorization: `Bearer ${token}`, "X-Workspace-ID": wsId },
      });
      if (!resp.ok) throw new Error("Export failed");
      const blob = await resp.blob();
      const dl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = dl;
      a.download = `subject-export-${exportEmail.trim()}.${format}`;
      a.click();
      URL.revokeObjectURL(dl);
      addToast(`Subject data exported (${format.toUpperCase()})`, "success");
    } catch (e: any) {
      addToast(e.message || "Export failed", "error");
    }
  };

  const runRetentionPreview = async () => {
    try {
      const res = await apiRequest("/api/v1/ecosystem/privacy/retention/preview/", { method: "POST", body: {} });
      setPreview(res);
    } catch (e: any) {
      addToast(e.message || "Preview failed", "error");
    }
  };

  const runRetentionExecute = async () => {
    try {
      const res = await apiRequest("/api/v1/ecosystem/privacy/retention/execute/", { method: "POST", body: {} });
      addToast(
        `Retention purge complete: ${res.responses_affected} responses, ${res.files_affected} files removed`,
        "success"
      );
      setPreview(null);
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Retention execution failed", "error");
    }
  };

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<ShieldCheck className="w-5 h-5" />}
        title="Anvaya Privacy & Governance Center"
        subtitle="Versioned consent management, verified Data Subject Requests, subject data export, retention enforcement, and processor transparency."
        badge={<Badge tone="green">GDPR & India DPDP Tools</Badge>}
      />

      <div className="flex flex-wrap gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-2">
        {(
          [
            ["overview", "Overview & Policy"],
            ["consents", "Consents"],
            ["dsr", "DSR & Export"],
            ["retention", "Retention Purge"],
            ["processors", "Processors & Audit"],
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

      {tab === "overview" && data && cfg && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4">
              <div className="text-[11px] uppercase text-zinc-500">Active Consents</div>
              <div className="text-2xl font-bold mt-1">{data.dashboard?.active_consents ?? 0}</div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] uppercase text-zinc-500">Open DSRs</div>
              <div className="text-2xl font-bold mt-1">{data.dashboard?.open_dsr_count ?? 0}</div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] uppercase text-zinc-500">Retention Eligible</div>
              <div className="text-2xl font-bold mt-1">
                {(data.dashboard?.retention_eligible_responses ?? 0) + (data.dashboard?.retention_eligible_files ?? 0)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] uppercase text-zinc-500">Completed DSRs</div>
              <div className="text-2xl font-bold mt-1">{data.dashboard?.completed_dsr_count ?? 0}</div>
            </Card>
          </div>

          <Card className="p-6 space-y-4 max-w-2xl text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold mb-1">Response Retention (Days)</label>
                <Input
                  type="number"
                  min={1}
                  max={3650}
                  value={cfg.response_retention_days ?? 365}
                  onChange={(e) => setCfg({ ...cfg, response_retention_days: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">File Retention (Days)</label>
                <Input
                  type="number"
                  min={1}
                  max={3650}
                  value={cfg.file_retention_days ?? 180}
                  onChange={(e) => setCfg({ ...cfg, file_retention_days: Number(e.target.value) })}
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Data Protection Officer (DPO) Email</label>
              <Input
                type="email"
                placeholder="dpo@company.com"
                value={cfg.dpo_email || ""}
                onChange={(e) => setCfg({ ...cfg, dpo_email: e.target.value })}
              />
            </div>
            <div className="space-y-2.5 pt-2">
              {[
                ["require_explicit_consent", "Require explicit respondent consent before form submission"],
                ["anonymize_ip_addresses", "Anonymize respondent IP addresses before storage"],
                ["allow_ai_processing", "Allow optional AI processing on workspace responses"],
                ["gdpr_enabled", "Enable GDPR governance controls"],
                ["dpdp_enabled", "Enable India DPDP Act governance controls"],
              ].map(([field, label]) => (
                <label key={field} className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(cfg[field])}
                    onChange={(e) => setCfg({ ...cfg, [field]: e.target.checked })}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2">
              <Button size="sm" onClick={saveConfig} disabled={saving}>
                {saving ? "Saving..." : "Save Privacy Policy"}
              </Button>
            </div>
            <p className="text-[11px] text-zinc-500">{data.compliance_note}</p>
          </Card>
        </div>
      )}

      {tab === "consents" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold">Versioned Consent Policies</h3>
            <div className="grid grid-cols-3 gap-2">
              <Input placeholder="Version" value={polVersion} onChange={(e) => setPolVersion(e.target.value)} />
              <Input placeholder="Title" value={polTitle} onChange={(e) => setPolTitle(e.target.value)} className="col-span-2" />
            </div>
            <textarea
              rows={3}
              placeholder="Consent notice text..."
              value={polText}
              onChange={(e) => setPolText(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-2.5 text-xs"
            />
            <Button size="sm" onClick={createPolicy}>
              <Plus className="w-3.5 h-3.5" /> Publish Policy Version
            </Button>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 pt-2">
              {policies.map((p) => (
                <div key={p.id} className="py-2 space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      v{p.version} — {p.title}
                    </span>
                    <Badge tone={p.is_active ? "green" : "neutral"}>{p.is_active ? "Active" : "Archived"}</Badge>
                  </div>
                  <p className="text-[11px] text-zinc-500 line-clamp-2">{p.policy_text}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold">Subject Consent Records</h3>
            <div className="flex gap-2">
              <Input
                type="email"
                placeholder="subject@example.com"
                value={consentEmail}
                onChange={(e) => setConsentEmail(e.target.value)}
              />
              <Button size="sm" onClick={recordConsent}>
                Record Consent
              </Button>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {consents.length === 0 ? (
                <div className="py-4 text-zinc-500">No consent records logged yet.</div>
              ) : (
                consents.map((c) => (
                  <div key={c.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium">{c.subject_email}</div>
                      <div className="text-[11px] text-zinc-500">
                        {c.policy_ver ? `Policy v${c.policy_ver}` : "General"} ·{" "}
                        {c.withdrawn_at ? "Withdrawn" : c.consented ? "Consented" : "Declined"}
                      </div>
                    </div>
                    {!c.withdrawn_at && c.consented && (
                      <Button size="sm" variant="secondary" onClick={() => withdrawConsent(c.id)}>
                        Withdraw
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === "dsr" && (
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold">Log Data Subject Request (DSR)</h3>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={dsrType}
                  onChange={(e) => setDsrType(e.target.value)}
                  className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
                >
                  <option value="access">Access Request</option>
                  <option value="portability">Data Portability</option>
                  <option value="deletion">Erasure / Anonymization</option>
                  <option value="correction">Correction</option>
                  <option value="consent_withdrawal">Consent Withdrawal</option>
                </select>
                <Input
                  type="email"
                  placeholder="subject@example.com"
                  value={dsrEmail}
                  onChange={(e) => setDsrEmail(e.target.value)}
                />
              </div>
              <Input
                placeholder="Request details / notes"
                value={dsrDetails}
                onChange={(e) => setDsrDetails(e.target.value)}
              />
              <Button size="sm" onClick={createDsr}>
                <Plus className="w-3.5 h-3.5" /> Create DSR
              </Button>
            </Card>

            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold">Authorized Subject Data Export</h3>
              <p className="text-zinc-500">
                Export all matching form responses and consent records for a specific data subject.
              </p>
              <Input
                type="email"
                placeholder="subject@example.com"
                value={exportEmail}
                onChange={(e) => setExportEmail(e.target.value)}
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={() => exportSubject("json")}>
                  <Download className="w-3.5 h-3.5" /> Export JSON
                </Button>
                <Button size="sm" variant="secondary" onClick={() => exportSubject("csv")}>
                  <FileText className="w-3.5 h-3.5" /> Export CSV
                </Button>
              </div>
            </Card>
          </div>

          <Card className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {dsrs.length === 0 ? (
              <div className="p-8 text-center text-zinc-500">No Data Subject Requests recorded.</div>
            ) : (
              dsrs.map((d) => (
                <div key={d.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{d.subject_email}</span>
                      <Badge tone="indigo">{d.request_type}</Badge>
                      <Badge tone={d.status === "completed" ? "green" : d.status === "rejected" ? "neutral" : "amber"}>
                        {d.status}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {d.is_verified ? "Identity Verified" : "Pending Identity Verification"}
                      {d.resolution_notes ? ` · ${d.resolution_notes}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!d.is_verified && d.status === "pending_verification" && (
                      <Button size="sm" variant="secondary" onClick={() => verifyDsr(d)}>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verify Identity
                      </Button>
                    )}
                    {d.is_verified && d.status !== "completed" && d.status !== "rejected" && (
                      <>
                        <Button size="sm" onClick={() => processDsr(d, "complete")}>
                          Execute DSR
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => processDsr(d, "reject")}>
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {tab === "retention" && (
        <div className="space-y-5 text-xs">
          <Card className="p-5 space-y-4">
            <h3 className="text-sm font-semibold">Manual Retention Preview & Purge</h3>
            <p className="text-zinc-500">
              Preview responses and files older than your configured retention windows before permanently purging them and reclaiming workspace storage.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={runRetentionPreview}>
                <Database className="w-3.5 h-3.5" /> Preview Eligible Records
              </Button>
              <Button size="sm" onClick={runRetentionExecute}>
                <Play className="w-3.5 h-3.5" /> Execute Retention Purge
              </Button>
            </div>
            {preview && (
              <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-1">
                <div className="font-semibold">Dry-Run Preview Result</div>
                <div>
                  Responses eligible (&gt;{preview.response_retention_days}d): <strong>{preview.responses_eligible}</strong>
                </div>
                <div>
                  Files eligible (&gt;{preview.file_retention_days}d): <strong>{preview.files_eligible}</strong> (
                  {preview.bytes_reclaimable} bytes reclaimable)
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-2">
            <h3 className="text-sm font-semibold">Retention Execution Logs</h3>
            {retLogs.length === 0 ? (
              <div className="text-zinc-500">No retention runs executed yet.</div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {retLogs.map((l) => (
                  <div key={l.id} className="py-2 flex items-center justify-between">
                    <span>{l.notes}</span>
                    <span className="text-zinc-500 font-mono">
                      {l.responses_affected} resp · {l.files_affected} files · {l.bytes_reclaimed} B
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "processors" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold">Configured Data Processors</h3>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {processors.map((p) => (
                <div key={p.name} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{p.name}</span>
                    <Badge tone={p.configured ? "green" : "neutral"}>
                      {p.configured ? "Configured" : "Not Configured"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-zinc-500">{p.purpose}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold">Privacy Audit Trail</h3>
            {auditLogs.length === 0 ? (
              <div className="text-zinc-500">No privacy events logged yet.</div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {auditLogs.map((a) => (
                  <div key={a.id} className="py-2 flex items-center justify-between">
                    <span className="font-mono text-[11px]">{a.action}</span>
                    <span className="text-[11px] text-zinc-500">
                      {new Date(a.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </ModuleShell>
  );
};
