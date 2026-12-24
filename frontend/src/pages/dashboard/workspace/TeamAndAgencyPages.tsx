import React, { useEffect, useState } from "react";
import {
  Users,
  Building2,
  Plus,
  Copy,
  Trash2,
  Shield,
  MessageSquare,
  FileSearch,
  Crown,
  Palette,
  Archive,
  ExternalLink,
  CheckCircle2,
  Send,
} from "lucide-react";
import { apiRequest } from "../../../lib/api";
import { useAppStore } from "../../../stores/appStore";
import { Badge, Button, Card, Input } from "../../../components/ui/Primitives";
import { ModuleHeader, ModuleShell } from "../../../components/ui/ModuleHeader";

const ALL_ROLES = [
  "owner",
  "admin",
  "manager",
  "developer",
  "form_designer",
  "analyst",
  "editor",
  "reviewer",
  "member",
  "viewer",
];

/* ============================================================================
   2. TEAMS, ORGANIZATIONS, RBAC, INVITES, OWNERSHIP TRANSFER & COLLABORATION
   ============================================================================ */
export const TeamPage: React.FC = () => {
  const { user, workspaces, activeWorkspaceId, setActiveWorkspace, initAuth, addToast } = useAppStore();
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
  const [tab, setTab] = useState<"members" | "orgs" | "roles" | "transfer" | "collab" | "audit">("members");

  const [members, setMembers] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [orgs, setOrgs] = useState<any[]>([]);
  const [customRoles, setCustomRoles] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [comments, setComments] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Form inputs
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("editor");
  const [newWsName, setNewWsName] = useState("");
  const [newOrgName, setNewOrgName] = useState("");
  const [customRoleName, setCustomRoleName] = useState("");
  const [customRolePerms, setCustomRolePerms] = useState("forms:read,forms:write,data:read");
  const [transferEmail, setTransferEmail] = useState("");
  const [transferPassword, setTransferPassword] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [auditSearch, setAuditSearch] = useState("");

  const loadWorkspaceData = async () => {
    if (!activeWorkspaceId) return;
    try {
      const [mRes, iRes, oRes, rRes, tRes, cRes, aRes] = await Promise.all([
        apiRequest(`/api/v1/auth/workspaces/${activeWorkspaceId}/members/`),
        apiRequest(`/api/v1/auth/workspaces/${activeWorkspaceId}/invitations/`),
        apiRequest("/api/v1/auth/organizations/"),
        apiRequest("/api/v1/auth/custom-roles/"),
        apiRequest(`/api/v1/auth/workspaces/${activeWorkspaceId}/ownership-transfers/`),
        apiRequest("/api/v1/auth/comments/"),
        apiRequest(`/api/v1/auth/workspaces/${activeWorkspaceId}/audit-logs/?q=${encodeURIComponent(auditSearch)}`),
      ]);
      setMembers(mRes || []);
      setInvitations(iRes || []);
      setOrgs(oRes.results || oRes || []);
      setCustomRoles(rRes.results || rRes || []);
      setTransfers(tRes || []);
      setComments(cRes.results || cRes || []);
      setAuditLogs(aRes || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadWorkspaceData();
  }, [activeWorkspaceId]);

  const sendInvite = async () => {
    if (!inviteEmail.trim() || !activeWorkspaceId) return;
    try {
      const res = await apiRequest(`/api/v1/auth/workspaces/${activeWorkspaceId}/invite/`, {
        method: "POST",
        body: { email: inviteEmail.trim(), role: inviteRole },
      });
      setInviteEmail("");
      addToast(res.note || "Invitation created", "success");
      loadWorkspaceData();
    } catch (e: any) {
      addToast(e.message || "Invitation failed", "error");
    }
  };

  const revokeInvite = async (invId: string) => {
    try {
      await apiRequest(`/api/v1/auth/workspaces/${activeWorkspaceId}/invitations/${invId}/revoke/`, { method: "POST" });
      addToast("Invitation revoked", "success");
      loadWorkspaceData();
    } catch (e: any) {
      addToast(e.message || "Revoke failed", "error");
    }
  };

  const changeMemberRole = async (memberId: string, role: string) => {
    try {
      await apiRequest(`/api/v1/auth/workspaces/${activeWorkspaceId}/members/${memberId}/`, {
        method: "PATCH",
        body: { role },
      });
      addToast("Member role updated", "success");
      loadWorkspaceData();
    } catch (e: any) {
      addToast(e.message || "Role update failed", "error");
    }
  };

  const removeMember = async (memberId: string) => {
    try {
      await apiRequest(`/api/v1/auth/workspaces/${activeWorkspaceId}/members/${memberId}/`, { method: "DELETE" });
      addToast("Member removed from workspace", "success");
      loadWorkspaceData();
    } catch (e: any) {
      addToast(e.message || "Removal failed", "error");
    }
  };

  const createWorkspace = async () => {
    if (!newWsName.trim()) return;
    try {
      await apiRequest("/api/v1/auth/workspaces/", { method: "POST", body: { name: newWsName.trim() } });
      setNewWsName("");
      addToast("New workspace created", "success");
      await initAuth();
    } catch (e: any) {
      addToast(e.message || "Creation failed", "error");
    }
  };

  const createOrg = async () => {
    if (!newOrgName.trim()) return;
    try {
      await apiRequest("/api/v1/auth/organizations/", { method: "POST", body: { name: newOrgName.trim() } });
      setNewOrgName("");
      addToast("Organization created", "success");
      await initAuth();
      loadWorkspaceData();
    } catch (e: any) {
      addToast(e.message || "Failed to create organization", "error");
    }
  };

  const toggleArchiveOrg = async (orgId: string) => {
    try {
      await apiRequest(`/api/v1/auth/organizations/${orgId}/archive/`, { method: "POST" });
      addToast("Organization archive status updated", "success");
      loadWorkspaceData();
    } catch (e: any) {
      addToast(e.message || "Archive failed", "error");
    }
  };

  const createCustomRole = async () => {
    if (!customRoleName.trim()) return;
    try {
      await apiRequest("/api/v1/auth/custom-roles/", {
        method: "POST",
        body: {
          organization: activeWs?.organization,
          name: customRoleName.trim(),
          permissions: customRolePerms.split(",").map((s) => s.trim()).filter(Boolean),
        },
      });
      setCustomRoleName("");
      addToast("Custom role created", "success");
      loadWorkspaceData();
    } catch (e: any) {
      addToast(e.message || "Custom roles require Business or Enterprise plan", "error");
    }
  };

  const initiateTransfer = async () => {
    if (!transferEmail.trim() || !transferPassword) return;
    try {
      await apiRequest(`/api/v1/auth/workspaces/${activeWorkspaceId}/transfer-ownership/`, {
        method: "POST",
        body: { to_email: transferEmail.trim(), password: transferPassword },
      });
      setTransferEmail("");
      setTransferPassword("");
      addToast("Ownership transfer initiated — awaiting recipient confirmation", "success");
      loadWorkspaceData();
    } catch (e: any) {
      addToast(e.message || "Ownership transfer failed", "error");
    }
  };

  const acceptTransfer = async (token: string) => {
    try {
      await apiRequest(`/api/v1/auth/ownership-transfers/${token}/accept/`, { method: "POST" });
      addToast("Workspace ownership transferred to you", "success");
      await initAuth();
      loadWorkspaceData();
    } catch (e: any) {
      addToast(e.message || "Accept failed", "error");
    }
  };

  const postComment = async () => {
    if (!commentBody.trim()) return;
    try {
      await apiRequest("/api/v1/auth/comments/", {
        method: "POST",
        body: { resource_type: "workspace", body: commentBody.trim() },
      });
      setCommentBody("");
      addToast("Comment posted (mentioned teammates notified)", "success");
      loadWorkspaceData();
    } catch (e: any) {
      addToast(e.message || "Failed to post comment", "error");
    }
  };

  const resolveComment = async (id: string) => {
    await apiRequest(`/api/v1/auth/comments/${id}/resolve/`, { method: "POST" });
    loadWorkspaceData();
  };

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Users className="w-5 h-5" />}
        title="Teams, Organizations & RBAC"
        subtitle="Manage organizations, workspaces, quota-enforced invitations, 9-tier RBAC, ownership transfers, comments, and audit logs."
        badge={<Badge tone="indigo">{activeWs?.user_role || "owner"}</Badge>}
      />

      <div className="flex flex-wrap gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-2 text-xs">
        {[
          { id: "members", label: `Members & Invites (${members.length})`, icon: Users },
          { id: "orgs", label: `Orgs & Workspaces (${orgs.length})`, icon: Building2 },
          { id: "roles", label: "RBAC & Custom Roles", icon: Shield },
          { id: "transfer", label: "Ownership Transfer", icon: Crown },
          { id: "collab", label: `Comments (${comments.length})`, icon: MessageSquare },
          { id: "audit", label: "Audit Logs", icon: FileSearch },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium ${
                tab === t.id ? "bg-indigo-600 text-white" : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* MEMBERS & INVITES */}
      {tab === "members" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7 p-5 space-y-4 text-xs">
            <h2 className="text-sm font-semibold">Workspace Members ({members.length})</h2>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {members.map((m) => (
                <div key={m.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium">{m.user_name || m.user_email}</div>
                    <div className="text-[11px] text-zinc-500">{m.user_email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={m.role}
                      onChange={(e) => changeMemberRole(m.id, e.target.value)}
                      className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2 py-1 text-xs"
                    >
                      {ALL_ROLES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    {m.role !== "owner" && (
                      <Button size="sm" variant="ghost" onClick={() => removeMember(m.id)}>
                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="lg:col-span-5 p-5 space-y-4 text-xs">
            <h2 className="text-sm font-semibold">Invite Teammate</h2>
            <div className="space-y-2">
              <Input placeholder="teammate@company.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
              <div className="flex gap-2">
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="flex-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 py-2 text-xs"
                >
                  {ALL_ROLES.filter((r) => r !== "owner").map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <Button size="sm" onClick={sendInvite}>
                  <Send className="w-3.5 h-3.5" /> Invite
                </Button>
              </div>
            </div>

            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-2">
              <div className="font-semibold">Invitations ({invitations.length})</div>
              {invitations.length === 0 ? (
                <div className="text-zinc-500 py-3">No invitations sent yet.</div>
              ) : (
                invitations.map((inv) => (
                  <div key={inv.id} className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{inv.email}</span>
                      <Badge tone={inv.status === "pending" ? "amber" : inv.status === "accepted" ? "green" : "neutral"}>{inv.status}</Badge>
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Role: {inv.role} · Delivery: {inv.email_delivery_status === "sent" ? "Email Sent" : "Copyable Link (SMTP not configured)"}
                    </div>
                    {inv.status === "pending" && (
                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            navigator.clipboard?.writeText(`${window.location.origin}${inv.invite_url}`);
                            addToast("Invite link copied", "info");
                          }}
                        >
                          <Copy className="w-3 h-3" /> Copy Link
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => revokeInvite(inv.id)}>Revoke</Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ORGS & WORKSPACES */}
      {tab === "orgs" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-semibold">Organizations</h2>
            <div className="flex gap-2">
              <Input placeholder="New organization name..." value={newOrgName} onChange={(e) => setNewOrgName(e.target.value)} />
              <Button size="sm" onClick={createOrg}><Plus className="w-3.5 h-3.5" /> Create</Button>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {orgs.map((o) => (
                <div key={o.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">{o.name} {o.is_archived && <Badge tone="amber">Archived</Badge>}</div>
                    <div className="text-[11px] text-zinc-500">Slug: {o.slug} · {o.workspace_count} workspace(s)</div>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => toggleArchiveOrg(o.id)}>
                    <Archive className="w-3.5 h-3.5" /> {o.is_archived ? "Restore" : "Archive"}
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-semibold">Workspaces ({workspaces.length})</h2>
            <div className="flex gap-2">
              <Input placeholder="New workspace name..." value={newWsName} onChange={(e) => setNewWsName(e.target.value)} />
              <Button size="sm" onClick={createWorkspace}><Plus className="w-3.5 h-3.5" /> Add</Button>
            </div>
            <div className="space-y-2">
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  onClick={() => setActiveWorkspace(ws.id)}
                  className={`w-full text-left p-3 rounded-lg border flex items-center justify-between ${
                    ws.id === activeWorkspaceId ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40" : "border-zinc-200 dark:border-zinc-800"
                  }`}
                >
                  <div>
                    <div className="font-medium">{ws.name}</div>
                    <div className="text-[11px] text-zinc-500">{ws.organization_name} · {ws.member_count} member(s)</div>
                  </div>
                  <Badge tone="indigo">{ws.user_role}</Badge>
                </button>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* RBAC & CUSTOM ROLES */}
      {tab === "roles" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold">Built-In Enforced RBAC Hierarchy</h2>
            <div className="grid grid-cols-2 gap-2">
              {ALL_ROLES.map((r) => (
                <div key={r} className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800">
                  <Badge tone="indigo">{r}</Badge>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Custom Roles (Business / Enterprise)</h2>
              <Badge tone="neutral">{customRoles.length}</Badge>
            </div>
            <div className="space-y-2">
              <Input placeholder="Role name (e.g. Support Lead)" value={customRoleName} onChange={(e) => setCustomRoleName(e.target.value)} />
              <Input placeholder="Permissions CSV (forms:read,data:write)" value={customRolePerms} onChange={(e) => setCustomRolePerms(e.target.value)} />
              <Button size="sm" onClick={createCustomRole}><Plus className="w-3.5 h-3.5" /> Create Custom Role</Button>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {customRoles.map((cr) => (
                <div key={cr.id} className="py-2">
                  <div className="font-semibold">{cr.name}</div>
                  <div className="text-[11px] text-zinc-500 font-mono">{(cr.permissions || []).join(", ")}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* OWNERSHIP TRANSFER */}
      {tab === "transfer" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold">Transfer Workspace Ownership</h2>
            <p className="text-zinc-500">Requires password re-authentication and explicit recipient confirmation. Prevents ownerless workspaces.</p>
            <Input placeholder="Recipient member email" value={transferEmail} onChange={(e) => setTransferEmail(e.target.value)} />
            <Input type="password" placeholder="Confirm your current password" value={transferPassword} onChange={(e) => setTransferPassword(e.target.value)} />
            <Button size="sm" onClick={initiateTransfer}><Crown className="w-3.5 h-3.5" /> Initiate Transfer</Button>
          </Card>
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold">Ownership Transfer Requests</h2>
            {transfers.length === 0 ? (
              <div className="text-zinc-500 py-4">No transfer requests.</div>
            ) : (
              transfers.map((tr) => (
                <div key={tr.id} className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{tr.from_email} → {tr.to_email}</span>
                    <Badge tone={tr.status === "pending" ? "amber" : "green"}>{tr.status}</Badge>
                  </div>
                  {tr.status === "pending" && tr.to_email === user?.email && (
                    <Button size="sm" onClick={() => acceptTransfer(tr.token)}>Accept Ownership</Button>
                  )}
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {/* COLLABORATION COMMENTS */}
      {tab === "collab" && (
        <Card className="p-5 space-y-4 text-xs">
          <h2 className="text-sm font-semibold">Workspace Discussion & Mentions</h2>
          <div className="flex gap-2">
            <Input
              placeholder="Write a note or @teammate@company.com to notify them..."
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
            />
            <Button size="sm" onClick={postComment}>Post</Button>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {comments.length === 0 ? (
              <div className="py-6 text-center text-zinc-500">No workspace comments yet.</div>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium">{c.author_name || c.author_email} <span className="text-zinc-500 font-normal">· {new Date(c.created_at).toLocaleString()}</span></div>
                    <p className="mt-1 text-zinc-700 dark:text-zinc-300">{c.body}</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => resolveComment(c.id)}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> {c.status === "resolved" ? "Reopen" : "Resolve"}
                  </Button>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {/* AUDIT LOGS */}
      {tab === "audit" && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex gap-2">
            <Input placeholder="Search workspace audit logs (action, resource, actor)..." value={auditSearch} onChange={(e) => setAuditSearch(e.target.value)} />
            <Button size="sm" variant="secondary" onClick={loadWorkspaceData}>Search</Button>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-96 overflow-auto">
            {auditLogs.length === 0 ? (
              <div className="py-6 text-center text-zinc-500">No audit events matched.</div>
            ) : (
              auditLogs.map((a) => (
                <div key={a.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">{a.action}</span>{" "}
                    <span className="text-zinc-500">({a.resource_type}) by {a.actor_email}</span>
                  </div>
                  <span className="text-[11px] text-zinc-500">{new Date(a.created_at).toLocaleString()}</span>
                </div>
              ))
            )}
          </div>
        </Card>
      )}
    </ModuleShell>
  );
};

/* ============================================================================
   3. ANVAYA AGENCY CONSOLE (ISOLATED CLIENTS, WHITE-LABEL, PORTAL & USAGE)
   ============================================================================ */
export const AgencyPage: React.FC = () => {
  const { setActiveWorkspace, initAuth, addToast } = useAppStore();
  const [dashboard, setDashboard] = useState<any>(null);
  const [blueprints, setBlueprints] = useState<any[]>([]);
  const [clientName, setClientName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [blueprintId, setBlueprintId] = useState("");
  const [selectedClient, setSelectedClient] = useState<any>(null);
  const [portalData, setPortalData] = useState<any>(null);
  const [brandColor, setBrandColor] = useState("#4f46e5");
  const [brandFooter, setBrandFooter] = useState("");
  const [hideAnvaya, setHideAnvaya] = useState(false);

  const load = async () => {
    try {
      const [dRes, bRes] = await Promise.all([
        apiRequest("/api/v1/auth/agency/dashboard/"),
        apiRequest("/api/v1/ecosystem/blueprints/"),
      ]);
      setDashboard(dRes);
      setBlueprints(bRes.results || bRes || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, []);

  const provisionClient = async () => {
    if (!clientName.trim()) return;
    try {
      const res = await apiRequest("/api/v1/auth/agency/clients/", {
        method: "POST",
        body: {
          client_name: clientName.trim(),
          client_contact_email: contactEmail.trim(),
          invite_client_email: contactEmail.trim() || undefined,
          blueprint_id: blueprintId || undefined,
          branding: { primary_color: brandColor, agency_name: clientName.trim() },
        },
      });
      setClientName("");
      setContactEmail("");
      setBlueprintId("");
      addToast(
        res.installed_blueprint
          ? `Provisioned client with Blueprint '${res.installed_blueprint.name}'`
          : "Isolated client workspace provisioned",
        "success"
      );
      await initAuth();
      load();
    } catch (e: any) {
      addToast(e.message || "Client provisioning failed", "error");
    }
  };

  const inspectClient = async (c: any) => {
    setSelectedClient(c);
    setBrandColor(c.branding?.primary_color || "#4f46e5");
    setBrandFooter(c.branding?.footer_text || "");
    setHideAnvaya(Boolean(c.branding?.hide_anvaya_branding));
    try {
      const portal = await apiRequest(`/api/v1/auth/agency/clients/${c.id}/portal/`);
      setPortalData(portal);
    } catch {
      setPortalData(null);
    }
  };

  const saveBranding = async () => {
    if (!selectedClient) return;
    try {
      await apiRequest(`/api/v1/auth/agency/clients/${selectedClient.id}/`, {
        method: "PATCH",
        body: {
          branding: {
            primary_color: brandColor,
            footer_text: brandFooter,
            hide_anvaya_branding: hideAnvaya,
          },
        },
      });
      addToast("White-label branding saved for client workspace", "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Branding update failed", "error");
    }
  };

  const updateClientStatus = async (clientId: string, client_status: string) => {
    try {
      await apiRequest(`/api/v1/auth/agency/clients/${clientId}/`, {
        method: "PATCH",
        body: { client_status, is_archived: client_status === "archived" },
      });
      addToast(`Client status set to ${client_status}`, "success");
      load();
    } catch (e: any) {
      addToast(e.message || "Status update failed", "error");
    }
  };

  const kpis = dashboard?.kpis || {};
  const clients = dashboard?.clients || [];

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Building2 className="w-5 h-5" />}
        title="Anvaya Agency Console"
        subtitle="Provision isolated client workspaces, install Blueprints, apply white-label branding, track real usage, and manage client portals."
        badge={<Badge tone="indigo">{kpis.total_clients ?? 0} Client(s)</Badge>}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="text-[11px] uppercase text-zinc-500">Active Clients</div>
          <div className="text-2xl font-bold mt-1">{kpis.active_clients ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] uppercase text-zinc-500">Total Client Forms</div>
          <div className="text-2xl font-bold mt-1">{kpis.total_forms ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] uppercase text-zinc-500">Client Responses</div>
          <div className="text-2xl font-bold mt-1">{kpis.total_responses ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] uppercase text-zinc-500">Client Storage Used</div>
          <div className="text-2xl font-bold mt-1">{kpis.total_storage_mb ?? 0} MB</div>
        </Card>
      </div>

      <Card className="p-5 space-y-3 text-xs">
        <h2 className="text-sm font-semibold">Provision Isolated Client Workspace</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <Input placeholder="Client brand name..." value={clientName} onChange={(e) => setClientName(e.target.value)} />
          <Input placeholder="Client contact email (optional invite)" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
          <select
            value={blueprintId}
            onChange={(e) => setBlueprintId(e.target.value)}
            className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 py-2 text-xs"
          >
            <option value="">No starter blueprint</option>
            {blueprints.map((bp) => (
              <option key={bp.id} value={bp.id}>Blueprint: {bp.name}</option>
            ))}
          </select>
          <Button size="sm" onClick={provisionClient}>
            <Plus className="w-4 h-4" /> Provision Client
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {clients.length === 0 ? (
            <Card className="sm:col-span-2 p-8 text-center text-zinc-500">
              No agency client workspaces provisioned yet.
            </Card>
          ) : (
            clients.map((c: any) => (
              <Card key={c.id} className="p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm">{c.client_name || c.name}</span>
                    <Badge tone={c.client_status === "active" ? "green" : "amber"}>{c.client_status || "active"}</Badge>
                  </div>
                  <div className="text-[11px] text-zinc-500">{c.client_contact_email || "No contact email"} · {c.member_count} member(s)</div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="primary" onClick={() => { setActiveWorkspace(c.id); addToast(`Switched to ${c.name}`, "info"); }}>
                    Enter Workspace
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => inspectClient(c)}>
                    <Palette className="w-3.5 h-3.5" /> Portal & Branding
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => updateClientStatus(c.id, c.client_status === "active" ? "paused" : "active")}
                  >
                    {c.client_status === "active" ? "Pause" : "Activate"}
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>

        <Card className="lg:col-span-5 p-5 space-y-4">
          {!selectedClient ? (
            <div className="py-10 text-center text-zinc-500">
              Select a client workspace to configure white-label branding and inspect its isolated Client Portal.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">{selectedClient.client_name || selectedClient.name} — White-Label & Portal</h3>
                <Badge tone="indigo">Isolated Tenant</Badge>
              </div>
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <label className="w-28 text-zinc-500">Primary Color</label>
                  <input type="color" value={brandColor} onChange={(e) => setBrandColor(e.target.value)} className="h-8 w-12 rounded border" />
                  <code className="font-mono">{brandColor}</code>
                </div>
                <Input placeholder="Custom footer text" value={brandFooter} onChange={(e) => setBrandFooter(e.target.value)} />
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={hideAnvaya} onChange={(e) => setHideAnvaya(e.target.checked)} />
                  <span>Hide "Powered by Anvaya" (Business / Enterprise plan)</span>
                </label>
                <Button size="sm" onClick={saveBranding}>Save White-Label Branding</Button>
              </div>

              {portalData && (
                <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-2">
                  <div className="font-semibold flex items-center gap-1.5">
                    <ExternalLink className="w-3.5 h-3.5 text-indigo-500" /> Client Portal Live Summary
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Forms: {portalData.forms?.length ?? 0} · Apps: {portalData.applications?.length ?? 0} · Storage: {portalData.usage?.storage_used_mb ?? 0} MB
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </ModuleShell>
  );
};
