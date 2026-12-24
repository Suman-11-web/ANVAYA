import React, { useEffect, useState } from "react";
import {
  Code2,
  Key,
  Webhook,
  ExternalLink,
  Copy,
  RefreshCw,
  Plus,
  Play,
  BarChart3,
  ShieldAlert,
  Terminal,
  CheckCircle2,
  XCircle,
  RotateCw,
  Ban,
} from "lucide-react";
import { apiRequest, apiUrl } from "../../../lib/api";
import { useAppStore } from "../../../stores/appStore";
import { Badge, Button, Card, Input } from "../../../components/ui/Primitives";
import { ModuleHeader, ModuleShell } from "../../../components/ui/ModuleHeader";

const ALL_SCOPES = [
  "forms:read",
  "forms:write",
  "responses:read",
  "responses:write",
  "data:read",
  "data:write",
  "flows:read",
  "flows:trigger",
  "webhooks:read",
  "webhooks:write",
];

const WEBHOOK_EVENTS = [
  "form.submitted",
  "form.published",
  "record.created",
  "flow.completed",
  "webhook.test",
];

type DevTab = "keys" | "webhooks" | "playground" | "analytics" | "sdks";

export const DeveloperConsolePage: React.FC = () => {
  const { addToast, activeWorkspaceId } = useAppStore();
  const [tab, setTab] = useState<DevTab>("keys");

  // API Keys
  const [keys, setKeys] = useState<any[]>([]);
  const [keyName, setKeyName] = useState("");
  const [keyEnv, setKeyEnv] = useState<"live" | "test">("live");
  const [keyScopes, setKeyScopes] = useState<string[]>(["forms:read", "responses:read"]);
  const [keyExpiryDays, setKeyExpiryDays] = useState<string>("90");
  const [keyRateLimit, setKeyRateLimit] = useState<string>("120");
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [selectedKeyLogs, setSelectedKeyLogs] = useState<{ name: string; logs: any[] } | null>(null);

  // Webhooks
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [whName, setWhName] = useState("Form Events");
  const [whUrl, setWhUrl] = useState("");
  const [whEvents, setWhEvents] = useState<string[]>(["form.submitted"]);
  const [createdWhSecret, setCreatedWhSecret] = useState<string | null>(null);
  const [selectedDeliveries, setSelectedDeliveries] = useState<{ id: string; name: string; logs: any[] } | null>(null);

  // Playground
  const [pgMethod, setPgMethod] = useState("GET");
  const [pgPath, setPgPath] = useState("/api/v1/forms/");
  const [pgBody, setPgBody] = useState("{}");
  const [pgApiKey, setPgApiKey] = useState("");
  const [pgResult, setPgResult] = useState<any>(null);
  const [pgLoading, setPgLoading] = useState(false);

  // Analytics & SDKs
  const [analytics, setAnalytics] = useState<any>(null);
  const [sdkData, setSdkData] = useState<any>(null);
  const [sdkLang, setSdkLang] = useState<string>("curl");

  const loadAll = async () => {
    try {
      const [kRes, wRes, aRes, sRes] = await Promise.all([
        apiRequest("/api/v1/ecosystem/api-keys/"),
        apiRequest("/api/v1/ecosystem/webhooks/"),
        apiRequest("/api/v1/ecosystem/developer/analytics/"),
        apiRequest("/api/v1/ecosystem/developer/sdk-examples/"),
      ]);
      setKeys(kRes.results || kRes || []);
      setWebhooks(wRes.results || wRes || []);
      setAnalytics(aRes);
      setSdkData(sRes);
    } catch {
      // handled per-action
    }
  };

  useEffect(() => {
    loadAll();
  }, [activeWorkspaceId]);

  const copyText = (text: string) => {
    navigator.clipboard?.writeText(text);
    addToast("Copied to clipboard", "info");
  };

  const toggleScope = (scope: string) => {
    setKeyScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const toggleWhEvent = (ev: string) => {
    setWhEvents((prev) => (prev.includes(ev) ? prev.filter((e) => e !== ev) : [...prev, ev]));
  };

  const createKey = async () => {
    if (!keyName.trim()) {
      addToast("Enter a key label", "error");
      return;
    }
    try {
      const res = await apiRequest("/api/v1/ecosystem/api-keys/", {
        method: "POST",
        body: {
          name: keyName.trim(),
          environment: keyEnv,
          scopes: keyScopes.length ? keyScopes : ["forms:read"],
          rate_limit_per_min: Number(keyRateLimit) || 120,
          expires_in_days: keyExpiryDays ? Number(keyExpiryDays) : null,
        },
      });
      setCreatedToken(res.secret_once || null);
      setKeyName("");
      addToast("Scoped API key generated (shown once)", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Failed to create API key", "error");
    }
  };

  const rotateKey = async (id: string) => {
    try {
      const res = await apiRequest(`/api/v1/ecosystem/api-keys/${id}/rotate/`, { method: "POST" });
      setCreatedToken(res.secret_once || null);
      addToast("API key rotated — previous hash invalidated immediately", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Key rotation failed", "error");
    }
  };

  const revokeKey = async (id: string) => {
    try {
      await apiRequest(`/api/v1/ecosystem/api-keys/${id}/revoke/`, { method: "POST" });
      addToast("API key revoked", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Revocation failed", "error");
    }
  };

  const loadKeyLogs = async (k: any) => {
    try {
      const logs = await apiRequest(`/api/v1/ecosystem/api-keys/${k.id}/logs/`);
      setSelectedKeyLogs({ name: k.name, logs: Array.isArray(logs) ? logs : [] });
    } catch (e: any) {
      addToast(e.message || "Failed to load request logs", "error");
    }
  };

  const createWebhook = async () => {
    if (!whUrl.trim()) {
      addToast("Enter an HTTPS webhook URL", "error");
      return;
    }
    try {
      const res = await apiRequest("/api/v1/ecosystem/webhooks/", {
        method: "POST",
        body: {
          name: whName.trim() || "Webhook",
          url: whUrl.trim(),
          events: whEvents.length ? whEvents : ["form.submitted"],
        },
      });
      setCreatedWhSecret(res.signing_secret_once || null);
      setWhUrl("");
      addToast("Webhook endpoint registered with HMAC-SHA256 signing", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Webhook rejected (SSRF protection or permission check)", "error");
    }
  };

  const rotateWhSecret = async (id: string) => {
    try {
      const res = await apiRequest(`/api/v1/ecosystem/webhooks/${id}/rotate-secret/`, {
        method: "POST",
      });
      setCreatedWhSecret(res.signing_secret_once || null);
      addToast("Webhook signing secret rotated", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Secret rotation failed", "error");
    }
  };

  const testWebhook = async (ep: any) => {
    try {
      const res = await apiRequest(`/api/v1/ecosystem/webhooks/${ep.id}/test/`, { method: "POST" });
      addToast(
        res.success
          ? `Test delivered (${res.status_code}) in ${res.duration_ms}ms`
          : `Test delivery failed (${res.status_code || "network error"}): ${res.response_snippet || ""}`,
        res.success ? "success" : "info"
      );
      loadAll();
      loadDeliveries(ep);
    } catch (e: any) {
      addToast(e.message || "Webhook test failed", "error");
    }
  };

  const loadDeliveries = async (ep: any) => {
    try {
      const logs = await apiRequest(`/api/v1/ecosystem/webhooks/${ep.id}/deliveries/`);
      setSelectedDeliveries({ id: ep.id, name: ep.name, logs: Array.isArray(logs) ? logs : [] });
    } catch (e: any) {
      addToast(e.message || "Failed to load deliveries", "error");
    }
  };

  const retryDelivery = async (endpointId: string, deliveryLogId: string) => {
    try {
      const res = await apiRequest(
        `/api/v1/ecosystem/webhooks/${endpointId}/retry/${deliveryLogId}/`,
        { method: "POST" }
      );
      addToast(
        res.success
          ? `Retry #${res.attempt_number} succeeded (${res.status_code})`
          : `Retry #${res.attempt_number} failed (${res.status_code || "err"})`,
        res.success ? "success" : "info"
      );
      const ep = webhooks.find((w) => w.id === endpointId);
      if (ep) loadDeliveries(ep);
    } catch (e: any) {
      addToast(e.message || "Retry failed", "error");
    }
  };

  const toggleWebhookActive = async (ep: any) => {
    try {
      await apiRequest(`/api/v1/ecosystem/webhooks/${ep.id}/`, {
        method: "PATCH",
        body: { is_active: !ep.is_active },
      });
      addToast(ep.is_active ? "Webhook paused" : "Webhook enabled", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Failed to update webhook", "error");
    }
  };

  const runPlayground = async () => {
    setPgLoading(true);
    setPgResult(null);
    try {
      let parsedBody: any = undefined;
      if (["POST", "PATCH", "PUT"].includes(pgMethod) && pgBody.trim()) {
        parsedBody = JSON.parse(pgBody);
      }
      const res = await apiRequest("/api/v1/ecosystem/developer/playground/", {
        method: "POST",
        body: {
          method: pgMethod,
          path: pgPath.trim(),
          body: parsedBody,
          api_key: pgApiKey.trim() || undefined,
        },
      });
      setPgResult(res);
    } catch (e: any) {
      setPgResult({ error: e.message || "Request failed" });
    } finally {
      setPgLoading(false);
    }
  };

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Code2 className="w-5 h-5" />}
        title="Anvaya Developer Console"
        subtitle="SHA-256 scoped workspace API keys, SSRF-guarded HMAC webhooks, restricted API playground, real request analytics, and SDKs."
        badge={<Badge tone="indigo">REST v1</Badge>}
        actions={
          <div className="flex items-center gap-2">
            <a
              href={apiUrl("/api/schema/")}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            >
              OpenAPI JSON <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={apiUrl("/api/docs/")}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            >
              Swagger Docs <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        }
      />

      <div className="flex flex-wrap gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-2">
        {(
          [
            ["keys", "API Keys", Key],
            ["webhooks", "Webhooks", Webhook],
            ["playground", "API Playground", Terminal],
            ["analytics", "API Analytics", BarChart3],
            ["sdks", "SDKs & Examples", Code2],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              tab === id
                ? "bg-indigo-600 text-white"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {tab === "keys" && (
        <div className="space-y-5">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Generate Scoped API Key</h2>
              <Badge tone="neutral">{keys.filter((k) => k.is_active).length} active</Badge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <Input
                placeholder="Key label (e.g. CRM Sync)"
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                className="md:col-span-2"
              />
              <select
                value={keyEnv}
                onChange={(e) => setKeyEnv(e.target.value as "live" | "test")}
                className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              >
                <option value="live">Environment: Live</option>
                <option value="test">Environment: Test</option>
              </select>
              <Input
                type="number"
                min={1}
                max={365}
                placeholder="Expiry days"
                value={keyExpiryDays}
                onChange={(e) => setKeyExpiryDays(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-zinc-500">Enforced Scopes</div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_SCOPES.map((s) => {
                  const active = keyScopes.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleScope(s)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-mono border ${
                        active
                          ? "border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                          : "border-zinc-200 dark:border-zinc-800 text-zinc-500"
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <span>Rate limit / min:</span>
                <Input
                  type="number"
                  min={10}
                  max={1000}
                  value={keyRateLimit}
                  onChange={(e) => setKeyRateLimit(e.target.value)}
                  className="w-24"
                />
              </div>
              <Button size="sm" onClick={createKey}>
                <Plus className="w-3.5 h-3.5" /> Create Scoped Key
              </Button>
            </div>

            {createdToken && (
              <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-1.5">
                <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Copy this API key now — stored as a SHA-256 hash and never shown again:
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 break-all font-mono text-[11px]">{createdToken}</code>
                  <Button size="sm" variant="secondary" onClick={() => copyText(createdToken)}>
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </Card>

          <Card className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {keys.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                No workspace API keys created yet.
              </div>
            ) : (
              keys.map((k) => (
                <div key={k.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{k.name}</span>
                      <Badge tone={k.environment === "live" ? "indigo" : "amber"}>
                        {k.environment}
                      </Badge>
                      <Badge tone={k.is_active && !k.is_expired ? "green" : "neutral"}>
                        {!k.is_active ? "Revoked" : k.is_expired ? "Expired" : "Active"}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-zinc-500 font-mono">
                      {k.key_prefix}•••••••• · {k.request_count} reqs · {k.rate_limit_per_min}/min
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(k.scopes || []).map((s: string) => (
                        <span
                          key={s}
                          className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => loadKeyLogs(k)}>
                      Logs
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => rotateKey(k.id)}>
                      <RotateCw className="w-3.5 h-3.5" /> Rotate
                    </Button>
                    {k.is_active && (
                      <Button size="sm" variant="ghost" onClick={() => revokeKey(k.id)}>
                        <Ban className="w-3.5 h-3.5 text-rose-500" /> Revoke
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </Card>

          {selectedKeyLogs && (
            <Card className="p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Recent API Requests: {selectedKeyLogs.name}</span>
                <Button size="sm" variant="ghost" onClick={() => setSelectedKeyLogs(null)}>
                  Close
                </Button>
              </div>
              {selectedKeyLogs.logs.length === 0 ? (
                <div className="text-zinc-500">No requests logged for this key yet.</div>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {selectedKeyLogs.logs.map((l) => (
                    <div key={l.id} className="py-1.5 flex items-center justify-between font-mono text-[11px]">
                      <span>
                        <strong>{l.method}</strong> {l.path}
                      </span>
                      <span className="text-zinc-500">
                        HTTP {l.status_code} · {l.latency_ms}ms
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {tab === "webhooks" && (
        <div className="space-y-5">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Register HMAC-SHA256 Webhook</h2>
              <Badge tone="green">SSRF Guarded</Badge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <Input placeholder="Endpoint label" value={whName} onChange={(e) => setWhName(e.target.value)} />
              <Input
                placeholder="Enter HTTPS endpoint URL"
                value={whUrl}
                onChange={(e) => setWhUrl(e.target.value)}
                className="md:col-span-2"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {WEBHOOK_EVENTS.map((ev) => (
                <button
                  key={ev}
                  type="button"
                  onClick={() => toggleWhEvent(ev)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono border ${
                    whEvents.includes(ev)
                      ? "border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-500"
                  }`}
                >
                  {ev}
                </button>
              ))}
            </div>
            <Button size="sm" onClick={createWebhook}>
              <Plus className="w-3.5 h-3.5" /> Register Endpoint
            </Button>

            {createdWhSecret && (
              <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-1.5">
                <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Signing secret (shown once — verify X-Anvaya-Signature):
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 break-all font-mono text-[11px]">{createdWhSecret}</code>
                  <Button size="sm" variant="secondary" onClick={() => copyText(createdWhSecret)}>
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </Card>

          <Card className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {webhooks.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">No webhook endpoints registered.</div>
            ) : (
              webhooks.map((w) => (
                <div key={w.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{w.name}</span>
                      <Badge tone={w.is_active ? "green" : "neutral"}>
                        {w.is_active ? "Active" : "Paused"}
                      </Badge>
                      <span className="text-[11px] text-zinc-500">
                        {w.delivery_count} deliveries · {w.failure_count} failures
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 font-mono truncate">{w.url}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => testWebhook(w)}>
                      <Play className="w-3.5 h-3.5" /> Test
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => loadDeliveries(w)}>
                      Deliveries
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => rotateWhSecret(w.id)}>
                      <RotateCw className="w-3.5 h-3.5" /> Rotate Secret
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => toggleWebhookActive(w)}>
                      {w.is_active ? "Pause" : "Enable"}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </Card>

          {selectedDeliveries && (
            <Card className="p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Delivery Logs: {selectedDeliveries.name}</span>
                <Button size="sm" variant="ghost" onClick={() => setSelectedDeliveries(null)}>
                  Close
                </Button>
              </div>
              {selectedDeliveries.logs.length === 0 ? (
                <div className="text-zinc-500">No deliveries recorded yet.</div>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {selectedDeliveries.logs.map((d) => (
                    <div key={d.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          {d.success ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-rose-500" />
                          )}
                          <span>{d.event}</span>
                          <Badge tone={d.success ? "green" : "amber"}>
                            HTTP {d.status_code || "ERR"}
                          </Badge>
                          <span>Attempt #{d.attempt_number}</span>
                          <span>{d.duration_ms}ms</span>
                        </div>
                        {d.response_snippet && (
                          <div className="text-[11px] text-zinc-500 truncate max-w-xl">
                            {d.response_snippet}
                          </div>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => retryDelivery(selectedDeliveries.id, d.id)}
                      >
                        <RefreshCw className="w-3 h-3" /> Retry
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {tab === "playground" && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Restricted Internal API Playground</h2>
            <Badge tone="green">
              <ShieldAlert className="w-3 h-3 mr-1 inline" /> Zero-SSRF Allowlist
            </Badge>
          </div>
          <p className="text-zinc-500">
            Executes real authenticated requests strictly against approved internal Anvaya endpoints. External URLs are blocked.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
            <select
              value={pgMethod}
              onChange={(e) => setPgMethod(e.target.value)}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
            >
              {["GET", "POST", "PATCH", "DELETE"].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <Input
              value={pgPath}
              onChange={(e) => setPgPath(e.target.value)}
              placeholder="/api/v1/forms/"
              className="md:col-span-3 font-mono"
            />
            <Input
              value={pgApiKey}
              onChange={(e) => setPgApiKey(e.target.value)}
              placeholder="Optional X-Anvaya-Key"
              className="md:col-span-2 font-mono"
            />
          </div>
          {["POST", "PATCH", "PUT"].includes(pgMethod) && (
            <textarea
              rows={4}
              value={pgBody}
              onChange={(e) => setPgBody(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 font-mono text-[11px]"
            />
          )}
          <div className="flex flex-wrap gap-2 items-center">
            <Button size="sm" onClick={runPlayground} disabled={pgLoading}>
              <Play className="w-3.5 h-3.5" /> {pgLoading ? "Executing..." : "Send Request"}
            </Button>
            {["/api/v1/forms/", "/api/v1/data/tables/", "/api/v1/billing/subscription/", "/api/v1/health/"].map(
              (preset) => (
                <button
                  key={preset}
                  onClick={() => {
                    setPgMethod("GET");
                    setPgPath(preset);
                  }}
                  className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] hover:bg-zinc-50 dark:hover:bg-zinc-900"
                >
                  {preset}
                </button>
              )
            )}
          </div>
          {pgResult && (
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-950 text-zinc-100 p-4 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono">
                  {pgResult.method} {pgResult.path}
                </span>
                {pgResult.status_code && (
                  <Badge tone={pgResult.status_code < 400 ? "green" : "amber"}>
                    HTTP {pgResult.status_code} · {pgResult.latency_ms}ms
                  </Badge>
                )}
              </div>
              <pre className="text-[11px] overflow-x-auto max-h-80">
                {JSON.stringify(pgResult.response ?? pgResult, null, 2)}
              </pre>
            </div>
          )}
        </Card>
      )}

      {tab === "analytics" && analytics && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4">
              <div className="text-[11px] uppercase text-zinc-500">API Requests (30d)</div>
              <div className="text-2xl font-bold mt-1">{analytics.api_requests?.total ?? 0}</div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] uppercase text-zinc-500">Error Rate</div>
              <div className="text-2xl font-bold mt-1">{analytics.api_requests?.error_rate_pct ?? 0}%</div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] uppercase text-zinc-500">Avg Latency</div>
              <div className="text-2xl font-bold mt-1">{analytics.api_requests?.avg_latency_ms ?? 0} ms</div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] uppercase text-zinc-500">Webhook Success</div>
              <div className="text-2xl font-bold mt-1">{analytics.webhooks?.success_rate_pct ?? 0}%</div>
            </Card>
          </div>
          <Card className="p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold">Recent API Key Requests</h3>
            {(analytics.api_requests?.recent_logs || []).length === 0 ? (
              <div className="text-zinc-500">No API key requests logged in the last 30 days.</div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {analytics.api_requests.recent_logs.map((r: any) => (
                  <div key={r.id} className="py-2 flex items-center justify-between font-mono text-[11px]">
                    <span>
                      <strong>{r.method}</strong> {r.path} ({r.api_key__name || "Key"})
                    </span>
                    <span className="text-zinc-500">
                      HTTP {r.status_code} · {r.latency_ms}ms
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "sdks" && sdkData && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {Object.keys(sdkData.examples || {}).map((lang) => (
                <button
                  key={lang}
                  onClick={() => setSdkLang(lang)}
                  className={`px-3 py-1 rounded-md text-xs font-medium capitalize ${
                    sdkLang === lang
                      ? "bg-indigo-600 text-white"
                      : "bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => copyText(sdkData.examples?.[sdkLang] || "")}
            >
              <Copy className="w-3.5 h-3.5" /> Copy Snippet
            </Button>
          </div>
          <pre className="p-4 rounded-lg bg-zinc-950 text-zinc-100 font-mono text-[11px] overflow-x-auto">
            {sdkData.examples?.[sdkLang] || ""}
          </pre>
        </Card>
      )}
    </ModuleShell>
  );
};
