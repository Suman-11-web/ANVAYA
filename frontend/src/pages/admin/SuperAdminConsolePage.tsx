import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Shield,
  Users,
  CreditCard,
  Database,
  Server,
  Sliders,
  ArrowLeft,
  HardDriveDownload,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  Sun,
  Moon,
} from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useAppStore } from "../../stores/appStore";
import { Badge, Button, Card, Input } from "../../components/ui/Primitives";

type AdminTab = "overview" | "users" | "plans" | "database" | "controls";

export const SuperAdminConsolePage: React.FC = () => {
  const { addToast, capabilities, theme, toggleTheme } = useAppStore();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [plans, setPlans] = useState<any[]>([]);
  const [dbStudio, setDbStudio] = useState<any>(null);
  const [controls, setControls] = useState<any>(null);
  const [reauthPassword, setReauthPassword] = useState("");
  const [pgHost, setPgHost] = useState("");
  const [pgDb, setPgDb] = useState("anvaya");
  const [pgPlanResult, setPgPlanResult] = useState<any>(null);

  const loadAll = async () => {
    try {
      const [ov, us, pl, db, ct] = await Promise.all([
        apiRequest("/api/v1/superadmin/overview/"),
        apiRequest("/api/v1/superadmin/users/"),
        apiRequest("/api/v1/superadmin/plans/"),
        apiRequest("/api/v1/superadmin/database/"),
        apiRequest("/api/v1/superadmin/controls/"),
      ]);
      setOverview(ov);
      setUsers(Array.isArray(us) ? us : us.users || []);
      setPlans(Array.isArray(pl) ? pl : pl.plans || []);
      setDbStudio(db);
      setControls(ct);
    } catch (e: any) {
      addToast(e.message || "Super Admin access required", "error");
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleUserSuspended = async (userId: string, currentlySuspended: boolean) => {
    try {
      await apiRequest("/api/v1/superadmin/users/", {
        method: "POST",
        body: { user_id: userId, action: currentlySuspended ? "restore" : "suspend" },
      });
      addToast(currentlySuspended ? "User restored" : "User suspended", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Action failed", "error");
    }
  };

  const triggerBackup = async () => {
    if (!reauthPassword) {
      addToast("Enter your Super Admin password to reauthenticate backup", "error");
      return;
    }
    try {
      const res = await apiRequest("/api/v1/superadmin/database/backup/", {
        method: "POST",
        body: { confirm_password: reauthPassword },
      });
      setReauthPassword("");
      addToast(`Backup verified (SHA-256: ${String(res.checksum_sha256 || "").slice(0, 12)}…)`, "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Backup failed", "error");
    }
  };

  const planMigration = async () => {
    if (!reauthPassword) {
      addToast("Enter your Super Admin password to generate a migration plan", "error");
      return;
    }
    try {
      const res = await apiRequest("/api/v1/superadmin/database/plan-pg-migration/", {
        method: "POST",
        body: { confirm_password: reauthPassword, target_host: pgHost, target_database: pgDb },
      });
      setPgPlanResult(res);
      addToast("Controlled SQLite-to-PostgreSQL migration plan generated", "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Migration plan failed", "error");
    }
  };

  const isMaintEnabled = Boolean(controls?.maintenance_mode?.enabled);

  const toggleMaintenance = async () => {
    try {
      await apiRequest("/api/v1/superadmin/controls/", {
        method: "POST",
        body: { action: "maintenance", enabled: !isMaintEnabled },
      });
      addToast("Maintenance mode updated", "info");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Update failed", "error");
    }
  };

  const filteredUsers = users.filter(
    (u) =>
      !userSearch.trim() ||
      (u.email || "").toLowerCase().includes(userSearch.toLowerCase()) ||
      (u.full_name || "").toLowerCase().includes(userSearch.toLowerCase())
  );

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "overview", label: "Overview", icon: Server },
    { id: "users", label: "Users & Tenants", icon: Users },
    { id: "plans", label: "Plans & Pricing", icon: CreditCard },
    { id: "database", label: "Database & Migration", icon: Database },
    { id: "controls", label: "System Controls", icon: Sliders },
  ];

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col lg:flex-row">
      {/* Executive Left Control Rail */}
      <aside className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 flex flex-col justify-between gap-4">
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight">anvaya. admin</div>
                <div className="text-[10px] uppercase tracking-wider text-amber-600 dark:text-amber-400 font-semibold">
                  Owner Control Plane
                </div>
              </div>
            </div>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:flex flex-col gap-2 pt-4 border-t border-zinc-200 dark:border-zinc-800">
          <Button
            size="sm"
            variant="ghost"
            className="justify-start"
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {theme === "dark" ? "Switch to Light" : "Switch to Dark"}
          </Button>
          <Link to="/app">
            <Button size="sm" variant="secondary" className="w-full justify-start">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Workspace
            </Button>
          </Link>
        </div>
      </aside>

      {/* Main Control Plane Surface */}
      <main className="flex-1 p-5 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Environment: <code>{capabilities?.hosting_env || "local_dev"}</code> · Engine:{" "}
              <code>{capabilities?.database?.engine || "sqlite3"}</code>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isMaintEnabled && <Badge tone="red">Maintenance Active</Badge>}
            <Link to="/app" className="lg:hidden">
              <Button size="sm" variant="secondary">
                <ArrowLeft className="w-3.5 h-3.5" /> Workspace
              </Button>
            </Link>
          </div>
        </div>

        {tab === "overview" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="p-4">
                <div className="text-[11px] uppercase tracking-wider text-zinc-500">Total Users</div>
                <div className="text-2xl font-bold mt-1.5">{overview?.metrics?.total_users ?? 0}</div>
              </Card>
              <Card className="p-4">
                <div className="text-[11px] uppercase tracking-wider text-zinc-500">Workspaces</div>
                <div className="text-2xl font-bold mt-1.5">{overview?.metrics?.total_workspaces ?? 0}</div>
              </Card>
              <Card className="p-4">
                <div className="text-[11px] uppercase tracking-wider text-zinc-500">Forms & Responses</div>
                <div className="text-2xl font-bold mt-1.5">
                  {overview?.metrics?.total_forms ?? 0} / {overview?.metrics?.total_responses ?? 0}
                </div>
              </Card>
              <Card className="p-4">
                <div className="text-[11px] uppercase tracking-wider text-zinc-500">System Health</div>
                <div className="text-sm font-semibold mt-2 text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Operational
                </div>
              </Card>
            </div>
          </div>
        )}

        {tab === "users" && (
          <Card className="overflow-hidden">
            <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  className="pl-8"
                  placeholder="Search users by name or email..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>
              <span className="text-xs text-zinc-500">{filteredUsers.length} account(s)</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-left bg-zinc-50 dark:bg-zinc-900">
                    <th className="p-3.5 font-semibold">Email</th>
                    <th className="p-3.5 font-semibold">Name</th>
                    <th className="p-3.5 font-semibold">Role</th>
                    <th className="p-3.5 font-semibold">Status</th>
                    <th className="p-3.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/50">
                      <td className="p-3.5 font-medium">{u.email}</td>
                      <td className="p-3.5">{u.full_name}</td>
                      <td className="p-3.5">
                        {u.is_superuser ? <Badge tone="amber">Super Admin</Badge> : "Member"}
                      </td>
                      <td className="p-3.5">
                        <Badge tone={u.is_suspended ? "red" : "green"}>
                          {u.is_suspended ? "Suspended" : "Active"}
                        </Badge>
                      </td>
                      <td className="p-3.5 text-right">
                        {!u.is_superuser && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => toggleUserSuspended(u.id, Boolean(u.is_suspended))}
                          >
                            {u.is_suspended ? "Restore" : "Suspend"}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === "plans" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {plans.map((p) => (
              <Card key={p.code} className="p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{p.name}</span>
                  <Badge tone="indigo">{p.code}</Badge>
                </div>
                <div className="text-xl font-bold">
                  {p.is_custom_pricing
                    ? "Custom"
                    : `₹${Number(p.price_inr_monthly ?? 0).toLocaleString("en-IN")}/mo`}
                </div>
                <div className="space-y-1 text-zinc-500 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <div>Responses: {(p.monthly_response_limit ?? 0).toLocaleString()}/mo</div>
                  <div>AI Credits: {p.ai_credits_monthly}/mo</div>
                  <div>Vault Storage: {p.storage_limit_mb} MB</div>
                </div>
              </Card>
            ))}
          </div>
        )}

        {tab === "database" && (
          <div className="space-y-5">
            <Card className="p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">Reauthentication & Verified Backups</h2>
                  <p className="text-zinc-500 mt-0.5">
                    Database backups and PostgreSQL cutover planning require fresh Super Admin password confirmation.
                  </p>
                </div>
                <Badge tone="indigo">{dbStudio?.database?.engine || "sqlite3"}</Badge>
              </div>
              <div className="max-w-sm">
                <Input
                  type="password"
                  placeholder="Confirm Super Admin password..."
                  value={reauthPassword}
                  onChange={(e) => setReauthPassword(e.target.value)}
                />
              </div>
              <Button size="sm" onClick={triggerBackup}>
                <HardDriveDownload className="w-3.5 h-3.5" /> Create SHA-256 Verified Backup
              </Button>
            </Card>

            <Card className="p-5 space-y-4 text-xs">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-indigo-500" /> Controlled SQLite → PostgreSQL Migration Studio
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  value={pgHost}
                  onChange={(e) => setPgHost(e.target.value)}
                  placeholder="Target PostgreSQL host (e.g. db.aws.internal)"
                />
                <Input
                  value={pgDb}
                  onChange={(e) => setPgDb(e.target.value)}
                  placeholder="Target database name"
                />
              </div>
              <Button size="sm" variant="secondary" onClick={planMigration}>
                Generate Safe Cutover Checklist
              </Button>
              {pgPlanResult && (
                <pre className="p-4 rounded-lg bg-zinc-950 text-zinc-100 overflow-x-auto text-[11px] border border-zinc-800">
                  {JSON.stringify(pgPlanResult, null, 2)}
                </pre>
              )}
            </Card>
          </div>
        )}

        {tab === "controls" && (
          <Card className="p-6 space-y-4 text-xs max-w-2xl">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="font-semibold text-sm flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500" /> Platform Maintenance Mode
                </div>
                <div className="text-zinc-500">
                  Blocks non-admin write traffic across workspaces during controlled database cutovers.
                </div>
              </div>
              <Button
                size="sm"
                variant={isMaintEnabled ? "danger" : "secondary"}
                onClick={toggleMaintenance}
              >
                {isMaintEnabled ? "Disable Maintenance" : "Enable Maintenance"}
              </Button>
            </div>
          </Card>
        )}
      </main>
    </div>
  );
};
