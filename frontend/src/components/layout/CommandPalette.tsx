import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Sparkles,
  FileText,
  Database,
  Workflow,
  BarChart3,
  Mic,
  Sun,
  Moon,
  LayoutDashboard,
} from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { apiRequest } from "../../lib/api";

const COMMANDS = [
  { label: "Overview Command Center", path: "/app", icon: LayoutDashboard },
  { label: "Anvaya Studio (Forms & Builder)", path: "/app/forms", icon: FileText },
  { label: "AI Intelligence (Architect & Analyst)", path: "/app/ai", icon: Sparkles },
  { label: "Voice Forms (Multilingual Studio)", path: "/app/voice", icon: Mic },
  { label: "Data Studio (Relational Tables)", path: "/app/data", icon: Database },
  { label: "Flow Studio (Visual Automation)", path: "/app/flows", icon: Workflow },
  { label: "Insights & BI (Analytics & Reports)", path: "/app/insights", icon: BarChart3 },
];

export const CommandPalette: React.FC = () => {
  const { commandOpen, setCommandOpen, toggleTheme, theme, activeWorkspaceId } = useAppStore();
  const [query, setQuery] = useState("");
  const [liveItems, setLiveItems] = useState<{ label: string; sub: string; path: string; type: "form" | "table" | "flow" }[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen(!commandOpen);
      } else if (e.key === "Escape" && commandOpen) {
        setCommandOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commandOpen, setCommandOpen]);

  useEffect(() => {
    if (!commandOpen || !activeWorkspaceId) return;
    let cancelled = false;
    Promise.allSettled([
      apiRequest("/api/v1/forms/"),
      apiRequest("/api/v1/data/tables/"),
      apiRequest("/api/v1/flows/workflows/"),
    ]).then(([fRes, tRes, wRes]) => {
      if (cancelled) return;
      const items: { label: string; sub: string; path: string; type: "form" | "table" | "flow" }[] = [];
      if (fRes.status === "fulfilled") {
        const list = fRes.value?.results || fRes.value || [];
        list.slice(0, 8).forEach((f: any) =>
          items.push({ label: f.title, sub: `Form • ${f.status}`, path: `/app/forms/${f.id}`, type: "form" })
        );
      }
      if (tRes.status === "fulfilled") {
        const list = tRes.value?.results || tRes.value || [];
        list.slice(0, 6).forEach((t: any) =>
          items.push({ label: t.name, sub: `Table • ${t.record_count ?? 0} records`, path: "/app/data", type: "table" })
        );
      }
      if (wRes.status === "fulfilled") {
        const list = wRes.value?.results || wRes.value || [];
        list.slice(0, 6).forEach((w: any) =>
          items.push({ label: w.name, sub: `Workflow • ${w.status}`, path: "/app/flows", type: "flow" })
        );
      }
      setLiveItems(items);
    });
    return () => {
      cancelled = true;
    };
  }, [commandOpen, activeWorkspaceId]);

  if (!commandOpen) return null;

  const q = query.trim().toLowerCase();
  const filteredCommands = COMMANDS.filter((c) => c.label.toLowerCase().includes(q));
  const filteredLive = liveItems.filter((i) => i.label.toLowerCase().includes(q) || i.sub.toLowerCase().includes(q));

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start justify-center pt-20 px-4" onClick={() => setCommandOpen(false)}>
      <div
        className="w-full max-w-lg rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5">
          <Search className="w-4 h-4 text-zinc-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search forms, tables, workflows, or jump to module..."
            className="w-full bg-transparent text-sm text-zinc-900 dark:text-zinc-100 outline-none placeholder:text-zinc-400"
          />
          <kbd className="text-[10px] px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-400">ESC</kbd>
        </div>
        <div className="max-h-80 overflow-y-auto py-1.5">
          {filteredLive.length > 0 && (
            <>
              <div className="px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Workspace Items</div>
              {filteredLive.slice(0, 8).map((item, idx) => (
                <button
                  key={`${item.path}-${idx}`}
                  onClick={() => {
                    navigate(item.path);
                    setCommandOpen(false);
                    setQuery("");
                  }}
                  className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2 text-left text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    {item.type === "form" && <FileText className="w-4 h-4 text-indigo-500 shrink-0" />}
                    {item.type === "table" && <Database className="w-4 h-4 text-emerald-500 shrink-0" />}
                    {item.type === "flow" && <Workflow className="w-4 h-4 text-amber-500 shrink-0" />}
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="text-[11px] text-zinc-400 shrink-0">{item.sub}</span>
                </button>
              ))}
            </>
          )}

          <div className="px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mt-1">Navigation</div>
          {filteredCommands.map((cmd) => {
            const Icon = cmd.icon;
            return (
              <button
                key={cmd.path}
                onClick={() => {
                  navigate(cmd.path);
                  setCommandOpen(false);
                  setQuery("");
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
              >
                <Icon className="w-4 h-4 text-indigo-500" />
                <span>{cmd.label}</span>
              </button>
            );
          })}
          <button
            onClick={() => {
              toggleTheme();
              setCommandOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer border-t border-zinc-100 dark:border-zinc-900 mt-1"
          >
            {theme === "dark" ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500" />}
            <span>Switch to {theme === "dark" ? "Light" : "Dark"} Theme</span>
          </button>
        </div>
      </div>
    </div>
  );
};
