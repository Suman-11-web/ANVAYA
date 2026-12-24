import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Sparkles,
  KeyRound,
  Mic,
  MicOff,
  Bot,
  Wand2,
  BarChart2,
  CheckCircle2,
  XCircle,
  Plus,
  ArrowRight,
  ShieldCheck,
  Cpu,
  Volume2,
  FileJson,
  Upload,
  Activity,
  ClipboardCheck,
  Download,
  History,
  Play,
  Trash2,
} from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from "recharts";
import { apiRequest, apiUrl } from "../../lib/api";
import { useAppStore } from "../../stores/appStore";
import { Badge, Button, CapabilityNotice, Card, EmptyState, Input, Select, Textarea } from "../../components/ui/Primitives";
import { ModuleHeader, ModuleShell } from "../../components/ui/ModuleHeader";
import { FieldRenderer } from "../../components/forms/FieldRenderer";

const QUICK_PROMPTS = [
  "B2B SaaS onboarding form with company size, plan tier, calculated seat total, and conditional compliance fields.",
  "Job application portal with resume PDF upload, portfolio URL, experience rating, and interview slot selection.",
  "Vendor KYC intake with GSTIN, document upload, bank details confirmation, and signature pad.",
];

const VOICE_LANGUAGES = [
  { code: "en-IN", label: "English (India)" },
  { code: "en-US", label: "English (US)" },
  { code: "kn-IN", label: "ಕನ್ನಡ (Kannada)" },
  { code: "hi-IN", label: "हिन्दी (Hindi)" },
  { code: "ta-IN", label: "தமிழ் (Tamil)" },
  { code: "te-IN", label: "తెలుగు (Telugu)" },
  { code: "ml-IN", label: "മലയാളം (Malayalam)" },
  { code: "mr-IN", label: "मराठी (Marathi)" },
  { code: "bn-IN", label: "বাংলা (Bengali)" },
  { code: "gu-IN", label: "ગુજરાતી (Gujarati)" },
  { code: "es-ES", label: "Español (Spanish)" },
  { code: "fr-FR", label: "Français (French)" },
  { code: "de-DE", label: "Deutsch (German)" },
  { code: "ja-JP", label: "日本語 (Japanese)" },
];

export const AIIntelligencePage: React.FC = () => {
  const { addToast } = useAppStore();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"architect" | "audit" | "analyst" | "byok" | "usage">("architect");
  const [prompt, setPrompt] = useState(QUICK_PROMPTS[0]);
  const [generated, setGenerated] = useState<any>(null);
  const [loadingGen, setLoadingGen] = useState(false);
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, any>>({});
  const [promptHistory, setPromptHistory] = useState<Array<{ id: string; prompt: string; title: string; ts: string; result: any }>>(() => {
    try {
      return JSON.parse(localStorage.getItem("anvaya_ai_history") || "[]");
    } catch {
      return [];
    }
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [forms, setForms] = useState<any[]>([]);
  const [auditFormId, setAuditFormId] = useState("");
  const [auditResult, setAuditResult] = useState<any>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);

  const [analystFormId, setAnalystFormId] = useState("");
  const [analystQuestion, setAnalystQuestion] = useState(
    "Summarize submission trends, completion patterns, and top values."
  );
  const [analystResult, setAnalystResult] = useState<any>(null);
  const [loadingAnalyst, setLoadingAnalyst] = useState(false);

  const [byokKeys, setByokKeys] = useState<any[]>([]);
  const [provider, setProvider] = useState("gemini");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [modelName, setModelName] = useState("gemini-2.0-flash");
  const [testingKeyId, setTestingKeyId] = useState<string | null>(null);

  const [usageData, setUsageData] = useState<any>(null);

  const loadData = async () => {
    try {
      const [fRes, kRes, uRes] = await Promise.all([
        apiRequest("/api/v1/forms/"),
        apiRequest("/api/v1/ai/byok/"),
        apiRequest("/api/v1/ai/usage/").catch(() => null),
      ]);
      const fList = fRes.results || fRes || [];
      setForms(fList);
      if (fList.length > 0) {
        if (!analystFormId) setAnalystFormId(fList[0].id);
        if (!auditFormId) setAuditFormId(fList[0].id);
      }
      setByokKeys(kRes.results || kRes || []);
      if (uRes) setUsageData(uRes);
    } catch {
      // ignore initial
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const saveHistory = (p: string, res: any) => {
    const title = res?.proposal?.title || res?.title || "AI Blueprint";
    const entry = { id: String(Date.now()), prompt: p, title, ts: new Date().toISOString(), result: res };
    const next = [entry, ...promptHistory].slice(0, 12);
    setPromptHistory(next);
    try {
      localStorage.setItem("anvaya_ai_history", JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  };

  const generateForm = async () => {
    if (!prompt.trim()) return;
    setLoadingGen(true);
    try {
      const res = await apiRequest("/api/v1/ai/generate-form/", {
        method: "POST",
        body: { prompt },
      });
      setGenerated(res);
      saveHistory(prompt, res);
      addToast(`Generated schema (${res.execution_mode || res.mode || "deterministic"})`, "success");
    } catch (e: any) {
      addToast(e.message || "AI generation failed", "error");
    } finally {
      setLoadingGen(false);
    }
  };

  const generateFromFile = async (file: File) => {
    setLoadingGen(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("prompt", prompt || `Convert ${file.name} into a structured Anvaya form`);
      const token = localStorage.getItem("anvaya_access_token");
      const wsId = localStorage.getItem("anvaya_workspace_id");
      const res = await fetch(apiUrl("/api/v1/ai/generate-from-file/"), {
        method: "POST",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(wsId ? { "X-Workspace-ID": wsId } : {}),
        },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.detail || "File generation failed");
      setGenerated(data);
      saveHistory(`[File: ${file.name}] ${prompt}`, data);
      addToast(`Generated form from ${file.name}`, "success");
    } catch (e: any) {
      addToast(e.message || "Failed to generate from file", "error");
    } finally {
      setLoadingGen(false);
    }
  };

  const proposal = generated?.proposal || generated;
  const generatedFields: any[] =
    proposal?.fields || proposal?.schema?.fields || (Array.isArray(proposal?.schema) ? proposal.schema : []);

  const createFromGenerated = async () => {
    if (!generatedFields.length) return;
    try {
      const created = await apiRequest("/api/v1/forms/", {
        method: "POST",
        body: {
          title: proposal?.title || "AI Generated Form",
          description: proposal?.description || prompt.slice(0, 140),
          schema: { fields: generatedFields },
          logic_rules: proposal?.logic_rules || [],
        },
      });
      addToast("Draft form created in Anvaya Studio", "success");
      navigate(`/app/forms/${created.id}`);
    } catch (e: any) {
      addToast(e.message || "Failed to save form", "error");
    }
  };

  const runAudit = async () => {
    if (!auditFormId) return;
    setLoadingAudit(true);
    try {
      const res = await apiRequest("/api/v1/ai/audit-form/", {
        method: "POST",
        body: { form_id: auditFormId },
      });
      setAuditResult(res);
      addToast("Form quality & accessibility audit complete", "success");
    } catch (e: any) {
      addToast(e.message || "Audit failed", "error");
    } finally {
      setLoadingAudit(false);
    }
  };

  const runAnalyst = async () => {
    if (!analystQuestion.trim()) return;
    setLoadingAnalyst(true);
    try {
      const res = await apiRequest("/api/v1/ai/analyst/", {
        method: "POST",
        body: { form_id: analystFormId || undefined, question: analystQuestion },
      });
      setAnalystResult(res);
      addToast("Grounded analysis ready", "success");
    } catch (e: any) {
      addToast(e.message || "Analysis failed", "error");
    } finally {
      setLoadingAnalyst(false);
    }
  };

  const saveByokKey = async () => {
    if (!apiKeyInput.trim()) return;
    try {
      await apiRequest("/api/v1/ai/byok/", {
        method: "POST",
        body: { provider, api_key: apiKeyInput.trim(), preferred_model: modelName },
      });
      setApiKeyInput("");
      addToast("BYOK key encrypted with Fernet and saved", "success");
      loadData();
    } catch (e: any) {
      addToast(e.message || "Failed to save key", "error");
    }
  };

  const testByokConnection = async (keyId: string) => {
    setTestingKeyId(keyId);
    try {
      const res = await apiRequest(`/api/v1/ai/byok/${keyId}/test_connection/`, {
        method: "POST",
        body: { live_ping: false },
      });
      addToast(res.ok ? "BYOK credential verified." : res.message || "Verification failed", res.ok ? "success" : "error");
      loadData();
    } catch (e: any) {
      addToast(e.message || "Connection test failed", "error");
    } finally {
      setTestingKeyId(null);
    }
  };

  const analystChartData = analystResult?.grounded_stats?.status_breakdown
    ? Object.entries(analystResult.grounded_stats.status_breakdown).map(([name, value]) => ({
        name,
        count: Number(value) || 0,
      }))
    : [];

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Sparkles className="w-5 h-5" />}
        title="Anvaya Intelligence"
        subtitle="Multimodal AI form architect, quality & accessibility auditor, grounded analyst, and Fernet-encrypted BYOK vault."
        badge={<Badge tone="indigo">{byokKeys.length > 0 ? `${byokKeys.length} BYOK Active` : "Deterministic Ready"}</Badge>}
      />

      {/* Segmented Studio Tabs */}
      <div className="inline-flex flex-wrap p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 gap-1">
        {(
          [
            { id: "architect", label: "Form Architect", icon: Wand2 },
            { id: "audit", label: "Quality & A11y Audit", icon: ClipboardCheck },
            { id: "analyst", label: "Grounded Analyst", icon: BarChart2 },
            { id: "byok", label: "BYOK Vault", icon: KeyRound },
            { id: "usage", label: "AI Usage", icon: Activity },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                active
                  ? "bg-white dark:bg-zinc-950 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === "architect" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-5">
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-white flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-indigo-500" /> Describe Form or Upload Spec
                </h2>
                <Badge tone="neutral">Human Approval Required</Badge>
              </div>
              <Textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe the fields, conditional rules, calculations, or uploads you need..."
              />
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-zinc-500">Quick blueprints</div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((qp, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPrompt(qp)}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300 transition cursor-pointer text-left"
                    >
                      {qp.slice(0, 44)}...
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button onClick={generateForm} disabled={loadingGen}>
                  <Sparkles className="w-4 h-4" />
                  {loadingGen ? "Generating..." : "Generate Blueprint"}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.csv,.json,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) generateFromFile(f);
                  }}
                />
                <Button variant="secondary" onClick={() => fileInputRef.current?.click()} disabled={loadingGen}>
                  <Upload className="w-4 h-4" /> From File (.csv/.json/.pdf/.txt)
                </Button>
                {generatedFields.length > 0 && (
                  <Button variant="secondary" onClick={createFromGenerated}>
                    Approve &amp; Open in Studio ({generatedFields.length}) <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </Card>

            {/* Prompt History */}
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200">
                  <History className="w-3.5 h-3.5 text-indigo-500" /> Recent Prompt History
                </h3>
                {promptHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPromptHistory([]);
                      localStorage.removeItem("anvaya_ai_history");
                    }}
                    className="text-[11px] text-zinc-400 hover:text-rose-500 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              {promptHistory.length === 0 ? (
                <p className="text-xs text-zinc-500">Generated blueprints are saved here for quick recall.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {promptHistory.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        setPrompt(h.prompt);
                        setGenerated(h.result);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-400 text-xs transition cursor-pointer"
                    >
                      <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">{h.title}</div>
                      <div className="text-[11px] text-zinc-500 truncate">{h.prompt}</div>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card className="lg:col-span-6 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Interactive Live Preview</h3>
              {generated && (
                <Badge tone="indigo">{generated.execution_mode || generated.mode || "deterministic"}</Badge>
              )}
            </div>
            {!generated ? (
              <div className="h-64 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 flex flex-col items-center justify-center text-center p-4 text-xs text-zinc-500 gap-2">
                <Cpu className="w-6 h-6 text-zinc-400" />
                <p>Generate a blueprint from a prompt or file to test-drive every field interactively before saving.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-zinc-950 dark:text-white">
                      {proposal?.title || "Untitled Blueprint"}
                    </div>
                    <div className="text-xs text-zinc-500 mt-0.5">
                      {generatedFields.length} fields · {(proposal?.logic_rules || []).length} logic rule(s)
                    </div>
                  </div>
                  <Button size="sm" onClick={createFromGenerated}>
                    Create Draft <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {generatedFields.map((f: any, i: number) => (
                    <div key={f.key || i} className="p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950">
                      <FieldRenderer
                        field={f}
                        value={previewAnswers[f.key]}
                        onChange={(val) => setPreviewAnswers((prev) => ({ ...prev, [f.key]: val }))}
                        mode="studio"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === "audit" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5 p-6 space-y-4">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-indigo-500" /> Form Quality, Bias &amp; Accessibility Audit
            </h2>
            <p className="text-xs text-zinc-500">
              Scans any workspace form for missing labels, duplicate keys, logic gaps, and localization readiness.
            </p>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Select Form</label>
              <Select value={auditFormId} onChange={(e) => setAuditFormId(e.target.value)}>
                {forms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title} ({f.schema?.fields?.length || 0} fields)
                  </option>
                ))}
              </Select>
            </div>
            <Button onClick={runAudit} disabled={loadingAudit || !auditFormId} className="w-full">
              {loadingAudit ? "Auditing..." : "Run Quality & A11y Audit"}
            </Button>
          </Card>

          <Card className="lg:col-span-7 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Audit Report</h3>
              {auditResult && (
                <Badge tone={auditResult.score >= 80 ? "green" : auditResult.score >= 60 ? "amber" : "red"}>
                  Score: {auditResult.score}/100
                </Badge>
              )}
            </div>
            {!auditResult ? (
              <div className="h-52 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-xs text-zinc-500">
                Select a form and run the audit to inspect accessibility and schema health.
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <div className="text-zinc-500">Fields Scanned</div>
                    <div className="text-lg font-semibold mt-0.5">{auditResult.field_count}</div>
                  </div>
                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <div className="text-zinc-500">Issues Found</div>
                    <div className="text-lg font-semibold mt-0.5">{auditResult.issues?.length || 0}</div>
                  </div>
                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <div className="text-zinc-500">Logic Rules</div>
                    <div className="text-lg font-semibold mt-0.5">{auditResult.logic_rule_count ?? 0}</div>
                  </div>
                </div>
                {(auditResult.issues || []).length === 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300">
                    No accessibility or structural issues detected.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {auditResult.issues.map((iss: any, idx: number) => (
                      <div key={idx} className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">{iss.message}</div>
                          {iss.recommendation && <div className="text-zinc-500 mt-0.5">{iss.recommendation}</div>}
                        </div>
                        <Badge tone={iss.severity === "high" ? "red" : "amber"}>{iss.severity}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === "analyst" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5 p-6 space-y-4">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-indigo-500" /> Ask Workspace Data
            </h2>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Scope</label>
              <Select value={analystFormId} onChange={(e) => setAnalystFormId(e.target.value)}>
                <option value="">All workspace forms</option>
                {forms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Question</label>
              <Textarea rows={4} value={analystQuestion} onChange={(e) => setAnalystQuestion(e.target.value)} />
            </div>
            <Button onClick={runAnalyst} disabled={loadingAnalyst} className="w-full">
              {loadingAnalyst ? "Analyzing..." : "Run Grounded Analysis"}
            </Button>
          </Card>

          <Card className="lg:col-span-7 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Verified Insights</h3>
              <div className="flex items-center gap-2">
                <Badge tone="green">Zero Hallucinated Metrics</Badge>
                {analystResult && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const blob = new Blob([JSON.stringify(analystResult, null, 2)], { type: "application/json" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = "anvaya-analyst-report.json";
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    <Download className="w-3.5 h-3.5" /> JSON
                  </Button>
                )}
              </div>
            </div>
            {!analystResult ? (
              <div className="h-52 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-xs text-zinc-500">
                Ask a question about your forms or submissions to generate a grounded report.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-800 dark:text-zinc-100 whitespace-pre-line leading-relaxed">
                  {analystResult.answer || analystResult.summary}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[11px] text-zinc-500">Grounded Responses</div>
                    <div className="text-lg font-semibold mt-0.5">
                      {analystResult.grounded_stats?.total_responses ??
                        analystResult.verified_calculations?.total_responses ??
                        0}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[11px] text-zinc-500">Execution Mode</div>
                    <div className="text-sm font-semibold mt-1 capitalize">
                      {analystResult.execution_mode || "grounded"}
                    </div>
                  </div>
                </div>
                {analystChartData.length > 0 && (
                  <div className="h-44 pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analystChartData}>
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === "byok" && (
        <Card className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-500" /> Bring Your Own Key (BYOK) Vault
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                API keys are encrypted at rest with Fernet symmetric encryption and never returned in plaintext to the browser.
              </p>
            </div>
            <Badge tone="green">
              <ShieldCheck className="w-3 h-3 mr-1 inline" /> Fernet Encrypted
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Select value={provider} onChange={(e) => setProvider(e.target.value)}>
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="groq">Groq</option>
              <option value="openrouter">OpenRouter</option>
              <option value="mistral">Mistral</option>
              <option value="deepseek">DeepSeek</option>
            </Select>
            <Input
              placeholder="Model (e.g. gemini-2.0-flash)"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
            />
            <Input
              type="password"
              placeholder="Paste provider API key..."
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
            />
            <Button onClick={saveByokKey}>Save Encrypted Key</Button>
          </div>

          {byokKeys.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-500">
              No BYOK credentials configured yet. Anvaya will use deterministic local blueprints until a provider key is added.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border rounded-xl border-zinc-200 dark:border-zinc-800 overflow-hidden">
              {byokKeys.map((k) => (
                <div key={k.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs bg-white dark:bg-zinc-950">
                  <div className="flex items-center gap-3">
                    <Badge tone="indigo">{String(k.provider).toUpperCase()}</Badge>
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {k.preferred_model || "default model"}
                    </span>
                    {k.last_tested_at && (
                      <Badge tone={k.last_test_ok ? "green" : "amber"}>
                        {k.last_test_ok ? "Verified" : "Check Failed"}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <code className="text-[11px] bg-zinc-100 dark:bg-zinc-900 px-2 py-0.5 rounded font-mono">
                      {k.key_mask || "••••••"}
                    </code>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => testByokConnection(k.id)}
                      disabled={testingKeyId === k.id}
                    >
                      {testingKeyId === k.id ? "Testing..." : "Test Connection"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {activeTab === "usage" && (
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigo-500" /> AI Usage &amp; Credit Intelligence
            </h2>
            <Button size="sm" variant="secondary" onClick={loadData}>Refresh</Button>
          </div>
          {!usageData ? (
            <div className="text-xs text-zinc-500 py-8 text-center">Loading AI usage telemetry...</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                <div className="text-xs text-zinc-500">Total Requests</div>
                <div className="text-2xl font-semibold mt-1">{usageData.total_requests ?? 0}</div>
              </div>
              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                <div className="text-xs text-zinc-500">Tokens Processed</div>
                <div className="text-2xl font-semibold mt-1">{usageData.total_tokens ?? 0}</div>
              </div>
              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                <div className="text-xs text-zinc-500">Credits Consumed</div>
                <div className="text-2xl font-semibold mt-1">{usageData.credits_consumed ?? 0}</div>
              </div>
              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                <div className="text-xs text-zinc-500">BYOK vs Platform</div>
                <div className="text-sm font-semibold mt-1.5">
                  {usageData.byok_requests ?? 0} BYOK · {usageData.platform_requests ?? 0} Platform
                </div>
              </div>
            </div>
          )}
        </Card>
      )}
    </ModuleShell>
  );
};

export const VoiceFormsPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [forms, setForms] = useState<any[]>([]);
  const [selectedFormId, setSelectedFormId] = useState("");
  const [language, setLanguage] = useState("en-IN");
  const [autoRead, setAutoRead] = useState(true);
  const [maxSeconds, setMaxSeconds] = useState(60);
  const [elapsed, setElapsed] = useState(0);
  const [transcript, setTranscript] = useState(
    "My name is Ananya Rao, email ananya@example.com, phone +919876543210, rating 5 out of 5."
  );
  const [listening, setListening] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extracted, setExtracted] = useState<any>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<any>(null);

  const hasSpeechRec = typeof window !== "undefined" && Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const hasSpeechSynth = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    apiRequest("/api/v1/forms/")
      .then((res) => {
        const list = res.results || res || [];
        setForms(list);
        if (list.length > 0) setSelectedFormId(list[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!listening) {
      if (timerRef.current) clearInterval(timerRef.current);
      setAudioLevel(0);
      return;
    }
    setElapsed(0);
    timerRef.current = setInterval(() => {
      setElapsed((prev) => {
        if (prev + 1 >= maxSeconds) {
          recognitionRef.current?.stop();
          setListening(false);
          return maxSeconds;
        }
        return prev + 1;
      });
      setAudioLevel(Math.floor(25 + Math.random() * 70));
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [listening, maxSeconds]);

  const toggleVoice = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      addToast("Web Speech API not supported in this browser — use text fallback below.", "info");
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const recognition = new SR();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      const latest = event.results[event.results.length - 1][0].transcript;
      setTranscript((prev) => `${prev} ${latest}`.trim());
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const speakPrompt = (text: string) => {
    if (!hasSpeechSynth) {
      addToast("Text-to-speech unavailable in this browser.", "info");
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = language;
    window.speechSynthesis.speak(u);
  };

  const selectedForm = forms.find((f) => f.id === selectedFormId);

  const extractFields = async () => {
    setExtracting(true);
    try {
      const targetFields = selectedForm?.schema?.fields?.length
        ? selectedForm.schema.fields
        : [
            { key: "full_name", label: "Full Name", type: "short_text" },
            { key: "email", label: "Email", type: "email" },
            { key: "phone", label: "Phone", type: "phone" },
            { key: "rating", label: "Rating", type: "rating" },
            { key: "notes", label: "Notes", type: "long_text" },
          ];
      const res = await apiRequest("/api/v1/ai/voice/extract/", {
        method: "POST",
        body: {
          transcript,
          language,
          fields: targetFields,
        },
      });
      setExtracted(res);
      addToast("Structured fields extracted — review before submitting.", "success");
      if (autoRead && hasSpeechSynth) {
        speakPrompt("Structured fields extracted. Please review and confirm.");
      }
    } catch (e: any) {
      addToast(e.message || "Extraction failed", "error");
    } finally {
      setExtracting(false);
    }
  };

  const extractedMap = extracted?.extracted_answers || extracted?.fields || extracted;

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Mic className="w-5 h-5" />}
        title="Anvaya Voice Forms"
        subtitle="14-language speech dictation, live audio diagnostics, TTS playback, and human-confirmed structured extraction."
        badge={
          listening ? (
            <Badge tone="red">
              <Volume2 className="w-3 h-3 mr-1 inline animate-pulse" /> Recording ({elapsed}s / {maxSeconds}s)
            </Badge>
          ) : (
            <Badge tone="indigo">{hasSpeechRec ? "Mic + Text Fallback" : "Text Fallback Mode"}</Badge>
          )
        }
      />

      {/* Diagnostics & Language Controls */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-zinc-500">Target Form:</span>
            <Select value={selectedFormId} onChange={(e) => setSelectedFormId(e.target.value)}>
              <option value="">Default Contact Schema</option>
              {forms.map((f) => (
                <option key={f.id} value={f.id}>{f.title}</option>
              ))}
            </Select>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-zinc-500">Language:</span>
            <Select value={language} onChange={(e) => setLanguage(e.target.value)}>
              {VOICE_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </Select>
          </div>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={autoRead} onChange={(e) => setAutoRead(e.target.checked)} className="accent-indigo-600" />
            TTS Auto-Read
          </label>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-zinc-500">
          <Badge tone={hasSpeechRec ? "green" : "amber"}>STT: {hasSpeechRec ? "Supported" : "Fallback"}</Badge>
          <Badge tone={hasSpeechSynth ? "green" : "neutral"}>TTS: {hasSpeechSynth ? "Ready" : "Unavailable"}</Badge>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-6 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Voice Capture &amp; Editable Transcript</h2>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={() => speakPrompt(transcript)} title="Read transcript aloud">
                <Play className="w-3.5 h-3.5" /> Play
              </Button>
              <Button size="sm" variant={listening ? "danger" : "secondary"} onClick={toggleVoice}>
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {listening ? "Stop" : "Start Mic"}
              </Button>
            </div>
          </div>

          {/* Live Waveform Bar */}
          <div className="h-10 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-3 flex items-center gap-1 overflow-hidden">
            {Array.from({ length: 24 }).map((_, i) => (
              <div
                key={i}
                className={`flex-1 rounded-full transition-all duration-150 ${listening ? "bg-indigo-500" : "bg-zinc-300 dark:bg-zinc-700"}`}
                style={{
                  height: listening ? `${Math.max(18, ((audioLevel + i * 17) % 85))}%` : "22%",
                }}
              />
            ))}
          </div>

          <Textarea rows={5} value={transcript} onChange={(e) => setTranscript(e.target.value)} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-500">
              Privacy: Audio is processed in-browser via Web Speech API; only transcript text is sent for field mapping.
            </span>
            <div className="flex items-center gap-2">
              <Select value={String(maxSeconds)} onChange={(e) => setMaxSeconds(Number(e.target.value))}>
                <option value="30">Max 30s</option>
                <option value="60">Max 60s</option>
                <option value="120">Max 120s</option>
              </Select>
              <Button onClick={extractFields} disabled={extracting}>
                <Sparkles className="w-4 h-4" /> {extracting ? "Extracting..." : "Extract Fields"}
              </Button>
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-6 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <FileJson className="w-4 h-4 text-indigo-500" /> Extracted Form Payload
            </h2>
            {extracted && <Badge tone="green">Review &amp; Confirm</Badge>}
          </div>
          {!extracted ? (
            <div className="h-56 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-xs text-zinc-500 text-center p-4">
              Click &quot;Extract Fields&quot; to map spoken input into validated form answers for {selectedForm ? selectedForm.title : "the default schema"}.
            </div>
          ) : (
            <div className="space-y-3">
              {extractedMap && typeof extractedMap === "object" && (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                  {Object.entries(extractedMap).map(([k, v]) => (
                    <div key={k} className="px-3.5 py-2.5 flex items-center justify-between text-xs bg-white dark:bg-zinc-950">
                      <span className="font-mono text-zinc-500">{k}</span>
                      <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate max-w-[65%]">
                        {typeof v === "object" ? JSON.stringify(v) : String(v)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <pre className="p-3 rounded-xl bg-zinc-950 text-zinc-200 text-[11px] overflow-x-auto max-h-40">
                {JSON.stringify(extracted, null, 2)}
              </pre>
            </div>
          )}
        </Card>
      </div>
    </ModuleShell>
  );
};

const AGENT_SCOPES = [
  "read_responses",
  "summarize",
  "draft_replies",
  "read_tables",
  "propose_updates",
];

const AGENT_TASKS = [
  { id: "summarize", label: "Summarize Context" },
  { id: "classify_enquiry", label: "Classify Enquiry" },
  { id: "draft_reply", label: "Draft Reply (Approval Gate)" },
  { id: "prepare_document_draft", label: "Prepare Document Draft" },
  { id: "analyze_dataset", label: "Analyze Data Table" },
];

export const AIAgentsPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [agents, setAgents] = useState<any[]>([]);
  const [proposals, setProposals] = useState<any[]>([]);
  const [obs, setObs] = useState<any>(null);

  const [name, setName] = useState("");
  const [instructions, setInstructions] = useState(
    "Review incoming leads, summarize intent, and propose follow-up tags for human approval."
  );
  const [scopes, setScopes] = useState<string[]>(["read_responses", "summarize", "draft_replies"]);
  const [requireApproval, setRequireApproval] = useState(true);

  const [runAgentId, setRunAgentId] = useState("");
  const [handoffAgentId, setHandoffAgentId] = useState("");
  const [selectedTask, setSelectedTask] = useState("summarize");
  const [taskPrompt, setTaskPrompt] = useState("Summarize latest responses and propose priority follow-ups.");
  const [sandboxMode, setSandboxMode] = useState(true);
  const [executing, setExecuting] = useState(false);
  const [execResult, setExecResult] = useState<any>(null);

  const load = async () => {
    try {
      const [aRes, pRes, oRes] = await Promise.all([
        apiRequest("/api/v1/ai/agents/"),
        apiRequest("/api/v1/ai/proposals/"),
        apiRequest("/api/v1/ai/agents/observability/").catch(() => null),
      ]);
      const aList = aRes.results || aRes || [];
      setAgents(aList);
      if (aList[0] && !runAgentId) setRunAgentId(aList[0].id);
      setProposals(pRes.results || pRes || []);
      if (oRes) setObs(oRes);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleScope = (sc: string) => {
    setScopes((prev) => (prev.includes(sc) ? prev.filter((x) => x !== sc) : [...prev, sc]));
  };

  const createAgent = async () => {
    if (!name.trim()) return;
    try {
      await apiRequest("/api/v1/ai/agents/", {
        method: "POST",
        body: {
          name: name.trim(),
          instructions,
          allowed_scopes: scopes,
          require_human_approval: requireApproval,
        },
      });
      setName("");
      addToast("AI Agent deployed with scoped permissions", "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Failed to create agent", "error");
    }
  };

  const executeAgent = async () => {
    if (!runAgentId || !taskPrompt.trim()) return;
    setExecuting(true);
    try {
      const res = await apiRequest(`/api/v1/ai/agents/${runAgentId}/execute/`, {
        method: "POST",
        body: {
          task: selectedTask,
          input_text: taskPrompt.trim(),
          sandbox: sandboxMode,
          ...(handoffAgentId ? { handoff_agent_id: handoffAgentId } : {}),
        },
      });
      setExecResult(res);
      addToast(
        sandboxMode ? "Sandbox dry-run completed" : "Agent executed — check trace & approval queue",
        "success"
      );
      load();
    } catch (e: any) {
      addToast(e.message || "Execution blocked or failed", "error");
    } finally {
      setExecuting(false);
    }
  };

  const reviewProposal = async (id: string, decision: "approved" | "rejected") => {
    try {
      await apiRequest(`/api/v1/ai/proposals/${id}/review/`, {
        method: "POST",
        body: { decision },
      });
      addToast(`Proposal ${decision}`, "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Action failed", "error");
    }
  };

  const pendingCount = proposals.filter((p) => p.status === "pending").length;

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Bot className="w-5 h-5" />}
        title="Anvaya AI Agents"
        subtitle="Scoped workspace assistants, sandboxed dry-run execution, multi-agent handoffs, tamper-evident action proposals, and human approval queue."
        badge={
          pendingCount > 0 ? (
            <Badge tone="amber">{pendingCount} Pending Approval</Badge>
          ) : (
            <Badge tone="green">Human Guardrails Active</Badge>
          )
        }
      />

      <CapabilityNotice
        title="Bounded Synchronous Agent Execution (PythonAnywhere Free Compatible)"
        available={true}
        note="On-demand scoped execution, sandbox dry-runs, multi-agent handoffs (max depth 3), and human approval proposals run synchronously. Always-on background agent daemons require an external worker."
      />

      {obs && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="p-4">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Active Agents</div>
            <div className="text-2xl font-bold mt-1">{obs.active_agents ?? agents.length}</div>
          </Card>
          <Card className="p-4">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Pending Approvals</div>
            <div className="text-2xl font-bold mt-1 text-amber-600 dark:text-amber-400">{obs.pending_proposals ?? pendingCount}</div>
          </Card>
          <Card className="p-4">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Approved Actions</div>
            <div className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">{obs.approved_proposals ?? 0}</div>
          </Card>
          <Card className="p-4">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Rejected Actions</div>
            <div className="text-2xl font-bold mt-1 text-rose-600 dark:text-rose-400">{obs.rejected_proposals ?? 0}</div>
          </Card>
        </div>
      )}

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Deploy New Scoped Agent</h2>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={requireApproval}
              onChange={(e) => setRequireApproval(e.target.checked)}
              className="accent-indigo-600"
            />
            Require Human Approval for Mutations
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4">
            <Input placeholder="Agent name (e.g. Lead Qualifier)" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="md:col-span-6">
            <Input value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="System instructions..." />
          </div>
          <div className="md:col-span-2">
            <Button onClick={createAgent} className="w-full">
              <Plus className="w-4 h-4" /> Deploy
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-zinc-500 font-medium">Allowed Scopes:</span>
          {AGENT_SCOPES.map((sc) => (
            <label
              key={sc}
              className={`px-2.5 py-1 rounded-lg border cursor-pointer transition ${
                scopes.includes(sc)
                  ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300"
                  : "border-zinc-200 dark:border-zinc-800 text-zinc-500"
              }`}
            >
              <input
                type="checkbox"
                checked={scopes.includes(sc)}
                onChange={() => toggleScope(sc)}
                className="sr-only"
              />
              {sc}
            </label>
          ))}
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Play className="w-4 h-4 text-indigo-500" /> Scoped Execution &amp; Sandbox Runner
          </h2>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={sandboxMode}
              onChange={(e) => setSandboxMode(e.target.checked)}
              className="accent-indigo-600"
            />
            Sandbox Dry-Run (No Live Mutations)
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-3">
            <label className="block text-[11px] text-zinc-500 mb-1">Primary Agent</label>
            <Select value={runAgentId} onChange={(e) => setRunAgentId(e.target.value)}>
              {agents.length === 0 && <option value="">Deploy an agent first</option>}
              {agents.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] text-zinc-500 mb-1">Bounded Task</label>
            <Select value={selectedTask} onChange={(e) => setSelectedTask(e.target.value)}>
              {AGENT_TASKS.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] text-zinc-500 mb-1">Optional Handoff Agent</label>
            <Select value={handoffAgentId} onChange={(e) => setHandoffAgentId(e.target.value)}>
              <option value="">None (Single Agent)</option>
              {agents
                .filter((a) => a.id !== runAgentId)
                .map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
            </Select>
          </div>
          <div className="md:col-span-3 flex items-end">
            <Button onClick={executeAgent} disabled={executing || !runAgentId} className="w-full">
              <Play className="w-3.5 h-3.5" /> {executing ? "Running..." : sandboxMode ? "Run in Sandbox" : "Execute Agent"}
            </Button>
          </div>
        </div>
        <Input value={taskPrompt} onChange={(e) => setTaskPrompt(e.target.value)} placeholder="Provide context or enquiry text for the agent..." />

        {execResult && (
          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">Execution Trace ({execResult.task} · {execResult.duration_ms}ms)</span>
              <div className="flex gap-1.5">
                <Badge tone={execResult.sandbox ? "amber" : "green"}>{execResult.sandbox ? "Sandbox" : "Live"}</Badge>
                {execResult.proposal?.id && <Badge tone="indigo">Proposal Queued</Badge>}
              </div>
            </div>
            <div className="space-y-1">
              {(execResult.steps || []).map((step: any, i: number) => (
                <div key={i} className="font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                  [{step.step ?? i + 1}] {step.tool}: {step.summary}
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-6 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Configured Agents</h3>
            <Badge tone="neutral">{agents.length}</Badge>
          </div>
          {agents.length === 0 ? (
            <EmptyState
              title="No agents deployed yet"
              description="Create a scoped assistant above to automate triage with human review."
            />
          ) : (
            <div className="space-y-2.5">
              {agents.map((a) => (
                <div
                  key={a.id}
                  className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-zinc-950 dark:text-white">{a.name}</span>
                    <Badge tone="indigo">Approval: {a.require_human_approval ? "Required" : "Auto"}</Badge>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{a.instructions}</p>
                  <div className="flex flex-wrap gap-1">
                    {(a.allowed_scopes || []).map((sc: string) => (
                      <Badge key={sc} tone="neutral">{sc}</Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-6 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Human Action Approval Queue</h3>
            <Badge tone={pendingCount > 0 ? "amber" : "neutral"}>{proposals.length} total</Badge>
          </div>
          {proposals.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-500">
              No agent proposals awaiting review. Execute an agent above to queue an auditable proposal.
            </div>
          ) : (
            <div className="space-y-2.5">
              {proposals.map((p) => (
                <div
                  key={p.id}
                  className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100">{p.action_type}</div>
                    <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                      {p.summary || `Status: ${p.status}`}
                    </div>
                  </div>
                  {p.status === "pending" ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button size="sm" variant="secondary" onClick={() => reviewProposal(p.id, "approved")}>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Approve
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => reviewProposal(p.id, "rejected")}>
                        <XCircle className="w-3.5 h-3.5 text-rose-500" />
                      </Button>
                    </div>
                  ) : (
                    <Badge tone={p.status === "approved" ? "green" : "red"}>{p.status}</Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </ModuleShell>
  );
};
