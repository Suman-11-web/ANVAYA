import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AppWindow,
  Package,
  FileSpreadsheet,
  FolderOpen,
  Store,
  Plus,
  Download,
  Upload,
  Trash2,
  Sparkles,
  Search,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  File as FileIcon,
  ShieldCheck,
  Eye,
  Copy,
  Share2,
  Star,
  LayoutGrid,
  List,
  QrCode,
  Flag,
  Check,
  X,
  AlertTriangle,
  Archive,
  Play,
  FolderPlus,
} from "lucide-react";
import { apiRequest, apiUrl } from "../../lib/api";
import { useAppStore } from "../../stores/appStore";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Textarea,
} from "../../components/ui/Primitives";
import { ModuleHeader, ModuleShell } from "../../components/ui/ModuleHeader";

/* ============================================================================
   1. ANVAYA APPLICATIONS (3-Panel Visual Builder, Live Runtime, AI Preview)
   ============================================================================ */
export const ApplicationsPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [apps, setApps] = useState<any[]>([]);
  const [tables, setTables] = useState<any[]>([]);
  const [forms, setForms] = useState<any[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<string>("");
  const [runtimeData, setRuntimeData] = useState<any>(null);
  const [activePageIdx, setActivePageIdx] = useState(0);

  // Create / AI Preview state
  const [name, setName] = useState("");
  const [appType, setAppType] = useState("crm");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiDraft, setAiDraft] = useState<any>(null);

  // Page editor state
  const [newPageTitle, setNewPageTitle] = useState("");
  const [newPageTableId, setNewPageTableId] = useState("");
  const [newPageFormId, setNewPageFormId] = useState("");
  const [minRole, setMinRole] = useState("viewer");
  const [actionRole, setActionRole] = useState("editor");

  // Quick record creation inside runtime
  const [quickRecordJson, setQuickRecordJson] = useState('{"status": "Open", "notes": "Created via Portal"}');

  const loadAll = async () => {
    try {
      const [aRes, tRes, fRes] = await Promise.all([
        apiRequest("/api/v1/ecosystem/applications/"),
        apiRequest("/api/v1/data/tables/").catch(() => ({ results: [] })),
        apiRequest("/api/v1/forms/").catch(() => ({ results: [] })),
      ]);
      const aList = aRes.results || aRes || [];
      setApps(aList);
      setTables(tRes.results || tRes || []);
      setForms(fRes.results || fRes || []);
      if (aList[0] && !selectedAppId) setSelectedAppId(aList[0].id);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const loadRuntime = async (appId: string) => {
    if (!appId) return;
    try {
      const res = await apiRequest(`/api/v1/ecosystem/applications/${appId}/runtime/`);
      setRuntimeData(res);
      setMinRole(res.application?.permissions_config?.min_role || "viewer");
      setActionRole(res.application?.permissions_config?.action_role || "editor");
    } catch {
      setRuntimeData(null);
    }
  };

  useEffect(() => {
    if (selectedAppId) {
      setActivePageIdx(0);
      loadRuntime(selectedAppId);
    }
  }, [selectedAppId]);

  const selectedApp = apps.find((a) => a.id === selectedAppId);

  const createApp = async (payloadOverride?: any) => {
    const body = payloadOverride || {
      name: name.trim(),
      app_type: appType,
      description: "Internal workspace portal combining forms, Data Studio tables, and live actions",
      pages: [
        {
          id: "page-1",
          title: "Overview",
          layout: "kpi_and_table",
          table_id: tables[0]?.id || "",
          form_id: forms[0]?.id || "",
          components: [{ type: "kpi_cards" }, { type: "data_table" }],
        },
      ],
      permissions_config: { min_role: "viewer", action_role: "editor" },
    };
    if (!body.name) return;
    try {
      const created = await apiRequest("/api/v1/ecosystem/applications/", { method: "POST", body });
      setName("");
      setAiDraft(null);
      addToast(`Application '${created.name}' created`, "success");
      await loadAll();
      setSelectedAppId(created.id);
    } catch (e: any) {
      addToast(e.message || "Failed to create application", "error");
    }
  };

  const generateAiPreview = async () => {
    if (!aiPrompt.trim()) return;
    try {
      const res = await apiRequest("/api/v1/ecosystem/applications/ai-preview/", {
        method: "POST",
        body: { prompt: aiPrompt.trim(), app_type: appType },
      });
      setAiDraft(res);
      addToast("AI Application blueprint ready to inspect & save", "success");
    } catch (e: any) {
      addToast(e.message || "AI preview failed", "error");
    }
  };

  const addPage = async () => {
    if (!selectedApp || !newPageTitle.trim()) return;
    const nextPages = [
      ...(selectedApp.pages || []),
      {
        id: `page-${Date.now()}`,
        title: newPageTitle.trim(),
        layout: "kpi_and_table",
        table_id: newPageTableId,
        form_id: newPageFormId,
        components: [{ type: "data_table" }],
      },
    ];
    try {
      await apiRequest(`/api/v1/ecosystem/applications/${selectedApp.id}/`, {
        method: "PATCH",
        body: { pages: nextPages },
      });
      setNewPageTitle("");
      addToast("Page added to application", "success");
      await loadAll();
      loadRuntime(selectedApp.id);
    } catch (e: any) {
      addToast(e.message || "Failed to add page", "error");
    }
  };

  const savePermissionsAndPublish = async (publishToggle?: boolean) => {
    if (!selectedApp) return;
    try {
      await apiRequest(`/api/v1/ecosystem/applications/${selectedApp.id}/`, {
        method: "PATCH",
        body: {
          permissions_config: { min_role: minRole, action_role: actionRole },
          ...(publishToggle !== undefined ? { is_published: publishToggle } : {}),
        },
      });
      addToast("Application configuration saved", "success");
      await loadAll();
      loadRuntime(selectedApp.id);
    } catch (e: any) {
      addToast(e.message || "Save failed", "error");
    }
  };

  const duplicateApp = async () => {
    if (!selectedApp) return;
    try {
      const dup = await apiRequest(`/api/v1/ecosystem/applications/${selectedApp.id}/duplicate/`, {
        method: "POST",
      });
      addToast("Application duplicated as draft", "success");
      await loadAll();
      setSelectedAppId(dup.id);
    } catch (e: any) {
      addToast(e.message || "Duplicate failed", "error");
    }
  };

  const executeCreateRecord = async (tableId: string) => {
    if (!selectedApp || !tableId) return;
    let parsed: any = {};
    try {
      parsed = JSON.parse(quickRecordJson);
    } catch {
      addToast("Record payload must be valid JSON", "error");
      return;
    }
    try {
      await apiRequest(`/api/v1/ecosystem/applications/${selectedApp.id}/execute-action/`, {
        method: "POST",
        body: { action_type: "create_record", table_id: tableId, data: parsed },
      });
      addToast("Live record created in bound Data Studio table", "success");
      loadRuntime(selectedApp.id);
    } catch (e: any) {
      addToast(e.message || "Action failed", "error");
    }
  };

  const activeRuntimePage = runtimeData?.pages?.[activePageIdx];

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<AppWindow className="w-5 h-5" />}
        title="Anvaya Applications"
        subtitle="3-panel internal portal builder with live Data Studio record bindings, role-scoped runtime actions, and AI app blueprints."
        badge={<Badge tone="indigo">{apps.length} Portals</Badge>}
      />

      {/* Quick Create + AI Generator Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-3">
          <div className="text-xs font-semibold">Create New Portal</div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-5">
              <Input placeholder="Portal name (e.g. Ops Desk)" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="sm:col-span-4">
              <Select value={appType} onChange={(e) => setAppType(e.target.value)}>
                <option value="crm">CRM Portal</option>
                <option value="recruitment">Recruitment ATS</option>
                <option value="support">Support Desk</option>
                <option value="approvals">Approval Hub</option>
                <option value="onboarding">Onboarding Portal</option>
                <option value="inventory">Inventory Requests</option>
              </Select>
            </div>
            <div className="sm:col-span-3">
              <Button size="sm" className="w-full" onClick={() => createApp()}>
                <Plus className="w-3.5 h-3.5" /> Create
              </Button>
            </div>
          </div>
        </Card>

        <Card className="p-4 space-y-3">
          <div className="text-xs font-semibold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" /> AI Application Blueprint Generator
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="e.g. Build a Vendor Approval Portal bound to our workspace tables..."
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
            />
            <Button size="sm" variant="secondary" onClick={generateAiPreview}>
              Preview
            </Button>
          </div>
          {aiDraft && (
            <div className="p-3 rounded-lg bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 flex items-center justify-between gap-2 text-xs">
              <div>
                <strong>{aiDraft.name}</strong> · {(aiDraft.pages || []).length} pages
                {aiDraft.bound_resources?.table ? ` · Bound to ${aiDraft.bound_resources.table}` : ""}
              </div>
              <Button size="sm" onClick={() => createApp(aiDraft)}>Save Portal</Button>
            </div>
          )}
        </Card>
      </div>

      {apps.length === 0 ? (
        <EmptyState
          title="No internal applications yet"
          description="Create your first portal above or generate one from a prompt to bind live forms and tables."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Panel: Apps & Pages */}
          <Card className="lg:col-span-3 p-4 space-y-4 h-fit">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Portals</div>
              {apps.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setSelectedAppId(a.id)}
                  className={`w-full text-left p-2.5 rounded-lg border text-xs cursor-pointer transition ${
                    selectedAppId === a.id
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40"
                      : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  <div className="font-semibold truncate flex items-center justify-between">
                    <span>{a.name}</span>
                    <Badge tone={a.is_published ? "green" : "neutral"}>{a.is_published ? "Live" : "Draft"}</Badge>
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">{(a.pages || []).length} page(s)</div>
                </button>
              ))}
            </div>

            {selectedApp && (
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Pages</div>
                {(selectedApp.pages || []).map((p: any, idx: number) => (
                  <button
                    key={p.id || idx}
                    onClick={() => setActivePageIdx(idx)}
                    className={`w-full text-left px-2.5 py-2 rounded-md text-xs cursor-pointer ${
                      activePageIdx === idx
                        ? "bg-indigo-600 text-white font-medium"
                        : "bg-zinc-100 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    {p.title || `Page ${idx + 1}`}
                  </button>
                ))}
                <div className="pt-2 space-y-1.5">
                  <Input
                    placeholder="New page title..."
                    value={newPageTitle}
                    onChange={(e) => setNewPageTitle(e.target.value)}
                  />
                  <Select value={newPageTableId} onChange={(e) => setNewPageTableId(e.target.value)}>
                    <option value="">Bind Data Table (optional)</option>
                    {tables.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </Select>
                  <Select value={newPageFormId} onChange={(e) => setNewPageFormId(e.target.value)}>
                    <option value="">Bind Form (optional)</option>
                    {forms.map((f) => (
                      <option key={f.id} value={f.id}>{f.title}</option>
                    ))}
                  </Select>
                  <Button size="sm" variant="secondary" className="w-full" onClick={addPage}>
                    <Plus className="w-3.5 h-3.5" /> Add Page
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* Center Panel: Live Runtime Preview */}
          <Card className="lg:col-span-6 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div>
                <h2 className="text-sm font-semibold">{selectedApp?.name} — Live Runtime Preview</h2>
                <p className="text-xs text-zinc-500">
                  Page: <strong>{activeRuntimePage?.title || "Overview"}</strong>
                </p>
              </div>
              <Badge tone="green">Live DB Connected</Badge>
            </div>

            {!activeRuntimePage ? (
              <div className="p-8 text-center text-xs text-zinc-500">Select or add a page to inspect live data.</div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[11px] text-zinc-500">Bound Table Records</div>
                    <div className="text-xl font-bold mt-0.5">{activeRuntimePage.metrics?.total_records ?? 0}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[11px] text-zinc-500">Bound Form Responses</div>
                    <div className="text-xl font-bold mt-0.5">{activeRuntimePage.metrics?.total_responses ?? 0}</div>
                  </div>
                </div>

                {activeRuntimePage.table ? (
                  <div className="space-y-3">
                    <div className="text-xs font-semibold">Table: {activeRuntimePage.table.name}</div>
                    {activeRuntimePage.records.length === 0 ? (
                      <p className="text-xs text-zinc-500">No records yet in this table. Add one below via portal action.</p>
                    ) : (
                      <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border rounded-lg border-zinc-200 dark:border-zinc-800 max-h-56 overflow-y-auto text-xs">
                        {activeRuntimePage.records.map((r: any) => (
                          <div key={r.id} className="p-2.5 flex items-center justify-between gap-2">
                            <span className="font-mono truncate">{JSON.stringify(r.data)}</span>
                            <span className="text-[10px] text-zinc-400 shrink-0">{r.id.slice(0, 6)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {runtimeData?.can_execute_actions && (
                      <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2">
                        <div className="text-[11px] font-semibold">Execute Portal Action: Create Record</div>
                        <div className="flex gap-2">
                          <Input
                            className="font-mono text-xs"
                            value={quickRecordJson}
                            onChange={(e) => setQuickRecordJson(e.target.value)}
                          />
                          <Button size="sm" onClick={() => executeCreateRecord(activeRuntimePage.table.id)}>
                            <Play className="w-3 h-3" /> Run
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">No Data Studio table bound to this page yet.</p>
                )}
              </div>
            )}
          </Card>

          {/* Right Panel: Properties & RBAC */}
          <Card className="lg:col-span-3 p-4 space-y-4 h-fit">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Properties &amp; Access</h3>
            {selectedApp && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Minimum View Role</label>
                  <Select value={minRole} onChange={(e) => setMinRole(e.target.value)}>
                    <option value="viewer">Viewer</option>
                    <option value="editor">Editor</option>
                    <option value="admin">Admin</option>
                  </Select>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Action Execution Role</label>
                  <Select value={actionRole} onChange={(e) => setActionRole(e.target.value)}>
                    <option value="editor">Editor</option>
                    <option value="admin">Admin</option>
                  </Select>
                </div>
                <Button size="sm" variant="secondary" className="w-full" onClick={() => savePermissionsAndPublish()}>
                  Save Permissions
                </Button>
                <Button
                  size="sm"
                  className="w-full"
                  onClick={() => savePermissionsAndPublish(!selectedApp.is_published)}
                >
                  {selectedApp.is_published ? "Unpublish Portal" : "Publish Portal"}
                </Button>
                <Button size="sm" variant="ghost" className="w-full" onClick={duplicateApp}>
                  <Copy className="w-3.5 h-3.5" /> Duplicate as Draft
                </Button>
              </div>
            )}
          </Card>
        </div>
      )}
    </ModuleShell>
  );
};

/* ============================================================================
   2. ANVAYA BLUEPRINTS (Package Workspace, Preflight Wizard, Transactional Install)
   ============================================================================ */
export const BlueprintsPage: React.FC = () => {
  const { addToast } = useAppStore();
  const navigate = useNavigate();
  const [items, setItems] = useState<any[]>([]);
  const [category, setCategory] = useState("all");
  const [installingId, setInstallingId] = useState<string | null>(null);

  // Package workspace form
  const [pkgName, setPkgName] = useState("");
  const [pkgCategory, setPkgCategory] = useState("business");
  const [packaging, setPackaging] = useState(false);

  // Preflight state
  const [preflightData, setPreflightData] = useState<any>(null);
  const [preflightBpId, setPreflightBpId] = useState<string>("");
  const [namePrefix, setNamePrefix] = useState("");

  const load = () =>
    apiRequest("/api/v1/ecosystem/blueprints/")
      .then((r) => setItems(r.results || r || []))
      .catch(() => {});

  useEffect(() => {
    load();
  }, []);

  const categories = Array.from(new Set(items.map((b) => b.category || "business")));
  const visible = category === "all" ? items : items.filter((b) => (b.category || "business") === category);

  const packageWorkspace = async () => {
    if (!pkgName.trim()) return;
    setPackaging(true);
    try {
      await apiRequest("/api/v1/ecosystem/blueprints/package/", {
        method: "POST",
        body: { name: pkgName.trim(), category: pkgCategory, is_public: false },
      });
      setPkgName("");
      addToast("Workspace packaged into a secret-scrubbed Blueprint", "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Packaging failed", "error");
    } finally {
      setPackaging(false);
    }
  };

  const runPreflight = async (bpId: string, prefixOverride?: string) => {
    try {
      const res = await apiRequest(`/api/v1/ecosystem/blueprints/${bpId}/preflight/`, {
        method: "POST",
        body: { name_prefix: prefixOverride !== undefined ? prefixOverride : namePrefix },
      });
      setPreflightBpId(bpId);
      setPreflightData(res);
    } catch (e: any) {
      addToast(e.message || "Preflight check failed", "error");
    }
  };

  const confirmInstall = async () => {
    if (!preflightBpId) return;
    setInstallingId(preflightBpId);
    try {
      const res = await apiRequest(`/api/v1/ecosystem/blueprints/${preflightBpId}/install/`, {
        method: "POST",
        body: { name_prefix: namePrefix.trim() },
      });
      addToast(
        `${res.detail} (${(res.created_forms || []).length} forms, ${(res.created_tables || []).length} tables)`,
        "success"
      );
      setPreflightData(null);
      navigate("/app/forms");
    } catch (e: any) {
      addToast(e.message || "Install failed", "error");
    } finally {
      setInstallingId(null);
    }
  };

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Package className="w-5 h-5" />}
        title="Anvaya Blueprints"
        subtitle="Package your workspace into clean secret-scrubbed stacks, inspect preflight conflict reports, and install transactionally."
        badge={<Badge tone="indigo">{items.length} Blueprints</Badge>}
      />

      {/* Package Current Workspace */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Package Current Workspace as Reusable Blueprint</h2>
          <Badge tone="green">Secrets Auto-Scrubbed</Badge>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-6">
            <Input
              placeholder="Blueprint name (e.g. Agency Client Onboarding Kit)"
              value={pkgName}
              onChange={(e) => setPkgName(e.target.value)}
            />
          </div>
          <div className="sm:col-span-3">
            <Select value={pkgCategory} onChange={(e) => setPkgCategory(e.target.value)}>
              <option value="business">Business Ops</option>
              <option value="hr">HR &amp; Recruiting</option>
              <option value="sales">Sales &amp; CRM</option>
              <option value="education">Education</option>
              <option value="support">Customer Support</option>
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Button size="sm" className="w-full" onClick={packageWorkspace} disabled={packaging}>
              <Archive className="w-3.5 h-3.5" /> {packaging ? "Packaging..." : "Package Workspace"}
            </Button>
          </div>
        </div>
      </Card>

      {/* Preflight Install Wizard */}
      {preflightData && (
        <Card className="p-5 space-y-4 border-indigo-500/50 bg-indigo-50/30 dark:bg-indigo-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">
                Install Preflight: {preflightData.blueprint?.name}
              </h3>
              <p className="text-xs text-zinc-500">
                Will transactionally provision {preflightData.total_resources} resource(s) with automatic ID remapping.
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setPreflightData(null)}>
              <X className="w-4 h-4" />
            </Button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            {Object.entries(preflightData.will_create || {}).map(([k, arr]: any) => (
              <div key={k} className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <div className="text-zinc-500 capitalize">{k}</div>
                <div className="text-lg font-bold">{(arr || []).length}</div>
              </div>
            ))}
          </div>
          {(preflightData.conflicts || []).length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs space-y-1">
              <div className="font-semibold flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5" /> Naming Overlap Detected ({preflightData.conflicts.length})
              </div>
              {preflightData.conflicts.map((c: any, idx: number) => (
                <div key={idx} className="text-amber-800 dark:text-amber-200">
                  • [{c.type}] {c.name} — {c.resolution}
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="w-64"
              placeholder="Optional name prefix (e.g. Q4)"
              value={namePrefix}
              onChange={(e) => {
                setNamePrefix(e.target.value);
              }}
            />
            <Button size="sm" variant="secondary" onClick={() => runPreflight(preflightBpId, namePrefix)}>
              Re-check Conflicts
            </Button>
            <Button size="sm" onClick={confirmInstall} disabled={Boolean(installingId)}>
              {installingId ? "Installing..." : "Confirm Transactional Install"}
            </Button>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={category === "all" ? "primary" : "secondary"} onClick={() => setCategory("all")}>
          All Stacks ({items.length})
        </Button>
        {categories.map((c) => (
          <Button
            key={c}
            size="sm"
            variant={category === c ? "primary" : "secondary"}
            onClick={() => setCategory(c)}
          >
            {c}
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visible.map((b) => (
          <Card key={b.id} className="p-5 flex flex-col justify-between gap-4 hover:border-indigo-400/60 transition-colors">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Badge tone="indigo">{b.category || "business"}</Badge>
                <span className="text-[11px] text-zinc-500">{b.install_count || 0} installs</span>
              </div>
              <h3 className="text-sm font-semibold">{b.name}</h3>
              <p className="text-xs text-zinc-500 leading-relaxed">{b.description}</p>
              <div className="flex flex-wrap gap-1.5 pt-1 text-[10px]">
                <Badge tone="neutral">{(b.bundle?.forms || []).length} Forms</Badge>
                <Badge tone="neutral">{(b.bundle?.tables || []).length} Tables</Badge>
                <Badge tone="neutral">{(b.bundle?.workflows || []).length} Flows</Badge>
                <Badge tone="neutral">{(b.bundle?.documents || []).length} Docs</Badge>
              </div>
            </div>
            <Button size="sm" onClick={() => runPreflight(b.id)}>
              Preflight &amp; Install
            </Button>
          </Card>
        ))}
      </div>
    </ModuleShell>
  );
};

/* ============================================================================
   3. ANVAYA DOCUMENTS & PDF (Designer, QR Certificates, Verification, Batch ZIP)
   ============================================================================ */
export const DocumentsPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [tab, setTab] = useState<"designer" | "certificates">("designer");
  const [templates, setTemplates] = useState<any[]>([]);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [name, setName] = useState("Certificate of Completion");
  const [docType, setDocType] = useState("certificate");
  const [pageSize, setPageSize] = useState("A4");
  const [orientation, setOrientation] = useState("portrait");
  const [body, setBody] = useState(
    "Awarded to {{full_name}} for completing {{course_name}} with a verified score of {{score}}.\nCertificate Code: {{certificate_code}}\nDate: {{date}}"
  );
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyResult, setVerifyResult] = useState<any>(null);

  const load = async () => {
    try {
      const [tRes, cRes] = await Promise.all([
        apiRequest("/api/v1/ecosystem/documents/"),
        apiRequest("/api/v1/ecosystem/documents/certificates/").catch(() => []),
      ]);
      setTemplates(tRes.results || tRes || []);
      setCertificates(Array.isArray(cRes) ? cRes : cRes.results || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createTemplate = async () => {
    if (!name.trim()) return;
    try {
      await apiRequest("/api/v1/ecosystem/documents/", {
        method: "POST",
        body: {
          name: name.trim(),
          doc_type: docType,
          page_size: pageSize,
          orientation,
          body_template: body,
        },
      });
      addToast("PDF document template saved", "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Save failed", "error");
    }
  };

  const generatePdf = async (t: any, saveToVault: boolean) => {
    try {
      const payload = {
        values: {
          full_name: "Aarav Sharma",
          course_name: "Anvaya Architecture Mastery",
          score: "98%",
        },
        issue_certificate: t.doc_type === "certificate",
        save_to_vault: saveToVault,
      };
      if (saveToVault) {
        const res = await apiRequest(`/api/v1/ecosystem/documents/${t.id}/generate_pdf/`, {
          method: "POST",
          body: payload,
        });
        addToast(`Saved '${res.file?.original_name}' to private File Vault`, "success");
        load();
        return;
      }
      const token = localStorage.getItem("anvaya_access_token");
      const wsId = localStorage.getItem("anvaya_workspace_id");
      const res = await fetch(apiUrl(`/api/v1/ecosystem/documents/${t.id}/generate_pdf/`), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(wsId ? { "X-Workspace-ID": wsId } : {}),
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("PDF generation failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${t.name.toLowerCase().replace(/\s+/g, "-")}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      addToast("PDF generated & downloaded", "success");
      load();
    } catch (e: any) {
      addToast(e.message || "PDF generation failed", "error");
    }
  };

  const downloadBatchZip = async (t: any) => {
    try {
      const token = localStorage.getItem("anvaya_access_token");
      const wsId = localStorage.getItem("anvaya_workspace_id");
      const res = await fetch(apiUrl(`/api/v1/ecosystem/documents/${t.id}/batch-generate/`), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(wsId ? { "X-Workspace-ID": wsId } : {}),
        },
        body: JSON.stringify({
          rows: [
            { full_name: "Aarav Sharma", course_name: "Anvaya Core", score: "98%" },
            { full_name: "Diya Nair", course_name: "Anvaya Core", score: "96%" },
          ],
        }),
      });
      if (!res.ok) throw new Error("Batch ZIP failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${t.name.toLowerCase().replace(/\s+/g, "-")}-batch.zip`;
      a.click();
      URL.revokeObjectURL(url);
      addToast("Bounded Batch ZIP generated", "success");
    } catch (e: any) {
      addToast(e.message || "Batch ZIP failed", "error");
    }
  };

  const verifyCert = async () => {
    if (!verifyCode.trim()) return;
    try {
      const res = await apiRequest(`/api/v1/ecosystem/documents/verify/${verifyCode.trim()}/`);
      setVerifyResult(res);
    } catch (e: any) {
      setVerifyResult({ valid: false, status: "not_found", cert_code: verifyCode.trim() });
    }
  };

  const revokeCert = async (code: string) => {
    try {
      await apiRequest(`/api/v1/ecosystem/documents/certificates/${code}/revoke/`, { method: "POST" });
      addToast(`Certificate ${code} revoked`, "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Revoke failed", "error");
    }
  };

  const insertToken = (token: string) => setBody((prev) => `${prev} {{${token}}}`);

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<FileSpreadsheet className="w-5 h-5" />}
        title="Anvaya Documents & PDF"
        subtitle="ReportLab PDF studio with A4/Letter orientation, QR-verified certificates, vault archiving, and bounded batch ZIP generation."
        badge={<Badge tone="indigo">ReportLab + QR Verification</Badge>}
      />

      <div className="inline-flex p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 gap-1">
        <button
          onClick={() => setTab("designer")}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${
            tab === "designer" ? "bg-white dark:bg-zinc-950 text-indigo-600 shadow-xs" : "text-zinc-500"
          }`}
        >
          Template Studio ({templates.length})
        </button>
        <button
          onClick={() => setTab("certificates")}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
            tab === "certificates" ? "bg-white dark:bg-zinc-950 text-indigo-600 shadow-xs" : "text-zinc-500"
          }`}
        >
          <QrCode className="w-3.5 h-3.5" /> Certificates &amp; Verification ({certificates.length})
        </button>
      </div>

      {tab === "designer" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7 p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium mb-1">Template Name</label>
                <Input value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium mb-1">Type</label>
                <Select value={docType} onChange={(e) => setDocType(e.target.value)}>
                  <option value="certificate">Certificate (QR)</option>
                  <option value="invoice">Invoice / Receipt</option>
                  <option value="quotation">Quotation</option>
                  <option value="pdf_report">PDF Report</option>
                  <option value="letter">Personalized Letter</option>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Size</label>
                <Select value={pageSize} onChange={(e) => setPageSize(e.target.value)}>
                  <option value="A4">A4</option>
                  <option value="LETTER">Letter</option>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Layout</label>
                <Select value={orientation} onChange={(e) => setOrientation(e.target.value)}>
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </Select>
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-medium">Merge Template Body</label>
                <div className="flex flex-wrap gap-1">
                  {["full_name", "course_name", "score", "certificate_code", "date"].map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => insertToken(tok)}
                      className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 cursor-pointer"
                    >
                      +{"{{"}{tok}{"}}"}
                    </button>
                  ))}
                </div>
              </div>
              <Textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} />
            </div>

            <Button size="sm" onClick={createTemplate}>
              <Plus className="w-4 h-4" /> Save PDF Template
            </Button>
          </Card>

          <Card className="lg:col-span-5 p-5 space-y-3">
            <h2 className="text-sm font-semibold">Saved Templates ({templates.length})</h2>
            {templates.length === 0 ? (
              <p className="text-xs text-zinc-500">Save a template on the left to generate PDFs or batch ZIPs.</p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                {templates.map((t) => (
                  <div key={t.id} className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{t.name}</div>
                        <div className="text-[11px] text-zinc-500">
                          {t.doc_type} · {t.page_size || "A4"} ({t.orientation || "portrait"}) · v{t.version || 1}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => generatePdf(t, false)}>
                        <Download className="w-3.5 h-3.5" /> PDF
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => generatePdf(t, true)}>
                        <FolderOpen className="w-3.5 h-3.5" /> Save to Vault
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => downloadBatchZip(t)}>
                        <Archive className="w-3.5 h-3.5" /> Batch ZIP
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "certificates" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5 p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <QrCode className="w-4 h-4 text-indigo-500" /> Public Certificate Verification
            </h2>
            <div className="flex gap-2">
              <Input
                placeholder="Enter cert code (e.g. ANV-CERT-A1B2C3D4)"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
              />
              <Button size="sm" onClick={verifyCert}>Verify</Button>
            </div>
            {verifyResult && (
              <div
                className={`p-4 rounded-xl border text-xs space-y-1 ${
                  verifyResult.valid
                    ? "border-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/30"
                    : "border-rose-300 bg-rose-50/60 dark:bg-rose-950/30"
                }`}
              >
                <div className="font-semibold">
                  Status: {String(verifyResult.status).toUpperCase()}
                </div>
                {verifyResult.recipient_name && (
                  <div>Recipient: <strong>{verifyResult.recipient_name}</strong></div>
                )}
                {verifyResult.title && <div>Document: {verifyResult.title}</div>}
              </div>
            )}
          </Card>

          <Card className="lg:col-span-7 p-5 space-y-3">
            <h3 className="text-sm font-semibold">Issued Certificates ({certificates.length})</h3>
            {certificates.length === 0 ? (
              <p className="text-xs text-zinc-500">Generate a certificate PDF from Template Studio to issue verifiable codes.</p>
            ) : (
              <div className="space-y-2">
                {certificates.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold">{c.recipient_name} — {c.title}</div>
                      <div className="font-mono text-[11px] text-zinc-500">{c.cert_code}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={c.is_revoked ? "red" : "green"}>{c.is_revoked ? "Revoked" : "Valid"}</Badge>
                      {!c.is_revoked && (
                        <Button size="sm" variant="ghost" onClick={() => revokeCert(c.cert_code)}>
                          Revoke
                        </Button>
                      )}
                    </div>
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

/* ============================================================================
   4. WORKSPACE FILE MANAGER (Folders, Preview, Usage, Share Links, Storage)
   ============================================================================ */
export const FileManagerPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [files, setFiles] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [activeFolder, setActiveFolder] = useState("");
  const [showFavorites, setShowFavorites] = useState(false);
  const [showTrashed, setShowTrashed] = useState(false);
  const [uploadFolder, setUploadFolder] = useState("");
  const [uploading, setUploading] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [selectedUsage, setSelectedUsage] = useState<any>(null);
  const [shareModalFile, setShareModalFile] = useState<any>(null);
  const [shareResult, setShareResult] = useState<any>(null);
  const [previewUrl, setPreviewUrl] = useState<{ name: string; mime: string; url: string } | null>(null);

  const load = async () => {
    try {
      const qs = new URLSearchParams();
      if (showTrashed) qs.set("trashed", "1");
      if (showFavorites) qs.set("favorites", "1");
      if (activeFolder) qs.set("folder", activeFolder);
      if (search.trim()) qs.set("q", search.trim());
      const [fRes, sRes] = await Promise.all([
        apiRequest(`/api/v1/ecosystem/files/?${qs.toString()}`),
        apiRequest("/api/v1/ecosystem/files/storage-summary/").catch(() => null),
      ]);
      setFiles(fRes.results || fRes || []);
      if (sRes) setSummary(sRes);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, [activeFolder, showFavorites, showTrashed]);

  const upload = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    if (uploadFolder.trim()) fd.append("folder_path", uploadFolder.trim());
    try {
      await apiRequest("/api/v1/ecosystem/files/", { method: "POST", body: fd, isFormData: true });
      addToast("File stored in private workspace vault with SHA-256 checksum", "success");
      load();
    } catch (err: any) {
      addToast(err.message || "Upload rejected", "error");
    } finally {
      setUploading(false);
    }
  };

  const toggleFavorite = async (f: any) => {
    try {
      await apiRequest(`/api/v1/ecosystem/files/${f.id}/`, {
        method: "PATCH",
        body: { is_favorite: !f.is_favorite },
      });
      load();
    } catch (e: any) {
      addToast(e.message || "Update failed", "error");
    }
  };

  const inspectUsage = async (f: any) => {
    try {
      const res = await apiRequest(`/api/v1/ecosystem/files/${f.id}/usage/`);
      setSelectedUsage(res);
    } catch (e: any) {
      addToast(e.message || "Could not load usage", "error");
    }
  };

  const openPreview = async (f: any) => {
    try {
      const token = localStorage.getItem("anvaya_access_token");
      const wsId = localStorage.getItem("anvaya_workspace_id");
      const res = await fetch(apiUrl(`/api/v1/ecosystem/files/${f.id}/preview/`), {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(wsId ? { "X-Workspace-ID": wsId } : {}),
        },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.detail || "Preview not supported for this MIME type");
      }
      const blob = await res.blob();
      setPreviewUrl({ name: f.original_name, mime: f.mime_type, url: URL.createObjectURL(blob) });
    } catch (e: any) {
      addToast(e.message || "Preview failed", "error");
    }
  };

  const createShareLink = async (f: any) => {
    try {
      const res = await apiRequest(`/api/v1/ecosystem/files/${f.id}/share-link/`, {
        method: "POST",
        body: { expires_in_hours: 24, max_downloads: 5 },
      });
      setShareModalFile(f);
      setShareResult(res);
      addToast("Expiring share link generated (24h, max 5 downloads)", "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Failed to generate share link", "error");
    }
  };

  const revokeShareLink = async (f: any) => {
    try {
      await apiRequest(`/api/v1/ecosystem/files/${f.id}/share-link/`, { method: "DELETE" });
      addToast("Share link revoked", "success");
      setShareResult(null);
      setShareModalFile(null);
      load();
    } catch (e: any) {
      addToast(e.message || "Revoke failed", "error");
    }
  };

  const downloadFile = async (f: any) => {
    try {
      const token = localStorage.getItem("anvaya_access_token");
      const wsId = localStorage.getItem("anvaya_workspace_id");
      const res = await fetch(apiUrl(`/api/v1/ecosystem/files/${f.id}/download/`), {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(wsId ? { "X-Workspace-ID": wsId } : {}),
        },
      });
      if (!res.ok) throw new Error("Authorized download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = f.original_name || "download";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      addToast(e.message || "Download failed", "error");
    }
  };

  const deleteFile = async (id: string) => {
    try {
      await apiRequest(`/api/v1/ecosystem/files/${id}/`, { method: "DELETE" });
      addToast("File deleted and quota reclaimed", "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Delete blocked (file may be linked to an active response)", "error");
    }
  };

  const cleanupAbandoned = async () => {
    setCleaning(true);
    try {
      const res = await apiRequest("/api/v1/ecosystem/files/cleanup-abandoned/", {
        method: "POST",
        body: { hours: 24 },
      });
      addToast(`Cleaned ${res.deleted_count ?? 0} abandoned upload(s)`, "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Admin role required for cleanup", "error");
    } finally {
      setCleaning(false);
    }
  };

  const renderIcon = (mime: string) => {
    if ((mime || "").startsWith("image/")) return <ImageIcon className="w-4 h-4 text-indigo-500" />;
    if ((mime || "").includes("pdf") || (mime || "").includes("document"))
      return <FileText className="w-4 h-4 text-rose-500" />;
    return <FileIcon className="w-4 h-4 text-zinc-500" />;
  };

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<FolderOpen className="w-5 h-5" />}
        title="Workspace File Vault"
        subtitle="Private SHA-256 verified storage with folders, safe previews, usage lineage, expiring share links, and storage intelligence."
        badge={
          <Badge tone="green">
            <ShieldCheck className="w-3 h-3 mr-1 inline" /> Private Vault
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={cleanupAbandoned} disabled={cleaning}>
              <Trash2 className="w-3.5 h-3.5" /> {cleaning ? "Cleaning..." : "Clean Abandoned"}
            </Button>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-indigo-600 text-white cursor-pointer hover:bg-indigo-500 transition-colors">
              <Upload className="w-3.5 h-3.5" /> {uploading ? "Uploading..." : "Upload File"}
              <input type="file" className="hidden" onChange={(e) => upload(e.target.files)} disabled={uploading} />
            </label>
          </div>
        }
      />

      {/* Storage Intelligence Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">Active Files</div>
          <div className="text-2xl font-bold mt-1">{summary?.total_files ?? files.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">Storage Quota</div>
          <div className="text-2xl font-bold mt-1">
            {((summary?.used_bytes || 0) / (1024 * 1024)).toFixed(2)} MB
            <span className="text-xs font-normal text-zinc-500"> ({summary?.usage_pct ?? 0}%)</span>
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">Orphaned / Trashed</div>
          <div className="text-2xl font-bold mt-1">
            {summary?.orphaned_files ?? 0} / {summary?.trashed_files ?? 0}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">Upload Folder</div>
          <div className="mt-1 flex items-center gap-1.5">
            <FolderPlus className="w-3.5 h-3.5 text-zinc-400" />
            <Input
              className="py-1 text-xs"
              placeholder="e.g. invoices"
              value={uploadFolder}
              onChange={(e) => setUploadFolder(e.target.value)}
            />
          </div>
        </Card>
      </div>

      {/* Filters & Folder Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant={!showFavorites && !showTrashed && !activeFolder ? "primary" : "secondary"}
            onClick={() => {
              setShowFavorites(false);
              setShowTrashed(false);
              setActiveFolder("");
            }}
          >
            All Files
          </Button>
          <Button
            size="sm"
            variant={showFavorites ? "primary" : "secondary"}
            onClick={() => {
              setShowFavorites(!showFavorites);
              setShowTrashed(false);
            }}
          >
            <Star className="w-3.5 h-3.5" /> Favorites
          </Button>
          <Button
            size="sm"
            variant={showTrashed ? "primary" : "secondary"}
            onClick={() => {
              setShowTrashed(!showTrashed);
              setShowFavorites(false);
            }}
          >
            Trash
          </Button>
          {(summary?.folders || []).map((fld: string) => (
            <Button
              key={fld}
              size="sm"
              variant={activeFolder === fld ? "primary" : "secondary"}
              onClick={() => setActiveFolder(activeFolder === fld ? "" : fld)}
            >
              /{fld}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              className="pl-8"
              placeholder="Search vault..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
            />
          </div>
          <Button size="sm" variant={viewMode === "list" ? "primary" : "secondary"} onClick={() => setViewMode("list")}>
            <List className="w-3.5 h-3.5" />
          </Button>
          <Button size="sm" variant={viewMode === "grid" ? "primary" : "secondary"} onClick={() => setViewMode("grid")}>
            <LayoutGrid className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Share Link Notice */}
      {shareResult && shareModalFile && (
        <Card className="p-4 border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/30 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <strong>Expiring Share Link for {shareModalFile.original_name}:</strong>{" "}
            <code className="px-1.5 py-0.5 rounded bg-white dark:bg-zinc-900">{shareResult.share_url}</code>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="danger" onClick={() => revokeShareLink(shareModalFile)}>
              Revoke Link
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setShareResult(null)}>
              Close
            </Button>
          </div>
        </Card>
      )}

      {/* Safe Preview Modal */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => {
            URL.revokeObjectURL(previewUrl.url);
            setPreviewUrl(null);
          }}
        >
          <Card className="w-full max-w-3xl p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">{previewUrl.name}</div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  URL.revokeObjectURL(previewUrl.url);
                  setPreviewUrl(null);
                }}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
            {previewUrl.mime.startsWith("image/") ? (
              <img src={previewUrl.url} alt={previewUrl.name} className="max-h-[70vh] mx-auto rounded-lg" />
            ) : (
              <iframe src={previewUrl.url} title={previewUrl.name} className="w-full h-[70vh] rounded-lg border" />
            )}
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className={`${selectedUsage ? "lg:col-span-8" : "lg:col-span-12"} overflow-hidden`}>
          {files.length === 0 ? (
            <div className="p-10 text-center text-xs text-zinc-500">
              No files found in this view. Upload files above or collect them via Form Studio.
            </div>
          ) : viewMode === "list" ? (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {files.map((f) => (
                <div
                  key={f.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                      {renderIcon(f.mime_type)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate flex items-center gap-1.5">
                        {f.original_name}
                        {f.folder_path && <Badge tone="neutral">/{f.folder_path}</Badge>}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {f.mime_type} · {((f.size_bytes || 0) / 1024).toFixed(1)} KB
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="ghost" onClick={() => toggleFavorite(f)} title="Favorite">
                      <Star className={`w-3.5 h-3.5 ${f.is_favorite ? "fill-amber-400 text-amber-400" : ""}`} />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => openPreview(f)} title="Safe Preview">
                      <Eye className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => inspectUsage(f)} title="Usage & Checksum">
                      <ShieldCheck className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => createShareLink(f)} title="Expiring Share Link">
                      <Share2 className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => downloadFile(f)}>
                      <Download className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => deleteFile(f.id)}>
                      <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {files.map((f) => (
                <div key={f.id} className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    {renderIcon(f.mime_type)}
                    <button onClick={() => toggleFavorite(f)} className="cursor-pointer">
                      <Star className={`w-3.5 h-3.5 ${f.is_favorite ? "fill-amber-400 text-amber-400" : "text-zinc-400"}`} />
                    </button>
                  </div>
                  <div className="font-semibold truncate">{f.original_name}</div>
                  <div className="text-[11px] text-zinc-500">{((f.size_bytes || 0) / 1024).toFixed(1)} KB</div>
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => openPreview(f)}>Preview</Button>
                    <Button size="sm" variant="ghost" onClick={() => downloadFile(f)}>
                      <Download className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {selectedUsage && (
          <Card className="lg:col-span-4 p-4 space-y-3 h-fit text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">File Usage &amp; Integrity</h3>
              <Button size="sm" variant="ghost" onClick={() => setSelectedUsage(null)}>
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
            <div className="space-y-1.5">
              <div><strong>Name:</strong> {selectedUsage.original_name}</div>
              <div><strong>Uploaded By:</strong> {selectedUsage.uploaded_by || "Public Form"}</div>
              <div><strong>Linked Form:</strong> {selectedUsage.form?.title || "None"}</div>
              <div><strong>Linked Response:</strong> {selectedUsage.response_id || "None"}</div>
              <div><strong>Share Link Active:</strong> {selectedUsage.share_active ? "Yes" : "No"}</div>
              <div className="pt-1">
                <div className="text-[11px] text-zinc-500">SHA-256 Checksum</div>
                <code className="block p-2 rounded bg-zinc-100 dark:bg-zinc-900 break-all text-[10px]">
                  {selectedUsage.sha256_checksum || "N/A"}
                </code>
              </div>
            </div>
          </Card>
        )}
      </div>
    </ModuleShell>
  );
};

/* ============================================================================
   5. ANVAYA MARKETPLACE (Discovery, Creator Submission, Moderation, Reviews)
   ============================================================================ */
export const MarketplacePage: React.FC = () => {
  const { addToast } = useAppStore();
  const navigate = useNavigate();
  const [items, setItems] = useState<any[]>([]);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [includePending, setIncludePending] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);

  // Creator submission state
  const [showSubmit, setShowSubmit] = useState(false);
  const [title, setTitle] = useState("");
  const [itemType, setItemType] = useState("form_template");
  const [category, setCategory] = useState("business");
  const [description, setDescription] = useState("");

  // Review state
  const [reviewTarget, setReviewTarget] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const load = () => {
    const qs = includePending ? "?include_pending=1" : "";
    apiRequest(`/api/v1/ecosystem/marketplace/${qs}`)
      .then((r) => setItems(r.results || r || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [includePending]);

  const submitListing = async () => {
    if (!title.trim()) return;
    try {
      await apiRequest("/api/v1/ecosystem/marketplace/", {
        method: "POST",
        body: {
          title: title.trim(),
          item_type: itemType,
          category,
          description: description.trim() || "Community submitted template",
          payload: { fields: [{ key: "full_name", label: "Full Name", type: "short_text", required: true }] },
        },
      });
      setTitle("");
      setDescription("");
      setShowSubmit(false);
      setIncludePending(true);
      addToast("Listing submitted for moderation review (pending_review)", "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Submission failed", "error");
    }
  };

  const moderateItem = async (id: string, decision: "approve" | "reject" | "suspend") => {
    try {
      await apiRequest(`/api/v1/ecosystem/marketplace/${id}/moderate/`, {
        method: "POST",
        body: { decision },
      });
      addToast(`Listing ${decision}d`, "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Admin role required to moderate", "error");
    }
  };

  const reportItem = async (id: string) => {
    try {
      await apiRequest(`/api/v1/ecosystem/marketplace/${id}/report/`, {
        method: "POST",
        body: { reason: "Flagged for moderation inspection" },
      });
      addToast("Listing reported for moderation", "info");
      load();
    } catch (e: any) {
      addToast(e.message || "Report failed", "error");
    }
  };

  const openReviews = async (item: any) => {
    setReviewTarget(item);
    try {
      const res = await apiRequest(`/api/v1/ecosystem/marketplace/${item.id}/reviews/`);
      setReviews(Array.isArray(res) ? res : res.results || []);
    } catch {
      setReviews([]);
    }
  };

  const submitReview = async () => {
    if (!reviewTarget) return;
    try {
      await apiRequest(`/api/v1/ecosystem/marketplace/${reviewTarget.id}/reviews/`, {
        method: "POST",
        body: { rating, comment },
      });
      setComment("");
      addToast("Review posted & rating updated", "success");
      openReviews(reviewTarget);
      load();
    } catch (e: any) {
      addToast(e.message || "Review failed", "error");
    }
  };

  const installItem = async (id: string) => {
    setInstallingId(id);
    try {
      const res = await apiRequest(`/api/v1/ecosystem/marketplace/${id}/install/`, { method: "POST" });
      addToast(res.detail || "Template installed to workspace!", "success");
      if (res.form_id) navigate(`/app/forms/${res.form_id}`);
      load();
    } catch (e: any) {
      addToast(e.message || "Install failed", "error");
    } finally {
      setInstallingId(null);
    }
  };

  const filtered = items.filter((m) => {
    if (typeFilter !== "all" && m.item_type !== typeFilter) return false;
    if (
      query.trim() &&
      !`${m.title} ${m.description} ${m.category}`.toLowerCase().includes(query.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Store className="w-5 h-5" />}
        title="Anvaya Marketplace"
        subtitle="Moderated community templates, creator submissions, verified reviews, abuse reporting, and safe secret-scrubbed installs."
        badge={<Badge tone="indigo">{items.length} Listings</Badge>}
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={includePending ? "primary" : "secondary"}
              onClick={() => setIncludePending(!includePending)}
            >
              {includePending ? "Showing Pending Queue" : "Moderation Queue"}
            </Button>
            <Button size="sm" onClick={() => setShowSubmit(!showSubmit)}>
              <Plus className="w-3.5 h-3.5" /> Submit Listing
            </Button>
          </div>
        }
      />

      {showSubmit && (
        <Card className="p-5 space-y-3 border-indigo-400">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Submit New Marketplace Template</h2>
            <Badge tone="amber">Enters Pending Review</Badge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-5">
              <Input placeholder="Template title..." value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="sm:col-span-4">
              <Select value={itemType} onChange={(e) => setItemType(e.target.value)}>
                <option value="form_template">Form Template</option>
                <option value="workflow_template">Workflow Template</option>
                <option value="document_template">Document Template</option>
                <option value="application_template">Application Template</option>
              </Select>
            </div>
            <div className="sm:col-span-3">
              <Input placeholder="Category" value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
          </div>
          <Textarea rows={2} placeholder="Describe what this template solves..." value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="flex gap-2">
            <Button size="sm" onClick={submitListing}>Submit for Review</Button>
            <Button size="sm" variant="ghost" onClick={() => setShowSubmit(false)}>Cancel</Button>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Search templates, workflows, portals..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Select className="w-48" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">All Types</option>
          <option value="form_template">Form Templates</option>
          <option value="workflow_template">Workflow Templates</option>
          <option value="document_template">Document Templates</option>
          <option value="application_template">Application Templates</option>
        </Select>
      </div>

      {/* Reviews Panel */}
      {reviewTarget && (
        <Card className="p-5 space-y-3 border-indigo-400">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Reviews for {reviewTarget.title}</h3>
            <Button size="sm" variant="ghost" onClick={() => setReviewTarget(null)}>
              <X className="w-4 h-4" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select className="w-28" value={String(rating)} onChange={(e) => setRating(Number(e.target.value))}>
              <option value="5">5 Stars</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
              <option value="2">2 Stars</option>
              <option value="1">1 Star</option>
            </Select>
            <Input className="flex-1" placeholder="Write an honest review..." value={comment} onChange={(e) => setComment(e.target.value)} />
            <Button size="sm" onClick={submitReview}>Post Review</Button>
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
            {reviews.length === 0 ? (
              <p className="text-zinc-500">No reviews yet.</p>
            ) : (
              reviews.map((r) => (
                <div key={r.id} className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <strong>{r.author_name}</strong>
                    <Badge tone="amber">{r.rating} / 5</Badge>
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">{r.comment}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((m) => (
          <Card key={m.id} className="p-5 flex flex-col justify-between gap-4 hover:border-indigo-400/60 transition-colors">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="indigo">{m.item_type || "template"}</Badge>
                <Badge
                  tone={
                    m.moderation_status === "approved"
                      ? "green"
                      : m.moderation_status === "pending_review"
                      ? "amber"
                      : "red"
                  }
                >
                  {m.moderation_status || "approved"}
                </Badge>
              </div>
              <h3 className="text-sm font-semibold">{m.title}</h3>
              <p className="text-xs text-zinc-500 leading-relaxed">{m.description}</p>
              <div className="flex items-center gap-3 text-[11px] text-zinc-500 pt-1">
                <span>★ {m.rating_avg ? Number(m.rating_avg).toFixed(1) : "New"}</span>
                <span>{m.install_count || 0} installs</span>
                <span>v{m.version || "1.0.0"}</span>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                {m.moderation_status === "approved" && (
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() => installItem(m.id)}
                    disabled={installingId === m.id}
                  >
                    {installingId === m.id ? "Installing..." : "Install"}
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => openReviews(m)}>
                  <Star className="w-3.5 h-3.5" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => reportItem(m.id)} title="Report listing">
                  <Flag className="w-3.5 h-3.5 text-zinc-400" />
                </Button>
              </div>
              {includePending && m.moderation_status !== "approved" && (
                <div className="flex gap-1.5 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                  <Button size="sm" variant="secondary" className="flex-1" onClick={() => moderateItem(m.id, "approve")}>
                    <Check className="w-3.5 h-3.5 text-emerald-500" /> Approve
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => moderateItem(m.id, "reject")}>
                    <X className="w-3.5 h-3.5 text-rose-500" /> Reject
                  </Button>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>
    </ModuleShell>
  );
};
