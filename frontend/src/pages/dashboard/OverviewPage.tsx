import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  Bot,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  Info,
  LayoutGrid,
  Maximize2,
  Mic,
  Minimize2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Upload,
  Workflow,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiRequest } from "../../lib/api";
import { Badge, Button, Card, Skeleton } from "../../components/ui/Primitives";
import { useAppStore } from "../../stores/appStore";

interface WidgetConfig {
  id: string;
  title: string;
  visible: boolean;
  size: "full" | "half";
}

const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: "kpis", title: "Key Performance Metrics", visible: true, size: "full" },
  { id: "trend", title: "Submission & Traffic Trend", visible: true, size: "half" },
  { id: "health", title: "Workspace Health Center", visible: true, size: "half" },
  { id: "quick_actions", title: "Quick Actions", visible: true, size: "full" },
  { id: "activity", title: "Smart Activity Feed", visible: true, size: "half" },
  { id: "top_forms", title: "Top Performing Forms", visible: true, size: "half" },
];

export const OverviewPage: React.FC = () => {
  const { user, addToast } = useAppStore();
  const navigate = useNavigate();

  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [data, setData] = useState<any>(null);
  const [widgets, setWidgets] = useState<WidgetConfig[]>(DEFAULT_WIDGETS);
  const [loading, setLoading] = useState(true);
  const [customizing, setCustomizing] = useState(false);

  const loadOverview = async (periodDays = days) => {
    setLoading(true);
    try {
      const [ovRes, layRes] = await Promise.allSettled([
        apiRequest(`/api/v1/forms/insights/overview/?days=${periodDays}`),
        apiRequest("/api/v1/forms/insights/layout/"),
      ]);
      if (ovRes.status === "fulfilled") setData(ovRes.value);
      if (layRes.status === "fulfilled" && Array.isArray(layRes.value?.widgets)) {
        setWidgets(layRes.value.widgets);
      }
    } catch {
      addToast("Could not load workspace overview.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview(days);
  }, [days]);

  const persistLayout = async (next: WidgetConfig[]) => {
    setWidgets(next);
    try {
      await apiRequest("/api/v1/forms/insights/layout/", { method: "PUT", body: { widgets: next } });
    } catch {
      addToast("Failed to save widget layout.", "error");
    }
  };

  const moveWidget = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= widgets.length) return;
    const copy = [...widgets];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    persistLayout(copy);
  };

  const toggleWidgetVis = (idx: number) => {
    const copy = widgets.map((w, i) => (i === idx ? { ...w, visible: !w.visible } : w));
    persistLayout(copy);
  };

  const toggleWidgetSize = (idx: number) => {
    const copy = widgets.map((w, i) =>
      i === idx ? { ...w, size: w.size === "full" ? ("half" as const) : ("full" as const) } : w
    );
    persistLayout(copy);
  };

  const QUICK_ACTIONS = [
    { label: "New Blank Form", desc: "Start in Anvaya Studio", icon: FilePlus2, to: "/app/forms", color: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-400" },
    { label: "AI Form Architect", desc: "Generate from prompt", icon: Sparkles, to: "/app/ai", color: "text-violet-600 bg-violet-50 dark:bg-violet-950/60 dark:text-violet-400" },
    { label: "Voice Studio", desc: "13+ languages", icon: Mic, to: "/app/voice", color: "text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-400" },
    { label: "New Data Table", desc: "Relational database", icon: Database, to: "/app/data", color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400" },
    { label: "New Workflow", desc: "Visual Flow Studio", icon: Workflow, to: "/app/flows", color: "text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-400" },
    { label: "Insights & BI", desc: "Funnels & reports", icon: BarChart3, to: "/app/insights", color: "text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-400" },
    { label: "Import CSV Data", desc: "Populate Data Studio", icon: Upload, to: "/app/data", color: "text-teal-600 bg-teal-50 dark:bg-teal-950/60 dark:text-teal-400" },
    { label: "AI Business Analyst", desc: "Query live metrics", icon: Bot, to: "/app/ai", color: "text-fuchsia-600 bg-fuchsia-50 dark:bg-fuchsia-950/60 dark:text-fuchsia-400" },
  ];

  const ent = data?.entitlements || {};
  const delta = data?.response_delta_percent ?? 0;

  const renderWidget = (w: WidgetConfig) => {
    if (!w.visible) return null;

    if (w.id === "kpis") {
      return (
        <div key={w.id} className={w.size === "full" ? "lg:col-span-2" : ""}>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Card className="p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Forms & Submissions</span>
                <FileText className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold text-zinc-950 dark:text-white">{data?.total_responses ?? 0}</span>
                <Badge tone={delta >= 0 ? "green" : "amber"}>
                  {delta >= 0 ? "+" : ""}{delta}% vs prev {days}d
                </Badge>
              </div>
              <div className="text-[11px] text-zinc-500">
                {data?.published_forms ?? 0} published / {data?.total_forms ?? 0} total forms • {data?.completion_rate_percent ?? 0}% completion
              </div>
            </Card>

            <Card className="p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Data Studio</span>
                <Database className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold text-zinc-950 dark:text-white">{data?.data_records ?? 0}</span>
                <Badge tone="neutral">{data?.data_tables ?? 0} tables</Badge>
              </div>
              <div className="text-[11px] text-zinc-500">
                Relational records synced across views & lineage
              </div>
            </Card>

            <Card className="p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Flow Studio</span>
                <Workflow className="w-4 h-4 text-amber-500" />
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold text-zinc-950 dark:text-white">{data?.workflow_runs ?? 0}</span>
                <Badge tone={data?.pending_approvals > 0 ? "amber" : "green"}>
                  {data?.active_workflows ?? 0} active
                </Badge>
              </div>
              <div className="text-[11px] text-zinc-500">
                {data?.pending_approvals ?? 0} pending approvals • {data?.failed_workflow_runs ?? 0} failed runs
              </div>
            </Card>

            <Card className="p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>AI & Storage Quota</span>
                <Zap className="w-4 h-4 text-violet-500" />
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold text-zinc-950 dark:text-white">{data?.ai_requests ?? 0}</span>
                <Badge tone="indigo">{ent.ai_credits_remaining ?? 0} credits left</Badge>
              </div>
              <div className="text-[11px] text-zinc-500">
                Storage: {((ent.storage_used_bytes || 0) / (1024 * 1024)).toFixed(2)} MB / {ent.storage_limit_mb ?? 50} MB
              </div>
            </Card>
          </div>
        </div>
      );
    }

    if (w.id === "trend") {
      const trend = data?.daily_trend || [];
      return (
        <Card key={w.id} className={`p-5 ${w.size === "full" ? "lg:col-span-2" : ""}`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-500" />
                Submission Activity ({days}d)
              </h3>
              <p className="text-xs text-zinc-500">Real form submissions recorded across your workspace</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate("/app/insights")}>
              Full BI <ArrowUpRight className="w-3.5 h-3.5" />
            </Button>
          </div>
          {trend.length === 0 ? (
            <div className="h-52 flex flex-col items-center justify-center text-xs text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
              <span>No submissions in the selected {days}-day window yet.</span>
              <Button variant="secondary" size="sm" className="mt-3" onClick={() => navigate("/app/forms")}>
                Open Anvaya Studio
              </Button>
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend}>
                  <defs>
                    <linearGradient id="ovGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" className="dark:stroke-zinc-800" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#a1a1aa" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#a1a1aa" />
                  <Tooltip />
                  <Area type="monotone" dataKey="count" stroke="#4f46e5" strokeWidth={2} fill="url(#ovGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      );
    }

    if (w.id === "health") {
      const items = data?.health_items || [];
      return (
        <Card key={w.id} className={`p-5 ${w.size === "full" ? "lg:col-span-2" : ""}`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-500" />
                Workspace Health Center
              </h3>
              <p className="text-xs text-zinc-500">Live diagnostics across forms, approvals, and workflows</p>
            </div>
            <Badge tone={items.some((i: any) => i.severity === "error" || i.severity === "warning") ? "amber" : "green"}>
              {items.length} check{items.length === 1 ? "" : "s"}
            </Badge>
          </div>
          <div className="space-y-2.5">
            {items.map((item: any) => (
              <button
                key={item.id}
                onClick={() => navigate(item.action_path || "/app")}
                className="w-full flex items-center justify-between gap-3 p-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 text-left transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  {item.severity === "success" && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                  {item.severity === "info" && <Info className="w-4 h-4 text-indigo-500 shrink-0" />}
                  {(item.severity === "warning" || item.severity === "error") && (
                    <AlertTriangle className={`w-4 h-4 shrink-0 ${item.severity === "error" ? "text-rose-500" : "text-amber-500"}`} />
                  )}
                  <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">{item.title}</span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              </button>
            ))}
          </div>
        </Card>
      );
    }

    if (w.id === "quick_actions") {
      return (
        <Card key={w.id} className={`p-5 ${w.size === "full" ? "lg:col-span-2" : ""}`}>
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Quick Actions</h3>
            <span className="text-[11px] text-zinc-400">Jump straight into any Core Platform workflow</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {QUICK_ACTIONS.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  onClick={() => navigate(act.to)}
                  className="flex items-start gap-3 p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-zinc-50/70 dark:hover:bg-zinc-900 text-left transition cursor-pointer"
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${act.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">{act.label}</div>
                    <div className="text-[11px] text-zinc-500 truncate">{act.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      );
    }

    if (w.id === "activity") {
      const feed = data?.activity_feed || [];
      return (
        <Card key={w.id} className={`p-5 ${w.size === "full" ? "lg:col-span-2" : ""}`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Smart Activity Feed</h3>
              <p className="text-xs text-zinc-500">Verified workspace audit trail</p>
            </div>
            <Badge tone="neutral">{feed.length} events</Badge>
          </div>
          {feed.length === 0 ? (
            <div className="text-xs text-zinc-500 py-8 text-center">No recent audit events recorded yet.</div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {feed.map((ev: any) => (
                <div key={ev.id} className="flex items-start justify-between gap-3 py-2 border-b border-zinc-100 dark:border-zinc-800/70 last:border-0 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {ev.action} <span className="text-zinc-400 font-normal">• {ev.resource_type}</span>
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate">by {ev.actor_email}</div>
                  </div>
                  <span className="text-[11px] text-zinc-400 shrink-0">
                    {new Date(ev.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      );
    }

    if (w.id === "top_forms") {
      const topForms = data?.top_forms || [];
      return (
        <Card key={w.id} className={`p-5 ${w.size === "full" ? "lg:col-span-2" : ""}`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Top Performing Forms</h3>
              <p className="text-xs text-zinc-500">Ranked by real submission volume</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate("/app/forms")}>
              All Forms <ArrowUpRight className="w-3.5 h-3.5" />
            </Button>
          </div>
          {topForms.length === 0 ? (
            <div className="text-xs text-zinc-500 py-8 text-center">Create your first form to see performance rankings.</div>
          ) : (
            <div className="space-y-2">
              {topForms.slice(0, 6).map((f: any) => (
                <button
                  key={f.id}
                  onClick={() => navigate(`/app/forms/${f.id}`)}
                  className="w-full flex items-center justify-between gap-3 p-2.5 rounded-lg border border-zinc-200/70 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 text-left transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">{f.title}</div>
                    <div className="text-[11px] text-zinc-500">/f/{f.slug}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone={f.status === "published" ? "green" : "neutral"}>{f.status}</Badge>
                    <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">{f.submissions} resp</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Command Center Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Welcome back, {user?.full_name?.split(" ")[0] || "Creator"}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Anvaya Workspace Command Center • Real-time Core Platform telemetry
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-0.5">
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition ${
                  days === d
                    ? "bg-indigo-600 text-white"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" onClick={() => setCustomizing(!customizing)}>
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {customizing ? "Done" : "Customize"}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => loadOverview(days)}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* Layout Customizer Drawer */}
      {customizing && (
        <Card className="p-4 border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-white">
              <LayoutGrid className="w-4 h-4 text-indigo-500" />
              Customize Overview Widgets (Saved per user & workspace)
            </div>
            <Button variant="ghost" size="sm" onClick={() => persistLayout(DEFAULT_WIDGETS)}>
              <RotateCcw className="w-3.5 h-3.5" /> Reset Default
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {widgets.map((w, idx) => (
              <div key={w.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs">
                <span className={`font-medium truncate ${w.visible ? "text-zinc-900 dark:text-zinc-100" : "text-zinc-400 line-through"}`}>
                  {w.title}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => moveWidget(idx, -1)} className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer" title="Move up">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => moveWidget(idx, 1)} className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer" title="Move down">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => toggleWidgetSize(idx)} className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer" title="Toggle width">
                    {w.size === "full" ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                  <button onClick={() => toggleWidgetVis(idx)} className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer" title="Toggle visibility">
                    {w.visible ? <Eye className="w-3.5 h-3.5 text-emerald-500" /> : <EyeOff className="w-3.5 h-3.5 text-zinc-400" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Main Widget Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {widgets.map((w) => renderWidget(w))}
        </div>
      )}
    </div>
  );
};
