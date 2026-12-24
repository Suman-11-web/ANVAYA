import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../../lib/api";
import {
  LayoutDashboard,
  FileText,
  Sparkles,
  Mic,
  Database,
  Workflow,
  BarChart3,
  Network,
  FlaskConical,
  GitBranch,
  Beaker,
  AppWindow,
  Package,
  Bot,
  FileSpreadsheet,
  FolderOpen,
  Store,
  Code2,
  Users,
  Building2,
  Globe,
  ShieldCheck,
  CreditCard,
  Settings,
  Shield,
  Sun,
  Moon,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Plus,
  Bell,
  Menu,
  X,
  ChevronDown,
  CheckCircle2,
} from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { SUPPORTED_LOCALES, getLocaleDir } from "../../lib/i18n";
import { CommandPalette } from "./CommandPalette";

const NAV_GROUPS = [
  {
    label: "Core Platform",
    items: [
      { to: "/app", label: "Overview", icon: LayoutDashboard, end: true },
      { to: "/app/forms", label: "Anvaya Studio", icon: FileText },
      { to: "/app/ai", label: "AI Intelligence", icon: Sparkles },
      { to: "/app/voice", label: "Voice Forms", icon: Mic },
      { to: "/app/data", label: "Data Studio", icon: Database },
      { to: "/app/flows", label: "Flow Studio", icon: Workflow },
      { to: "/app/insights", label: "Insights & BI", icon: BarChart3 },
    ],
  },
  {
    label: "Ecosystem",
    items: [
      { to: "/app/network", label: "Anvaya Network", icon: Network },
      { to: "/app/simulation", label: "Simulation Lab", icon: FlaskConical },
      { to: "/app/versions", label: "Versions", icon: GitBranch },
      { to: "/app/experiments", label: "Experiments", icon: Beaker },
      { to: "/app/apps", label: "Applications", icon: AppWindow },
      { to: "/app/blueprints", label: "Blueprints", icon: Package },
      { to: "/app/agents", label: "AI Agents", icon: Bot },
      { to: "/app/documents", label: "Documents & PDF", icon: FileSpreadsheet },
      { to: "/app/files", label: "File Manager", icon: FolderOpen },
      { to: "/app/marketplace", label: "Marketplace", icon: Store },
    ],
  },
  {
    label: "Workspace",
    items: [
      { to: "/app/developers", label: "Developer Console", icon: Code2 },
      { to: "/app/team", label: "Teams & Orgs", icon: Users },
      { to: "/app/agency", label: "Agency Console", icon: Building2 },
      { to: "/app/domains", label: "Custom Domains", icon: Globe },
      { to: "/app/privacy", label: "Privacy Center", icon: ShieldCheck },
      { to: "/app/billing", label: "Billing & Plans", icon: CreditCard },
      { to: "/app/settings", label: "Settings & 2FA", icon: Settings },
    ],
  },
];

export const DashboardLayout: React.FC = () => {
  const {
    user,
    workspaces,
    activeWorkspaceId,
    setActiveWorkspace,
    theme,
    toggleTheme,
    locale,
    setLocale,
    setCommandOpen,
    sidebarCollapsed,
    toggleSidebar,
    logout,
  } = useAppStore();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<{ id: string; severity: string; title: string; action_path: string }[]>([]);
  const headerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeWorkspaceId) return;
    apiRequest("/api/v1/forms/insights/overview/?days=7")
      .then((res: any) => {
        if (Array.isArray(res?.health_items)) {
          setNotifications(res.health_items);
        }
      })
      .catch(() => {});
  }, [activeWorkspaceId, location.pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setCreateMenuOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const initials = (user?.full_name || user?.email || "A")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const renderSidebarContent = (isMobile = false) => (
    <>
      <div className="h-14 px-3.5 flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80">
        <Link to="/app" className="flex items-center gap-2 overflow-hidden">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
            a.
          </div>
          {(!sidebarCollapsed || isMobile) && (
            <div className="leading-tight truncate">
              <span className="font-semibold tracking-tight text-sm text-zinc-950 dark:text-white">anvaya.</span>
              <span className="ml-1.5 text-[10px] text-zinc-400">अन्वय</span>
            </div>
          )}
        </Link>
        {isMobile ? (
          <button onClick={() => setMobileNavOpen(false)} className="p-1 text-zinc-400 hover:text-zinc-700">
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={toggleSidebar}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
            title="Toggle sidebar"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Workspace Switcher */}
      {(!sidebarCollapsed || isMobile) && workspaces.length > 0 && (
        <div className="p-2.5 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <select
            value={activeWorkspaceId || ""}
            onChange={(e) => {
              setActiveWorkspace(e.target.value);
              window.location.reload();
            }}
            aria-label="Active workspace"
            className="w-full text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-2 text-zinc-800 dark:text-zinc-200 outline-none focus:border-indigo-500"
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name} ({ws.user_role})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {(!sidebarCollapsed || isMobile) && (
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    title={item.label}
                    onClick={() => isMobile && setMobileNavOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors ${
                        isActive
                          ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                          : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/80 dark:hover:bg-zinc-900 hover:text-zinc-950 dark:hover:text-zinc-100"
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {(!sidebarCollapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}

        {user?.is_superuser && (
          <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <NavLink
              to="/superadmin"
              onClick={() => isMobile && setMobileNavOpen(false)}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40"
            >
              <Shield className="w-4 h-4 shrink-0" />
              {(!sidebarCollapsed || isMobile) && <span>Super Admin Console</span>}
            </NavLink>
          </div>
        )}
      </nav>

      {/* Sidebar Footer */}
      <div className="p-2.5 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center justify-center shrink-0">
            {initials}
          </div>
          {(!sidebarCollapsed || isMobile) && (
            <div className="truncate">
              <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                {user?.full_name || user?.email}
              </div>
              <div className="text-[10px] text-zinc-400 truncate">{user?.email}</div>
            </div>
          )}
        </div>
        {(!sidebarCollapsed || isMobile) && (
          <button
            onClick={() => {
              logout();
              navigate("/login");
            }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </>
  );

  return (
    <div dir={getLocaleDir(locale)} className="min-h-screen flex bg-zinc-50/70 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <CommandPalette />

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:flex ${
          sidebarCollapsed ? "w-16" : "w-60"
        } shrink-0 border-r border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 flex-col transition-all duration-150 sticky top-0 h-screen`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-zinc-950 h-full flex flex-col shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header
          ref={headerRef}
          className="h-14 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              onClick={() => setCommandOpen(true)}
              className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 rounded-lg px-3 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 w-44 sm:w-72 justify-between cursor-pointer transition"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Search forms, tables, flows...</span>
              </span>
              <kbd className="hidden sm:inline text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 font-mono">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Quick-Create Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setCreateMenuOpen(!createMenuOpen);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shadow-xs transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Create</span>
                <ChevronDown className="w-3 h-3 opacity-80" />
              </button>
              {createMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg p-1.5 z-30">
                  {[
                    { label: "New Blank Form", desc: "Start in Form Studio", icon: FileText, to: "/app/forms" },
                    { label: "Generate with AI", desc: "AI Form Architect", icon: Sparkles, to: "/app/ai" },
                    { label: "New Data Table", desc: "Relational spreadsheet", icon: Database, to: "/app/data" },
                    { label: "New Workflow", desc: "Visual automation", icon: Workflow, to: "/app/flows" },
                  ].map((act) => {
                    const Icon = act.icon;
                    return (
                      <button
                        key={act.label}
                        type="button"
                        onClick={() => {
                          setCreateMenuOpen(false);
                          navigate(act.to);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left transition cursor-pointer"
                      >
                        <div className="w-7 h-7 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-zinc-900 dark:text-white">{act.label}</div>
                          <div className="text-[11px] text-zinc-500">{act.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  setCreateMenuOpen(false);
                  setProfileOpen(false);
                }}
                className="relative p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-900 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {notifications.some((n) => n.severity === "warning" || n.severity === "error") && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-500" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg p-3 z-30 space-y-2">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-white">Workspace Health & Alerts</div>
                  {(notifications.length ? notifications : [{ id: "ok", severity: "success", title: "All Core Platform systems operating normally", action_path: "/app" }]).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate(n.action_path || "/app");
                      }}
                      className="w-full flex items-start gap-2.5 p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left text-xs transition cursor-pointer"
                    >
                      <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${n.severity === "error" ? "text-rose-500" : n.severity === "warning" ? "text-amber-500" : n.severity === "info" ? "text-indigo-500" : "text-emerald-500"}`} />
                      <div className="font-medium text-zinc-800 dark:text-zinc-100">{n.title}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Language */}
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value)}
              className="hidden sm:block text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent px-2 py-1.5 text-zinc-600 dark:text-zinc-300"
              aria-label="Language"
            >
              {SUPPORTED_LOCALES.map((l) => (
                <option key={l.code} value={l.code} className="bg-white dark:bg-zinc-900">
                  {l.native}
                </option>
              ))}
            </select>

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-900 cursor-pointer"
              title="Toggle theme"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setCreateMenuOpen(false);
                  setNotifOpen(false);
                }}
                className="w-8 h-8 rounded-full bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center cursor-pointer"
                aria-label="Account menu"
              >
                {initials}
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg p-1.5 z-30">
                  <div className="px-2.5 py-2 border-b border-zinc-100 dark:border-zinc-800 mb-1">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">{user?.full_name || "Workspace Member"}</div>
                    <div className="text-[11px] text-zinc-500 truncate">{user?.email}</div>
                  </div>
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      navigate("/app/settings");
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Account & Security
                  </button>
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      navigate("/app/billing");
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Billing & Usage
                  </button>
                  <button
                    onClick={() => {
                      logout();
                      navigate("/login");
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
