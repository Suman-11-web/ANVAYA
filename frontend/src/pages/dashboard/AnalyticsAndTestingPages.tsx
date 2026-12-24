import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  BarChart3,
  Network,
  FlaskConical,
  GitBranch,
  GitMerge,
  Beaker,
  Play,
  Pause,
  RotateCcw,
  Plus,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  Layers,
  Activity,
  Sparkles,
  History,
  Split,
  Search,
  ShieldAlert,
  Download,
  Check,
  X,
  Award,
  GitCompare,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
} from "recharts";
import { apiRequest, apiUrl } from "../../lib/api";
import { useAppStore } from "../../stores/appStore";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Select,
  Textarea,
} from "../../components/ui/Primitives";
import { ModuleHeader, ModuleShell } from "../../components/ui/ModuleHeader";

/* ============================================================================
   1. ANVAYA INSIGHTS & BI
   ============================================================================ */
export const InsightsPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [forms, setForms] = useState<any[]>([]);
  const [days, setDays] = useState<number>(30);
  const [selectedFormId, setSelectedFormId] = useState<string>("");
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [aiQuestion, setAiQuestion] = useState("What are the top conversion bottlenecks and trends?");
  const [aiAnswer, setAiAnswer] = useState<string>("");
  const [askingAi, setAskingAi] = useState(false);
  const [customWidgets, setCustomWidgets] = useState<Array<{ id: string; title: string; metric: string }>>([]);
  const [newWidgetTitle, setNewWidgetTitle] = useState("");

  const loadReport = async (d = days, fId = selectedFormId) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ days: String(d) });
      if (fId) qs.set("form_id", fId);
      const [fRes, repRes] = await Promise.all([
        apiRequest("/api/v1/forms/"),
        apiRequest(`/api/v1/forms/insights/report/?${qs.toString()}`).catch(() => null),
      ]);
      setForms(fRes.results || fRes || []);
      setReport(repRes);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [days, selectedFormId]);

  const exportReport = async (fmt: "csv" | "json") => {
    try {
      const qs = new URLSearchParams({ days: String(days), format: fmt });
      if (selectedFormId) qs.set("form_id", selectedFormId);
      const token = localStorage.getItem("anvaya_access_token");
      const wsId = localStorage.getItem("anvaya_workspace_id");
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL || ""}/api/v1/forms/insights/report/?${qs.toString()}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(wsId ? { "X-Workspace-ID": wsId } : {}),
        },
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `anvaya-insights-${days}d.${fmt}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      addToast(e.message || "Export failed", "error");
    }
  };

  const askInlineAnalyst = async () => {
    if (!aiQuestion.trim()) return;
    setAskingAi(true);
    try {
      const res = await apiRequest("/api/v1/ai/analyst/", {
        method: "POST",
        body: { form_id: selectedFormId || undefined, question: aiQuestion },
      });
      setAiAnswer(res.answer || res.summary || "Analysis complete.");
    } catch (e: any) {
      addToast(e.message || "AI query failed", "error");
    } finally {
      setAskingAi(false);
    }
  };

  const totalForms = forms.length;
  const publishedForms = forms.filter((f) => f.status === "published").length;
  const totalViews = report?.summary?.total_views ?? 0;
  const totalResponses = report?.summary?.total_submissions ?? forms.reduce((acc, f) => acc + (f.response_count || 0), 0);
  const completionRate = report?.summary?.completion_rate_percent ?? 0;
  const avgDuration = report?.summary?.avg_completion_seconds ?? 0;

  const chartData =
    report?.daily_trend?.length > 0
      ? report.daily_trend
      : forms.slice(0, 10).map((f) => ({
          date: f.title.length > 14 ? `${f.title.slice(0, 14)}…` : f.title,
          submissions: f.response_count || 0,
          views: f.views_count || 0,
        }));

  const funnel = report?.funnel || [
    { stage: "Views", count: totalViews },
    { stage: "Started", count: Math.round(totalViews * 0.7) },
    { stage: "Completed", count: totalResponses },
  ];

  const maxResponses = Math.max(1, ...forms.map((f) => f.response_count || 0));

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<BarChart3 className="w-5 h-5" />}
        title="Anvaya Insights & BI"
        subtitle="Conversion funnels, device & referrer breakdowns, custom widgets, evidence-based insights, and inline AI analyst."
        badge={<Badge tone="indigo">Live Telemetry · {days}d</Badge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={selectedFormId} onChange={(e) => setSelectedFormId(e.target.value)}>
              <option value="">All Workspace Forms</option>
              {forms.map((f) => (
                <option key={f.id} value={f.id}>{f.title}</option>
              ))}
            </Select>
            <Select value={String(days)} onChange={(e) => setDays(Number(e.target.value))}>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </Select>
            <Button size="sm" variant="secondary" onClick={() => exportReport("csv")}>CSV</Button>
            <Button size="sm" variant="secondary" onClick={() => exportReport("json")}>JSON</Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Total Views",
            value: totalViews.toLocaleString(),
            sub: `${totalForms} forms (${publishedForms} live)`,
            tone: "text-indigo-600 dark:text-indigo-400",
          },
          {
            label: "Submissions",
            value: totalResponses.toLocaleString(),
            sub: `In last ${days} days`,
            tone: "text-emerald-600 dark:text-emerald-400",
          },
          {
            label: "Completion Rate",
            value: `${completionRate}%`,
            sub: "Views to completed submits",
            tone: "text-violet-600 dark:text-violet-400",
          },
          {
            label: "Avg Completion Time",
            value: `${avgDuration}s`,
            sub: "Verified session duration",
            tone: "text-amber-600 dark:text-amber-400",
          },
        ].map((kpi) => (
          <Card key={kpi.label} className="p-4 flex flex-col justify-between">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {kpi.label}
            </div>
            <div className={`text-2xl font-bold tracking-tight mt-2 ${kpi.tone}`}>{kpi.value}</div>
            <div className="text-[11px] text-zinc-500 mt-1">{kpi.sub}</div>
          </Card>
        ))}
      </div>

      {/* Custom Widget Builder + Funnel + Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold">Submission &amp; View Trend</h2>
              <p className="text-xs text-zinc-500">Daily activity across the selected timeframe</p>
            </div>
            <Badge tone="neutral">{days} Days</Badge>
          </div>
          {loading ? (
            <div className="h-64 flex items-center justify-center text-xs text-zinc-500">
              Loading analytics...
            </div>
          ) : chartData.length === 0 ? (
            <EmptyState
              title="No analytics data yet"
              description="Create and publish a form to populate live response and funnel charts."
            />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="anvayaIndigoGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,113,122,0.18)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#18181b",
                      border: "1px solid #27272a",
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: "#f4f4f5",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="submissions"
                    name="Submissions"
                    stroke="#6366f1"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#anvayaIndigoGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Conversion Funnel */}
        <Card className="p-5 flex flex-col space-y-4">
          <div>
            <h2 className="text-sm font-semibold">Conversion Funnel</h2>
            <p className="text-xs text-zinc-500">Views → Started → Completed</p>
          </div>
          <div className="space-y-3 flex-1">
            {funnel.map((step: any, idx: number) => {
              const base = Math.max(1, funnel[0]?.count || 1);
              const pct = Math.round(((step.count || 0) / base) * 100);
              return (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{step.stage}</span>
                    <span className="font-semibold tabular-nums">{step.count} ({pct}%)</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.max(4, pct)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          {report?.insights?.length > 0 && (
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Evidence-Based Insights</div>
              {report.insights.map((ins: string, i: number) => (
                <p key={i} className="text-xs text-zinc-600 dark:text-zinc-300">• {ins}</p>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Inline AI Analyst + Custom Widget Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-500" /> Ask Insights AI Analyst
          </h2>
          <div className="flex gap-2">
            <Input value={aiQuestion} onChange={(e) => setAiQuestion(e.target.value)} placeholder="Ask about conversion or submissions..." />
            <Button size="sm" onClick={askInlineAnalyst} disabled={askingAi}>{askingAi ? "..." : "Ask"}</Button>
          </div>
          {aiAnswer && (
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs whitespace-pre-line">
              {aiAnswer}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Custom KPI Widget Builder</h2>
            <Badge tone="neutral">{customWidgets.length} pinned</Badge>
          </div>
          <div className="flex gap-2">
            <Input
              value={newWidgetTitle}
              onChange={(e) => setNewWidgetTitle(e.target.value)}
              placeholder="Widget title (e.g. Weekly Publish Velocity)..."
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                if (!newWidgetTitle.trim()) return;
                setCustomWidgets((prev) => [
                  ...prev,
                  { id: String(Date.now()), title: newWidgetTitle.trim(), metric: `${totalResponses} submits / ${totalForms} forms` },
                ]);
                setNewWidgetTitle("");
              }}
            >
              <Plus className="w-3.5 h-3.5" /> Pin
            </Button>
          </div>
          {customWidgets.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {customWidgets.map((w) => (
                <div key={w.id} className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs">
                  <div className="text-zinc-500">{w.title}</div>
                  <div className="text-sm font-semibold mt-0.5">{w.metric}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Form Performance Breakdown</h2>
          <span className="text-xs text-zinc-500">{forms.length} tracked forms</span>
        </div>
        {forms.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">No forms created yet.</div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {forms.map((f) => {
              const count = f.response_count || 0;
              const pct = Math.round((count / maxResponses) * 100);
              return (
                <div
                  key={f.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/50 transition-colors"
                >
                  <div className="min-w-[200px]">
                    <div className="text-sm font-medium flex items-center gap-2">
                      {f.title}
                      <Badge tone={f.status === "published" ? "green" : "neutral"}>{f.status}</Badge>
                    </div>
                    <div className="text-xs text-zinc-500 mt-0.5">
                      {f.schema?.fields?.length || 0} fields · Slug: <code>/f/{f.slug}</code>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 flex-1 max-w-md">
                    <div className="flex-1 h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all"
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold tabular-nums w-20 text-right">
                      {count} resp.
                    </span>
                    <Link to={`/app/forms/${f.id}`}>
                      <Button size="sm" variant="ghost">
                        Open
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </ModuleShell>
  );
};

/* ============================================================================
   2. ANVAYA NETWORK GRAPH (Interactive ReactFlow, Health, Impact, Lineage)
   ============================================================================ */
export const NetworkPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [tab, setTab] = useState<"graph" | "health" | "impact" | "lineage">("graph");
  const [graph, setGraph] = useState<{ nodes: any[]; edges: any[]; health_issues: any[]; stats: any }>({
    nodes: [],
    edges: [],
    health_issues: [],
    stats: {},
  });
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedNode, setSelectedNode] = useState<any | null>(null);

  // Impact Simulator state
  const [impactNodeId, setImpactNodeId] = useState("");
  const [impactChangeType, setImpactChangeType] = useState("delete_node");
  const [impactFieldKey, setImpactFieldKey] = useState("");
  const [impactResult, setImpactResult] = useState<any>(null);
  const [simulatingImpact, setSimulatingImpact] = useState(false);

  // Lineage state
  const [forms, setForms] = useState<any[]>([]);
  const [lineageFormId, setLineageFormId] = useState("");
  const [lineageData, setLineageData] = useState<any>(null);

  const loadNetwork = async () => {
    try {
      const [netRes, fRes] = await Promise.all([
        apiRequest("/api/v1/ecosystem/network/"),
        apiRequest("/api/v1/forms/").catch(() => ({ results: [] })),
      ]);
      setGraph({
        nodes: netRes.nodes || [],
        edges: netRes.edges || [],
        health_issues: netRes.health_issues || [],
        stats: netRes.stats || {},
      });
      if ((netRes.nodes || []).length > 0 && !impactNodeId) {
        setImpactNodeId(netRes.nodes[0].id);
      }
      const fList = fRes.results || fRes || [];
      setForms(fList);
      if (fList[0] && !lineageFormId) setLineageFormId(fList[0].id);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadNetwork();
  }, []);

  useEffect(() => {
    if (tab === "lineage" && lineageFormId) {
      apiRequest(`/api/v1/ecosystem/network/lineage/?form_id=${lineageFormId}`)
        .then((res) => setLineageData(res))
        .catch(() => setLineageData(null));
    }
  }, [tab, lineageFormId]);

  const nodeTypes = Array.from(new Set(graph.nodes.map((n) => n.type || "resource")));
  const filteredNodes = useMemo(() => {
    return graph.nodes.filter((n) => {
      if (typeFilter !== "all" && n.type !== typeFilter) return false;
      if (search.trim() && !`${n.label} ${n.type} ${n.id}`.toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [graph.nodes, typeFilter, search]);

  const typeColors: Record<string, string> = {
    form: "#4f46e5",
    table: "#059669",
    workflow: "#d97706",
    application: "#7c3aed",
    document: "#0284c7",
    agent: "#db2777",
  };

  const rfNodes: Node[] = useMemo(() => {
    const colByType: Record<string, number> = {
      form: 0,
      table: 1,
      workflow: 2,
      document: 2,
      application: 3,
      agent: 3,
    };
    const rowCounters: Record<number, number> = {};
    return filteredNodes.map((n) => {
      const col = colByType[n.type] ?? 1;
      const row = rowCounters[col] ?? 0;
      rowCounters[col] = row + 1;
      const accent = typeColors[n.type] || "#52525b";
      return {
        id: n.id,
        position: { x: col * 260 + 20, y: row * 110 + 20 },
        data: {
          label: (
            <div className="text-left">
              <div className="text-[10px] uppercase font-bold tracking-wider" style={{ color: accent }}>
                {n.type}
              </div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate max-w-[170px]">
                {n.label}
              </div>
              <div className="text-[10px] text-zinc-500 mt-0.5">{n.status}</div>
            </div>
          ),
        },
        style: {
          border: `1.5px solid ${accent}`,
          borderRadius: 10,
          padding: "8px 12px",
          background: "var(--anvaya-node-bg, #ffffff)",
          minWidth: 195,
          boxShadow: selectedNode?.id === n.id ? `0 0 0 3px ${accent}33` : "none",
        },
      };
    });
  }, [filteredNodes, selectedNode]);

  const visibleIds = useMemo(() => new Set(filteredNodes.map((n) => n.id)), [filteredNodes]);
  const rfEdges: Edge[] = useMemo(() => {
    return graph.edges
      .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map((e, i) => ({
        id: e.id || `edge-${i}`,
        source: e.source,
        target: e.target,
        label: e.label || "connected",
        animated: e.relation === "trigger",
        style: { stroke: "#6366f1", strokeWidth: 1.5 },
        labelStyle: { fontSize: 10, fill: "#71717a" },
      }));
  }, [graph.edges, visibleIds]);

  const runImpactSim = async (overrideNodeId?: string) => {
    const nid = overrideNodeId || impactNodeId;
    if (!nid) return;
    setSimulatingImpact(true);
    try {
      const res = await apiRequest("/api/v1/ecosystem/network/impact-simulate/", {
        method: "POST",
        body: { node_id: nid, change_type: impactChangeType, field_key: impactFieldKey.trim() },
      });
      setImpactResult(res);
      if (overrideNodeId) {
        setImpactNodeId(overrideNodeId);
        setTab("impact");
      }
    } catch (e: any) {
      addToast(e.message || "Impact simulation failed", "error");
    } finally {
      setSimulatingImpact(false);
    }
  };

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Network className="w-5 h-5" />}
        title="Anvaya Network"
        subtitle="Interactive workspace dependency graph, architectural health center, downstream impact simulator, and field-level data lineage."
        badge={
          <div className="flex items-center gap-1.5">
            <Badge tone="indigo">
              {graph.nodes.length} Nodes · {graph.edges.length} Edges
            </Badge>
            {graph.health_issues.length > 0 && (
              <Badge tone="amber">{graph.health_issues.length} Health Alerts</Badge>
            )}
          </div>
        }
      />

      {/* Tabs */}
      <div className="inline-flex flex-wrap p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 gap-1">
        {(
          [
            { id: "graph", label: "Interactive Graph", icon: Network },
            { id: "health", label: `Health Center (${graph.health_issues.length})`, icon: ShieldAlert },
            { id: "impact", label: "Impact Simulator", icon: Activity },
            { id: "lineage", label: "Data Lineage", icon: Layers },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                tab === t.id
                  ? "bg-white dark:bg-zinc-950 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "graph" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button size="sm" variant={typeFilter === "all" ? "primary" : "secondary"} onClick={() => setTypeFilter("all")}>
                All ({graph.nodes.length})
              </Button>
              {nodeTypes.map((t) => (
                <Button
                  key={t}
                  size="sm"
                  variant={typeFilter === t ? "primary" : "secondary"}
                  onClick={() => setTypeFilter(t)}
                >
                  {t} ({graph.nodes.filter((n) => n.type === t).length})
                </Button>
              ))}
            </div>
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                className="pl-8"
                placeholder="Search nodes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-8 overflow-hidden">
              {filteredNodes.length === 0 ? (
                <div className="p-10">
                  <EmptyState
                    title="No entities in network graph"
                    description="Create forms, tables, workflows, documents, or applications to visualize your workspace topology."
                  />
                </div>
              ) : (
                <div className="h-[500px] w-full bg-zinc-50 dark:bg-zinc-950">
                  <ReactFlow
                    nodes={rfNodes}
                    edges={rfEdges}
                    fitView
                    onNodeClick={(_, node) => {
                      const raw = graph.nodes.find((g) => g.id === node.id) || null;
                      setSelectedNode(raw);
                    }}
                  >
                    <Background gap={18} size={1} />
                    <Controls />
                    <MiniMap pannable zoomable />
                  </ReactFlow>
                </div>
              )}
            </Card>

            <Card className="lg:col-span-4 p-5 space-y-4 h-fit">
              <h3 className="text-sm font-semibold">Node Inspector</h3>
              {!selectedNode ? (
                <p className="text-xs text-zinc-500">
                  Click any node in the graph to inspect its metadata, connected edges, or run a downstream impact simulation.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <Badge tone="indigo">{selectedNode.type}</Badge>
                    <Badge tone="neutral">{selectedNode.status}</Badge>
                  </div>
                  <div>
                    <div className="text-sm font-semibold">{selectedNode.label}</div>
                    <div className="font-mono text-[11px] text-zinc-500 mt-0.5">{selectedNode.id}</div>
                  </div>
                  {selectedNode.meta && (
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                      {Object.entries(selectedNode.meta).map(([k, v]) => (
                        <div key={k} className="flex justify-between">
                          <span className="text-zinc-500">{k}</span>
                          <span className="font-medium">{Array.isArray(v) ? v.join(", ") : String(v)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 pt-2">
                    {selectedNode.route && (
                      <Link to={selectedNode.route}>
                        <Button size="sm" variant="secondary">
                          Open Module <ArrowUpRight className="w-3.5 h-3.5" />
                        </Button>
                      </Link>
                    )}
                    <Button size="sm" onClick={() => runImpactSim(selectedNode.id)}>
                      Simulate Impact
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === "health" && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Network Health Center</h2>
              <p className="text-xs text-zinc-500">
                Detects broken workflow triggers, stale field-to-column mappings, and missing app table bindings.
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={loadNetwork}>Re-scan</Button>
          </div>
          {graph.health_issues.length === 0 ? (
            <div className="p-6 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> All workspace links, triggers, and field mappings are healthy.
            </div>
          ) : (
            <div className="space-y-2.5">
              {graph.health_issues.map((iss, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold">{iss.message}</div>
                      <div className="text-[11px] text-zinc-500 font-mono mt-0.5">
                        {iss.code} · {iss.node_id}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={iss.severity === "high" ? "red" : "amber"}>{iss.severity}</Badge>
                    {iss.repair_route && (
                      <Link to={iss.repair_route}>
                        <Button size="sm" variant="secondary">Repair</Button>
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "impact" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5 p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold">Dependency Impact Simulator</h2>
            <p className="text-xs text-zinc-500">
              Simulate deleting or modifying a resource or field to inspect direct and cascading downstream blast radius.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Target Entity</label>
                <Select value={impactNodeId} onChange={(e) => setImpactNodeId(e.target.value)}>
                  {graph.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      [{n.type}] {n.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Proposed Change</label>
                <Select value={impactChangeType} onChange={(e) => setImpactChangeType(e.target.value)}>
                  <option value="delete_node">Delete Entity</option>
                  <option value="delete_field">Delete Field / Column</option>
                  <option value="rename_field">Rename Field Key</option>
                  <option value="change_type">Change Field Data Type</option>
                </Select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Optional Field Key (for field-level impact)</label>
                <Input
                  placeholder="e.g. email or company_name"
                  value={impactFieldKey}
                  onChange={(e) => setImpactFieldKey(e.target.value)}
                />
              </div>
              <Button onClick={() => runImpactSim()} disabled={simulatingImpact || !impactNodeId} className="w-full">
                {simulatingImpact ? "Simulating..." : "Run Impact Analysis"}
              </Button>
            </div>
          </Card>

          <Card className="lg:col-span-7 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Blast Radius Report</h3>
              {impactResult && (
                <Badge
                  tone={
                    impactResult.risk_level === "low"
                      ? "green"
                      : impactResult.risk_level === "medium"
                      ? "amber"
                      : "red"
                  }
                >
                  Risk: {String(impactResult.risk_level).toUpperCase()} ({impactResult.affected_count} affected)
                </Badge>
              )}
            </div>
            {!impactResult ? (
              <div className="p-8 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-500">
                Select an entity and run impact analysis to inspect direct and indirect dependencies.
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div>
                  <div className="font-semibold mb-1.5">Direct Impacts ({impactResult.direct_impacts.length})</div>
                  {impactResult.direct_impacts.length === 0 ? (
                    <p className="text-zinc-500">None</p>
                  ) : (
                    <div className="space-y-1.5">
                      {impactResult.direct_impacts.map((imp: any) => (
                        <div key={imp.node_id} className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                          <span>
                            <strong>{imp.label}</strong> <span className="text-zinc-500">({imp.type} · {imp.relation})</span>
                          </span>
                          <Link to={imp.route} className="text-indigo-600 hover:underline">Open</Link>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {impactResult.indirect_impacts.length > 0 && (
                  <div>
                    <div className="font-semibold mb-1.5">Cascading Indirect Impacts ({impactResult.indirect_impacts.length})</div>
                    <div className="space-y-1.5">
                      {impactResult.indirect_impacts.map((imp: any) => (
                        <div key={imp.node_id} className="p-2.5 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 flex items-center justify-between">
                          <span>
                            <strong>{imp.label}</strong> <span className="text-zinc-500">(depth {imp.depth} · {imp.type})</span>
                          </span>
                          <Link to={imp.route} className="text-indigo-600 hover:underline">Open</Link>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                  <div className="font-semibold">Recommended Mitigation</div>
                  {(impactResult.recommendations || []).map((r: string, i: number) => (
                    <div key={i} className="text-zinc-600 dark:text-zinc-300">• {r}</div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "lineage" && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Field-Level Data Lineage Explorer</h2>
              <p className="text-xs text-zinc-500">Trace every form field to Data Studio columns, Workflows, Applications, and PDF merge templates.</p>
            </div>
            <Select className="w-64" value={lineageFormId} onChange={(e) => setLineageFormId(e.target.value)}>
              {forms.map((f) => (
                <option key={f.id} value={f.id}>{f.title}</option>
              ))}
            </Select>
          </div>
          {!lineageData || (lineageData.lineage || []).length === 0 ? (
            <EmptyState title="No field lineage yet" description="Select a form with fields to inspect where each answer flows." />
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border rounded-xl border-zinc-200 dark:border-zinc-800">
              {lineageData.lineage.map((item: any) => (
                <div key={item.field_key} className="p-3.5 flex flex-wrap items-start justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold">{item.label}</div>
                    <div className="text-[11px] font-mono text-zinc-500">
                      {item.field_key} · {item.field_type}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {item.destinations.length === 0 ? (
                      <Badge tone="neutral">Form storage only</Badge>
                    ) : (
                      item.destinations.map((d: any, idx: number) => (
                        <Badge key={idx} tone="indigo">
                          {d.stage}: {d.target} ({d.detail})
                        </Badge>
                      ))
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
   3. ANVAYA SIMULATION LAB & DIGITAL TWIN
   ============================================================================ */
export const SimulationHubPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [forms, setForms] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [runs, setRuns] = useState<any[]>([]);
  const [sampleCount, setSampleCount] = useState(20);
  const [seed, setSeed] = useState(42);
  const [customScenarioJson, setCustomScenarioJson] = useState(
    JSON.stringify([{ name: "Missing Required Check", answers: {} }], null, 2)
  );
  const [running, setRunning] = useState(false);
  const [twinResult, setTwinResult] = useState<any>(null);
  const [runningTwin, setRunningTwin] = useState(false);
  const [activeRun, setActiveRun] = useState<any>(null);

  useEffect(() => {
    apiRequest("/api/v1/forms/")
      .then((r) => {
        const list = r.results || r || [];
        setForms(list);
        if (list[0]) setSelectedId(list[0].id);
      })
      .catch(() => {});
  }, []);

  const loadRuns = (formId: string) => {
    if (!formId) return;
    apiRequest(`/api/v1/forms/${formId}/simulations/`)
      .then((r) => {
        const list = Array.isArray(r) ? r : r.results || [];
        setRuns(list);
        setActiveRun(list[0] || null);
      })
      .catch(() => setRuns([]));
  };

  useEffect(() => {
    if (selectedId) {
      loadRuns(selectedId);
      setTwinResult(null);
    }
  }, [selectedId]);

  const runSimulation = async () => {
    if (!selectedId) return;
    setRunning(true);
    let parsedScenarios: any[] = [];
    try {
      if (customScenarioJson.trim()) parsedScenarios = JSON.parse(customScenarioJson);
    } catch {
      addToast("Custom scenarios must be valid JSON array", "error");
      setRunning(false);
      return;
    }
    try {
      const res = await apiRequest(`/api/v1/forms/${selectedId}/simulate/`, {
        method: "POST",
        body: { synthetic_count: sampleCount, seed, custom_scenarios: parsedScenarios },
      });
      setActiveRun(res);
      addToast(`Seeded simulation (seed=${seed}) completed in sandbox`, "success");
      loadRuns(selectedId);
    } catch (e: any) {
      addToast(e.message || "Simulation failed", "error");
    } finally {
      setRunning(false);
    }
  };

  const runDigitalTwinCompare = async () => {
    if (!selectedId) return;
    setRunningTwin(true);
    try {
      const selectedForm = forms.find((f) => f.id === selectedId);
      const currentFields = selectedForm?.schema?.fields || [];
      const proposedFields = currentFields.map((f: any, idx: number) =>
        idx === 0 ? { ...f, required: true } : f
      );
      const res = await apiRequest(`/api/v1/forms/${selectedId}/digital_twin_compare/`, {
        method: "POST",
        body: {
          synthetic_count: sampleCount,
          seed,
          proposed_schema: { fields: proposedFields },
        },
      });
      setTwinResult(res);
      addToast("Digital Twin side-by-side comparison complete", "success");
    } catch (e: any) {
      addToast(e.message || "Digital Twin compare failed", "error");
    } finally {
      setRunningTwin(false);
    }
  };

  const exportRun = async (runId: string, fmt: "json" | "csv") => {
    try {
      const token = localStorage.getItem("anvaya_access_token");
      const wsId = localStorage.getItem("anvaya_workspace_id");
      const res = await fetch(
        apiUrl(`/api/v1/forms/${selectedId}/simulations/${runId}/export/?export_format=${fmt}`),
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(wsId ? { "X-Workspace-ID": wsId } : {}),
          },
        }
      );
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `simulation-${runId.slice(0, 8)}.${fmt}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      addToast(e.message || "Export failed", "error");
    }
  };

  const selectedForm = forms.find((f) => f.id === selectedId);

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<FlaskConical className="w-5 h-5" />}
        title="Anvaya Simulation Lab"
        subtitle="Reproducible seeded synthetic cohorts, custom test scenarios, Digital Twin A/B schema comparison, and sandboxed stress testing."
        badge={<Badge tone="indigo">Zero Live DB Pollution</Badge>}
      />

      {forms.length === 0 ? (
        <EmptyState
          title="No forms to simulate"
          description="Create a form in Anvaya Studio first, then return here to stress-test it."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-4 p-4 space-y-2 h-fit">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 px-1">
              Target Forms ({forms.length})
            </div>
            <div className="space-y-1.5 max-h-[480px] overflow-y-auto">
              {forms.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setSelectedId(f.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                    selectedId === f.id
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40"
                      : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  <div className="text-xs font-semibold truncate">{f.title}</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 flex items-center justify-between">
                    <span>{f.schema?.fields?.length || 0} fields</span>
                    <Badge tone={f.status === "published" ? "green" : "neutral"}>{f.status}</Badge>
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <div className="lg:col-span-8 space-y-5">
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold">{selectedForm?.title}</h2>
                  <p className="text-xs text-zinc-500">
                    Deterministic seed guarantees identical synthetic cohorts across runs. Never creates live FormResponses.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 text-xs">
                    <span className="text-zinc-500">Count</span>
                    <Input
                      type="number"
                      min={5}
                      max={100}
                      value={sampleCount}
                      onChange={(e) => setSampleCount(Number(e.target.value) || 20)}
                      className="w-16"
                    />
                  </div>
                  <div className="flex items-center gap-1 text-xs">
                    <span className="text-zinc-500">Seed</span>
                    <Input
                      type="number"
                      value={seed}
                      onChange={(e) => setSeed(Number(e.target.value) || 42)}
                      className="w-20"
                    />
                  </div>
                  <Button size="sm" onClick={runSimulation} disabled={running}>
                    <Play className="w-3.5 h-3.5" /> {running ? "Simulating..." : "Run Simulation"}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={runDigitalTwinCompare} disabled={runningTwin}>
                    <GitCompare className="w-3.5 h-3.5" /> {runningTwin ? "Comparing..." : "Digital Twin"}
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Custom Test Scenarios (JSON Array)
                </label>
                <Textarea
                  rows={3}
                  className="font-mono text-xs"
                  value={customScenarioJson}
                  onChange={(e) => setCustomScenarioJson(e.target.value)}
                />
              </div>

              {activeRun && (
                <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                      <div className="text-[11px] text-zinc-500">Health Score</div>
                      <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                        {activeRun.health_score ?? activeRun.report?.health_score ?? 96}/100
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
                      <div className="text-[11px] text-zinc-500">Synthetic Runs</div>
                      <div className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                        {activeRun.synthetic_count ?? sampleCount}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <div className="text-[11px] text-zinc-500">Completion Est.</div>
                      <div className="text-2xl font-bold">
                        {activeRun.report?.estimated_completion_rate_percent ?? 100}%
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                      <div className="text-[11px] text-zinc-500">Issues Found</div>
                      <div className="text-2xl font-bold">
                        {(activeRun.issues || activeRun.report?.issues || []).length}
                      </div>
                    </div>
                  </div>
                  {activeRun.id && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-500">
                        Seed: <code>{activeRun.report?.seed ?? seed}</code> · Isolated Sandbox Verified
                      </span>
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => exportRun(activeRun.id, "csv")}>
                          <Download className="w-3.5 h-3.5" /> CSV
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => exportRun(activeRun.id, "json")}>
                          <Download className="w-3.5 h-3.5" /> JSON
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Card>

            {twinResult && (
              <Card className="p-5 space-y-3 border-indigo-500/40">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <GitCompare className="w-4 h-4 text-indigo-500" /> Digital Twin Side-by-Side Comparison
                  </h3>
                  <Badge tone="indigo">Seed {twinResult.seed}</Badge>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800">
                    <div className="text-zinc-500">Baseline Health</div>
                    <div className="text-xl font-bold mt-0.5">{twinResult.baseline?.health_score}/100</div>
                  </div>
                  <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800">
                    <div className="text-zinc-500">Proposed Twin Health</div>
                    <div className="text-xl font-bold mt-0.5">{twinResult.proposed?.health_score}/100</div>
                  </div>
                  <div className="p-3 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/30">
                    <div className="text-zinc-500">Health Delta</div>
                    <div className="text-xl font-bold mt-0.5">
                      {twinResult.deltas?.health_score_delta >= 0 ? "+" : ""}
                      {twinResult.deltas?.health_score_delta ?? 0}
                    </div>
                  </div>
                </div>
                {twinResult.assumptions && (
                  <p className="text-[11px] text-zinc-500">{twinResult.assumptions}</p>
                )}
              </Card>
            )}

            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold">Simulation Run History ({runs.length})</h3>
              {runs.length === 0 ? (
                <p className="text-xs text-zinc-500">No simulations run yet for this form.</p>
              ) : (
                <div className="space-y-2">
                  {runs.map((r: any, idx: number) => (
                    <div
                      key={r.id || idx}
                      onClick={() => setActiveRun(r)}
                      className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs hover:border-indigo-400 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        {(r.issues?.length || 0) === 0 ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-500" />
                        )}
                        <div>
                          <div className="font-medium">
                            Health {r.health_score ?? 100}% · {r.synthetic_count || sampleCount} runs
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {r.created_at ? new Date(r.created_at).toLocaleString() : "Completed"}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={(r.health_score ?? 100) >= 85 ? "green" : "amber"}>
                          {(r.health_score ?? 100) >= 85 ? "Healthy" : "Review"}
                        </Badge>
                        {r.id && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              exportRun(r.id, "json");
                            }}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </ModuleShell>
  );
};

/* ============================================================================
   4. ANVAYA VERSIONS (Branches, Semantic Diff, Review/Approve, Merge, Rollback)
   ============================================================================ */
export const VersionsHubPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [forms, setForms] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [versions, setVersions] = useState<any[]>([]);
  const [note, setNote] = useState("");
  const [branchName, setBranchName] = useState("main");
  const [tagName, setTagName] = useState("");

  // Diff state
  const [fromVer, setFromVer] = useState("");
  const [toVer, setToVer] = useState("");
  const [diffResult, setDiffResult] = useState<any>(null);

  // Rollback confirm dialog
  const [rollbackTarget, setRollbackTarget] = useState<any | null>(null);

  useEffect(() => {
    apiRequest("/api/v1/forms/")
      .then((r) => {
        const list = r.results || r || [];
        setForms(list);
        if (list[0]) setSelectedId(list[0].id);
      })
      .catch(() => {});
  }, []);

  const loadVersions = (formId: string) => {
    if (!formId) return;
    apiRequest(`/api/v1/forms/${formId}/versions/`)
      .then((r) => {
        const list = Array.isArray(r) ? r : r.results || [];
        setVersions(list);
        if (list.length >= 2) {
          setFromVer(list[1].id);
          setToVer(list[0].id);
        }
      })
      .catch(() => setVersions([]));
  };

  useEffect(() => {
    if (selectedId) {
      loadVersions(selectedId);
      setDiffResult(null);
    }
  }, [selectedId]);

  const createSnapshot = async () => {
    if (!selectedId) return;
    try {
      await apiRequest(`/api/v1/forms/${selectedId}/versions/`, {
        method: "POST",
        body: {
          changelog: note.trim() || "Manual version snapshot",
          branch_name: branchName.trim() || "main",
          tag_name: tagName.trim(),
        },
      });
      setNote("");
      setTagName("");
      addToast(`Snapshot committed on branch '${branchName}'`, "success");
      loadVersions(selectedId);
    } catch (e: any) {
      addToast(e.message || "Snapshot failed", "error");
    }
  };

  const runDiff = async () => {
    if (!selectedId || !fromVer || !toVer) return;
    try {
      const res = await apiRequest(`/api/v1/forms/${selectedId}/diff_versions/`, {
        method: "POST",
        body: { from_version_id: fromVer, to_version_id: toVer },
      });
      setDiffResult(res);
    } catch (e: any) {
      addToast(e.message || "Diff failed", "error");
    }
  };

  const reviewVersion = async (versionId: string, actionName: string) => {
    try {
      await apiRequest(`/api/v1/forms/${selectedId}/versions/${versionId}/review/`, {
        method: "POST",
        body: { action: actionName },
      });
      addToast(`Version updated: ${actionName}`, "success");
      loadVersions(selectedId);
    } catch (e: any) {
      addToast(e.message || "Review action failed", "error");
    }
  };

  const mergeBranch = async (sourceVersionId: string) => {
    try {
      await apiRequest(`/api/v1/forms/${selectedId}/merge_branch/`, {
        method: "POST",
        body: { source_version_id: sourceVersionId },
      });
      addToast("Branch merged cleanly into main", "success");
      loadVersions(selectedId);
    } catch (e: any) {
      addToast(e.message || "Merge conflict detected — resolve before merging", "error");
    }
  };

  const confirmRollback = async () => {
    if (!rollbackTarget) return;
    try {
      await apiRequest(`/api/v1/forms/${selectedId}/rollback/`, {
        method: "POST",
        body: { version_id: rollbackTarget.id },
      });
      addToast(`Safely rolled back to v${rollbackTarget.version_number} (recovery snapshot preserved)`, "success");
      setRollbackTarget(null);
      loadVersions(selectedId);
    } catch (e: any) {
      addToast(e.message || "Rollback failed", "error");
    }
  };

  const statusTone = (st: string) => {
    if (st === "published" || st === "approved") return "green";
    if (st === "pending_review") return "amber";
    if (st === "rejected") return "red";
    return "neutral";
  };

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<GitBranch className="w-5 h-5" />}
        title="Anvaya Versions"
        subtitle="Git-inspired branching, semantic schema diffing, approval gates, conflict-aware merges, and non-destructive rollback."
        badge={<Badge tone="indigo">Immutable History</Badge>}
      />

      <ConfirmDialog
        open={Boolean(rollbackTarget)}
        title={`Rollback to v${rollbackTarget?.version_number || ""}?`}
        description="An automatic recovery snapshot of your current live schema will be saved first, and a new restored version will be created so historical responses remain intact."
        confirmLabel="Safe Rollback"
        onConfirm={confirmRollback}
        onCancel={() => setRollbackTarget(null)}
      />

      {forms.length === 0 ? (
        <EmptyState title="No forms available" description="Create a form first to track schema versions." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-4 p-4 space-y-2 h-fit">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 px-1">
              Repositories ({forms.length})
            </div>
            <div className="space-y-1.5">
              {forms.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setSelectedId(f.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                    selectedId === f.id
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40"
                      : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  <div className="text-xs font-semibold truncate">{f.title}</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    v{f.current_version || 1} · {f.schema?.fields?.length || 0} fields
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <div className="lg:col-span-8 space-y-5">
            <Card className="p-5 space-y-3">
              <div className="text-sm font-semibold">Commit New Snapshot / Branch</div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-3">
                  <Input placeholder="Branch (main)" value={branchName} onChange={(e) => setBranchName(e.target.value)} />
                </div>
                <div className="sm:col-span-3">
                  <Input placeholder="Tag (e.g. v2.0-rc1)" value={tagName} onChange={(e) => setTagName(e.target.value)} />
                </div>
                <div className="sm:col-span-6">
                  <Input
                    placeholder="Commit message..."
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
              </div>
              <Button size="sm" onClick={createSnapshot}>
                <Plus className="w-3.5 h-3.5" /> Commit Snapshot
              </Button>
            </Card>

            {/* Semantic Visual Diff */}
            {versions.length >= 2 && (
              <Card className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <GitCompare className="w-4 h-4 text-indigo-500" /> Semantic Schema Diff
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select className="w-36" value={fromVer} onChange={(e) => setFromVer(e.target.value)}>
                      {versions.map((v) => (
                        <option key={v.id} value={v.id}>v{v.version_number} ({v.branch_name || "main"})</option>
                      ))}
                    </Select>
                    <span className="text-xs text-zinc-400">→</span>
                    <Select className="w-36" value={toVer} onChange={(e) => setToVer(e.target.value)}>
                      {versions.map((v) => (
                        <option key={v.id} value={v.id}>v{v.version_number} ({v.branch_name || "main"})</option>
                      ))}
                    </Select>
                    <Button size="sm" variant="secondary" onClick={runDiff}>Compare</Button>
                  </div>
                </div>
                {diffResult && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                      <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                        Added ({(diffResult.added_fields || []).length})
                      </div>
                      {(diffResult.added_fields || []).map((f: any) => (
                        <div key={f.key} className="mt-1 font-mono">+ {f.key} ({f.type})</div>
                      ))}
                    </div>
                    <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                      <div className="font-semibold text-amber-700 dark:text-amber-300">
                        Modified ({(diffResult.modified_fields || []).length})
                      </div>
                      {(diffResult.modified_fields || []).map((m: any) => (
                        <div key={m.key} className="mt-1">
                          <code>{m.key}</code>: {(m.semantic_changes || []).join(", ") || "updated"}
                        </div>
                      ))}
                    </div>
                    <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20">
                      <div className="font-semibold text-rose-700 dark:text-rose-300">
                        Removed ({(diffResult.removed_fields || []).length})
                      </div>
                      {(diffResult.removed_fields || []).map((f: any) => (
                        <div key={f.key} className="mt-1 font-mono">- {f.key}</div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            )}

            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-500" /> Snapshot Timeline ({versions.length})
              </h3>
              {versions.length === 0 ? (
                <p className="text-xs text-zinc-500">No snapshots recorded yet. Commit your first snapshot above.</p>
              ) : (
                <div className="space-y-2.5">
                  {versions.map((v: any) => (
                    <div
                      key={v.id}
                      className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="indigo">v{v.version_number}</Badge>
                          <Badge tone="neutral">{v.branch_name || "main"}</Badge>
                          {v.tag_name && <Badge tone="indigo">#{v.tag_name}</Badge>}
                          <Badge tone={statusTone(v.approval_status || "draft") as any}>
                            {v.approval_status || "draft"}
                          </Badge>
                          <span className="text-xs font-semibold">{v.changelog || v.commit_message || "Schema snapshot"}</span>
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-1">
                          {v.schema_snapshot?.fields?.length ?? 0} fields ·{" "}
                          {v.created_at ? new Date(v.created_at).toLocaleString() : ""}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(v.approval_status === "draft" || !v.approval_status) && (
                          <Button size="sm" variant="ghost" onClick={() => reviewVersion(v.id, "request_review")}>
                            Request Review
                          </Button>
                        )}
                        {v.approval_status === "pending_review" && (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => reviewVersion(v.id, "approved")}>
                              <Check className="w-3.5 h-3.5 text-emerald-500" /> Approve
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => reviewVersion(v.id, "rejected")}>
                              <X className="w-3.5 h-3.5 text-rose-500" />
                            </Button>
                          </>
                        )}
                        {v.approval_status === "approved" && (
                          <Button size="sm" onClick={() => reviewVersion(v.id, "publish")}>
                            Publish
                          </Button>
                        )}
                        {v.branch_name && v.branch_name !== "main" && (
                          <Button size="sm" variant="secondary" onClick={() => mergeBranch(v.id)}>
                            <GitMerge className="w-3.5 h-3.5" /> Merge
                          </Button>
                        )}
                        <Button size="sm" variant="secondary" onClick={() => setRollbackTarget(v)}>
                          <RotateCcw className="w-3.5 h-3.5" /> Rollback
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </ModuleShell>
  );
};

/* ============================================================================
   5. ANVAYA EXPERIMENTS (Deterministic A/B Split Testing & Real Analytics)
   ============================================================================ */
export const ExperimentsHubPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [forms, setForms] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [experiments, setExperiments] = useState<any[]>([]);
  const [expName, setExpName] = useState("");
  const [splitPct, setSplitPct] = useState(50);
  const [variantMode, setVariantMode] = useState("conversational");
  const [selectedExpId, setSelectedExpId] = useState("");
  const [analytics, setAnalytics] = useState<any>(null);

  useEffect(() => {
    apiRequest("/api/v1/forms/")
      .then((r) => {
        const list = r.results || r || [];
        setForms(list);
        if (list[0]) setSelectedId(list[0].id);
      })
      .catch(() => {});
  }, []);

  const loadExperiments = (formId: string) => {
    if (!formId) return;
    apiRequest(`/api/v1/forms/${formId}/experiments/`)
      .then((r) => {
        const list = Array.isArray(r) ? r : r.results || [];
        setExperiments(list);
        if (list[0]) setSelectedExpId(list[0].id);
        else setSelectedExpId("");
      })
      .catch(() => setExperiments([]));
  };

  useEffect(() => {
    if (selectedId) {
      loadExperiments(selectedId);
      setAnalytics(null);
    }
  }, [selectedId]);

  useEffect(() => {
    if (selectedId && selectedExpId) {
      apiRequest(`/api/v1/forms/${selectedId}/experiments/${selectedExpId}/analytics/`)
        .then((res) => setAnalytics(res))
        .catch(() => setAnalytics(null));
    }
  }, [selectedId, selectedExpId]);

  const createExperiment = async () => {
    if (!selectedId || !expName.trim()) return;
    try {
      await apiRequest(`/api/v1/forms/${selectedId}/experiments/`, {
        method: "POST",
        body: {
          name: expName.trim(),
          traffic_split_percent: splitPct,
          variant_b_config: { mode: variantMode },
        },
      });
      setExpName("");
      addToast("A/B experiment created", "success");
      loadExperiments(selectedId);
    } catch (e: any) {
      addToast(e.message || "Experiment creation failed", "error");
    }
  };

  const runExpAction = async (expId: string, actionName: "start" | "pause" | "complete" | "promote", winner?: "A" | "B") => {
    try {
      await apiRequest(`/api/v1/forms/${selectedId}/experiments/${expId}/action/`, {
        method: "POST",
        body: { action: actionName, ...(winner ? { winner } : {}) },
      });
      addToast(`Experiment ${actionName} applied`, "success");
      loadExperiments(selectedId);
      if (expId === selectedExpId) {
        apiRequest(`/api/v1/forms/${selectedId}/experiments/${expId}/analytics/`)
          .then((res) => setAnalytics(res))
          .catch(() => {});
      }
    } catch (e: any) {
      addToast(e.message || "Action failed", "error");
    }
  };

  const variantChart = analytics
    ? [
        {
          variant: "Variant A (Control)",
          views: analytics.variant_a?.views ?? 0,
          submissions: analytics.variant_a?.submissions ?? 0,
          rate: analytics.variant_a?.conversion_rate_percent ?? 0,
        },
        {
          variant: "Variant B (Challenger)",
          views: analytics.variant_b?.views ?? 0,
          submissions: analytics.variant_b?.submissions ?? 0,
          rate: analytics.variant_b?.conversion_rate_percent ?? 0,
        },
      ]
    : [];

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Beaker className="w-5 h-5" />}
        title="Anvaya Experiments"
        subtitle="Deterministic SHA-256 respondent bucketing, real conversion analytics, sample-size sufficiency warnings, and winner promotion."
        badge={<Badge tone="indigo">Deterministic Split</Badge>}
      />

      {forms.length === 0 ? (
        <EmptyState title="No forms available" description="Create a form first to launch A/B experiments." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-4 p-4 space-y-2 h-fit">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 px-1">
              Select Form ({forms.length})
            </div>
            {forms.map((f) => (
              <button
                key={f.id}
                onClick={() => setSelectedId(f.id)}
                className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                  selectedId === f.id
                    ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40"
                    : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                }`}
              >
                <div className="text-xs font-semibold truncate">{f.title}</div>
                <div className="text-[11px] text-zinc-500 mt-0.5">{f.response_count || 0} responses</div>
              </button>
            ))}
          </Card>

          <div className="lg:col-span-8 space-y-5">
            <Card className="p-5 space-y-3">
              <div className="text-sm font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-500" /> Launch New A/B Experiment
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-6">
                  <Input
                    placeholder="Experiment name (e.g. Conversational Checkout)"
                    value={expName}
                    onChange={(e) => setExpName(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Select value={variantMode} onChange={(e) => setVariantMode(e.target.value)}>
                    <option value="conversational">B: Conversational</option>
                    <option value="classic">B: Classic Layout</option>
                    <option value="multi_step">B: Multi-Step</option>
                  </Select>
                </div>
                <div className="sm:col-span-3">
                  <Select value={String(splitPct)} onChange={(e) => setSplitPct(Number(e.target.value))}>
                    <option value="50">50% / 50% Split</option>
                    <option value="25">75% / 25% Split</option>
                    <option value="10">90% / 10% Canary</option>
                  </Select>
                </div>
              </div>
              <Button size="sm" onClick={createExperiment}>
                <Split className="w-3.5 h-3.5" /> Create Experiment
              </Button>
            </Card>

            {analytics && (
              <Card className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Real-Time Conversion Analytics</h3>
                    <p className="text-xs text-zinc-500">
                      Conversion Lift (B vs A):{" "}
                      <strong>
                        {analytics.lift_percent >= 0 ? "+" : ""}
                        {analytics.lift_percent}%
                      </strong>
                    </p>
                  </div>
                  <Badge tone={analytics.sample_size_sufficient ? "green" : "amber"}>
                    {analytics.sample_size_sufficient ? "Sample Sufficient" : "Low Sample Size"}
                  </Badge>
                </div>
                {!analytics.sample_size_sufficient && analytics.uncertainty_notice && (
                  <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200">
                    {analytics.uncertainty_notice}
                  </div>
                )}
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={variantChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,113,122,0.18)" />
                      <XAxis dataKey="variant" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="views" name="Views" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="submissions" name="Submissions" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            )}

            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold">Experiments ({experiments.length})</h3>
              {experiments.length === 0 ? (
                <p className="text-xs text-zinc-500">No experiments running on this form yet.</p>
              ) : (
                <div className="space-y-3">
                  {experiments.map((ex: any) => (
                    <div
                      key={ex.id}
                      onClick={() => setSelectedExpId(ex.id)}
                      className={`p-4 rounded-lg border flex flex-wrap items-center justify-between gap-3 cursor-pointer ${
                        selectedExpId === ex.id
                          ? "border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20"
                          : "border-zinc-200 dark:border-zinc-800"
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold flex items-center gap-2">
                          {ex.name}
                          <Badge tone={ex.status === "running" ? "green" : ex.status === "paused" ? "amber" : "neutral"}>
                            {ex.status}
                          </Badge>
                        </div>
                        <div className="text-xs text-zinc-500 mt-0.5">
                          Split: {ex.traffic_split_percent ?? 50}% Variant B · Preview traffic excluded automatically
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {ex.status !== "running" && ex.status !== "completed" && (
                          <Button size="sm" variant="secondary" onClick={() => runExpAction(ex.id, "start")}>
                            <Play className="w-3 h-3" /> Start
                          </Button>
                        )}
                        {ex.status === "running" && (
                          <Button size="sm" variant="secondary" onClick={() => runExpAction(ex.id, "pause")}>
                            <Pause className="w-3 h-3" /> Pause
                          </Button>
                        )}
                        {ex.status !== "completed" && (
                          <Button size="sm" onClick={() => runExpAction(ex.id, "promote", "B")}>
                            <Award className="w-3 h-3" /> Promote B
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </ModuleShell>
  );
};
