import React, { useCallback, useEffect, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Workflow as WorkflowIcon,
  Plus,
  Play,
  FlaskConical,
  Save,
  CheckCircle2,
  XCircle,
  Clock,
  Activity,
  Copy,
  ShieldCheck,
  Search,
  Settings2,
} from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useAppStore } from "../../stores/appStore";
import { Badge, Button, Card, Input, Select } from "../../components/ui/Primitives";
import { ModuleHeader, ModuleShell } from "../../components/ui/ModuleHeader";

const NODE_PALETTE = [
  { type: "trigger_form_submit", label: "Trigger: Form Submit" },
  { type: "condition", label: "Condition (AND/OR)" },
  { type: "filter", label: "Filter Gate" },
  { type: "switch", label: "Switch Router" },
  { type: "transform", label: "Transform / Formula" },
  { type: "create_record", label: "Create Data Record" },
  { type: "update_record", label: "Update Data Record" },
  { type: "find_records", label: "Find Data Records" },
  { type: "approval", label: "Human Approval Gate" },
  { type: "send_email", label: "Send Email / Digest" },
  { type: "webhook", label: "HTTP Webhook (SSRF-Safe)" },
  { type: "ai_action", label: "AI Classify" },
  { type: "ai_summarize", label: "AI Summarize" },
  { type: "delay", label: "Delay / Schedule" },
];

const VARIABLE_CHIPS = ["{{trigger.email}}", "{{trigger.score}}", "{{trigger.status}}", "{{prev.output}}"];

export const FlowStudioPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [executions, setExecutions] = useState<any[]>([]);
  const [selectedExecution, setSelectedExecution] = useState<any>(null);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [newName, setNewName] = useState("");
  const [flowSearch, setFlowSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [nodeSearch, setNodeSearch] = useState("");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [validationReport, setValidationReport] = useState<any>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const loadAll = async () => {
    try {
      const [wRes, eRes, aRes] = await Promise.all([
        apiRequest("/api/v1/flows/workflows/"),
        apiRequest("/api/v1/flows/executions/"),
        apiRequest("/api/v1/flows/approvals/"),
      ]);
      const wList = wRes.results || wRes || [];
      setWorkflows(wList);
      setExecutions(eRes.results || eRes || []);
      setApprovals(aRes.results || aRes || []);
      if (wList.length > 0 && !selected) {
        selectWorkflow(wList[0]);
      }
    } catch (e: any) {
      addToast(e.message || "Failed to load flows", "error");
    }
  };

  const selectWorkflow = (wf: any) => {
    setSelected(wf);
    setSelectedNodeId(null);
    setValidationReport(null);
    const rfNodes: Node[] = (wf.nodes || []).map((n: any, idx: number) => ({
      id: n.id,
      position: n.position || { x: 80 + idx * 220, y: 130 },
      data: { label: `${n.label || n.type}`, nodeType: n.type, config: n.config || {} },
      style: {
        borderRadius: 12,
        border: "1px solid #6366f1",
        background: "#0f172a",
        color: "#f8fafc",
        fontSize: 12,
        fontWeight: 500,
        padding: "10px 14px",
        boxShadow: "0 4px 12px rgba(79,70,229,0.12)",
      },
    }));
    const rfEdges: Edge[] = (wf.edges || []).map((e: any, i: number) => ({
      id: e.id || `e-${i}`,
      source: e.source,
      target: e.target,
      animated: true,
      style: { stroke: "#6366f1", strokeWidth: 2 },
    }));
    setNodes(rfNodes);
    setEdges(rfEdges);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const onConnect = useCallback(
    (params: Connection) =>
      setEdges((eds) => addEdge({ ...params, animated: true, style: { stroke: "#6366f1", strokeWidth: 2 } }, eds)),
    [setEdges]
  );

  const createWorkflow = async () => {
    if (!newName.trim()) return;
    try {
      const wf = await apiRequest("/api/v1/flows/workflows/", {
        method: "POST",
        body: {
          name: newName.trim(),
          trigger_type: "form_submitted",
          nodes: [
            { id: "n1", type: "trigger_form_submit", label: "Form Submitted", position: { x: 60, y: 120 } },
            { id: "n2", type: "transform", label: "Normalize Payload", position: { x: 310, y: 120 } },
          ],
          edges: [{ id: "e1", source: "n1", target: "n2" }],
        },
      });
      setNewName("");
      addToast(`Created workflow "${wf.name}"`, "success");
      await loadAll();
      selectWorkflow(wf);
    } catch (e: any) {
      addToast(e.message || "Failed to create workflow", "error");
    }
  };

  const duplicateWorkflow = async (wfId: string) => {
    try {
      const copy = await apiRequest(`/api/v1/flows/workflows/${wfId}/duplicate/`, { method: "POST", body: {} });
      addToast(`Duplicated "${copy.name}"`, "success");
      await loadAll();
      selectWorkflow(copy);
    } catch (e: any) {
      addToast(e.message || "Duplicate failed", "error");
    }
  };

  const addNodeToCanvas = (type: string, label: string) => {
    const id = `n-${Date.now().toString(36)}`;
    const newNode: Node = {
      id,
      position: { x: 100 + nodes.length * 60, y: 100 + (nodes.length % 3) * 75 },
      data: { label, nodeType: type, config: {} },
      style: {
        borderRadius: 12,
        border: "1px solid #6366f1",
        background: "#0f172a",
        color: "#f8fafc",
        fontSize: 12,
        fontWeight: 500,
        padding: "10px 14px",
      },
    };
    setNodes((nds) => [...nds, newNode]);
    setSelectedNodeId(id);
  };

  const saveWorkflow = async () => {
    if (!selected) return;
    try {
      const payloadNodes = nodes.map((n) => ({
        id: n.id,
        type: (n.data as any).nodeType || "transform",
        label: (n.data as any).label || n.id,
        position: n.position,
        config: (n.data as any).config || {},
      }));
      const payloadEdges = edges.map((e) => ({ id: e.id, source: e.source, target: e.target }));
      const updated = await apiRequest(`/api/v1/flows/workflows/${selected.id}/`, {
        method: "PATCH",
        body: { nodes: payloadNodes, edges: payloadEdges, status: selected.status },
      });
      setSelected(updated);
      addToast("Workflow saved & DAG cycle-validated", "success");
    } catch (e: any) {
      addToast(e.message || "Save rejected (check for cycles or validation errors)", "error");
    }
  };

  const validateGraph = async () => {
    if (!selected) return;
    try {
      const res = await apiRequest(`/api/v1/flows/workflows/${selected.id}/validate/`, {
        method: "POST",
        body: {
          nodes: nodes.map((n) => ({
            id: n.id,
            type: (n.data as any).nodeType || "transform",
            label: (n.data as any).label || n.id,
            config: (n.data as any).config || {},
          })),
          edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target })),
        },
      });
      setValidationReport(res);
      addToast(res.valid ? "Workflow graph is valid!" : "Validation found issues", res.valid ? "success" : "error");
    } catch (e: any) {
      addToast(e.message || "Validation failed", "error");
    }
  };

  const executeWorkflow = async (dryRun: boolean) => {
    if (!selected) return;
    try {
      const res = await apiRequest(`/api/v1/flows/workflows/${selected.id}/execute/`, {
        method: "POST",
        body: { is_dry_run: dryRun, payload: { sample: true, score: 85, email: "demo@anvaya.app" } },
      });
      setSelectedExecution(res);
      addToast(
        `${dryRun ? "Dry-run" : "Execution"} finished: ${res.status}`,
        res.status === "failed" ? "error" : "success"
      );
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Execution failed", "error");
    }
  };

  const inspectExecution = async (execId: string) => {
    try {
      const detail = await apiRequest(`/api/v1/flows/executions/${execId}/`);
      setSelectedExecution(detail);
    } catch {
      // ignore
    }
  };

  const decideApproval = async (taskId: string, decision: "approved" | "rejected") => {
    try {
      await apiRequest(`/api/v1/flows/approvals/${taskId}/decide/`, {
        method: "POST",
        body: { decision, note: `Marked ${decision} in Flow Studio` },
      });
      addToast(`Approval task ${decision}`, "success");
      loadAll();
    } catch (e: any) {
      addToast(e.message || "Approval update failed", "error");
    }
  };

  const filteredWorkflows = workflows.filter(
    (wf) =>
      (statusFilter === "all" || (wf.status || "draft") === statusFilter) &&
      wf.name.toLowerCase().includes(flowSearch.toLowerCase())
  );

  const filteredPalette = NODE_PALETTE.filter((n) =>
    n.label.toLowerCase().includes(nodeSearch.toLowerCase())
  );

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<WorkflowIcon className="w-5 h-5" />}
        title="Anvaya Flow Studio"
        subtitle="Visual DAG automation with cycle detection, node inspector, variable picker, dry-run debugger, and approval gates."
        badge={<Badge tone="indigo">{workflows.length} Flows</Badge>}
        actions={
          <div className="flex items-center gap-2">
            <Input
              placeholder="New workflow name..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-44 sm:w-52"
            />
            <Button size="sm" onClick={createWorkflow}>
              <Plus className="w-4 h-4" /> New Flow
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left rail: Flows + Searchable Node Palette */}
        <div className="lg:col-span-3 space-y-4">
          <Card className="p-3.5 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 px-1 flex items-center justify-between">
              <span>Workflows</span>
              <span>{filteredWorkflows.length}</span>
            </div>
            <Input
              value={flowSearch}
              onChange={(e) => setFlowSearch(e.target.value)}
              placeholder="Search flows..."
            />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="paused">Paused</option>
            </Select>
            <div className="space-y-1 max-h-56 overflow-y-auto">
              {filteredWorkflows.map((wf) => (
                <div
                  key={wf.id}
                  onClick={() => selectWorkflow(wf)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-1.5 transition cursor-pointer ${
                    selected?.id === wf.id
                      ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-900/60"
                      : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
                  }`}
                >
                  <span className="truncate">{wf.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        duplicateWorkflow(wf.id);
                      }}
                      className="p-1 text-zinc-400 hover:text-indigo-600 cursor-pointer"
                      title="Duplicate workflow"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <Badge tone={wf.status === "active" ? "green" : "neutral"}>{wf.status || "draft"}</Badge>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-3.5 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 px-1">
              Node Library ({filteredPalette.length})
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={nodeSearch}
                onChange={(e) => setNodeSearch(e.target.value)}
                placeholder="Search nodes..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1 max-h-64 overflow-y-auto">
              {filteredPalette.map((item) => (
                <button
                  key={item.type}
                  onClick={() => addNodeToCanvas(item.type, item.label)}
                  className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-zinc-700 dark:text-zinc-300 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 hover:text-indigo-700 dark:hover:text-indigo-300 flex items-center gap-2 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </Card>
        </div>

        {/* Center Canvas + Inspector + Run History */}
        <div className="lg:col-span-9 space-y-4">
          <Card className="p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="text-sm font-semibold text-zinc-950 dark:text-white">
                {selected ? selected.name : "Select or create a flow"}
              </span>
              {selected && (
                <Select
                  value={selected.status || "draft"}
                  onChange={(e) => setSelected({ ...selected, status: e.target.value })}
                >
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                </Select>
              )}
              {selected && <Badge tone="neutral">{nodes.length} nodes · {edges.length} edges</Badge>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" onClick={validateGraph} disabled={!selected}>
                <ShieldCheck className="w-3.5 h-3.5" /> Validate
              </Button>
              <Button size="sm" variant="secondary" onClick={saveWorkflow} disabled={!selected}>
                <Save className="w-3.5 h-3.5" /> Save DAG
              </Button>
              <Button size="sm" variant="secondary" onClick={() => executeWorkflow(true)} disabled={!selected}>
                <FlaskConical className="w-3.5 h-3.5" /> Dry Run
              </Button>
              <Button size="sm" onClick={() => executeWorkflow(false)} disabled={!selected}>
                <Play className="w-3.5 h-3.5" /> Run Now
              </Button>
            </div>
          </Card>

          {validationReport && (
            <Card className={`p-3.5 text-xs ${validationReport.valid ? "border-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/20" : "border-amber-300 bg-amber-50/40 dark:bg-amber-950/20"}`}>
              <div className="font-semibold">
                {validationReport.valid ? "DAG Validation Passed" : "DAG Validation Warnings"}
              </div>
              {validationReport.errors?.length > 0 && (
                <ul className="list-disc pl-4 mt-1 text-rose-600 dark:text-rose-400">
                  {validationReport.errors.map((err: string, i: number) => <li key={i}>{err}</li>)}
                </ul>
              )}
            </Card>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <Card className={`${selectedNode ? "xl:col-span-8" : "xl:col-span-12"} h-[420px] overflow-hidden bg-zinc-50 dark:bg-zinc-950`}>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onNodeClick={(_, node) => setSelectedNodeId(node.id)}
                fitView
              >
                <Background gap={18} />
                <Controls />
                <MiniMap zoomable pannable />
              </ReactFlow>
            </Card>

            {selectedNode && (
              <Card className="xl:col-span-4 p-4 space-y-3 h-fit">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Settings2 className="w-3.5 h-3.5 text-indigo-500" /> Node Inspector
                  </span>
                  <Badge tone="indigo">{(selectedNode.data as any).nodeType}</Badge>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Node Label</label>
                  <Input
                    value={(selectedNode.data as any).label || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNodes((nds) =>
                        nds.map((n) => (n.id === selectedNode.id ? { ...n, data: { ...n.data, label: val } } : n))
                      );
                    }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Variable Picker</label>
                  <div className="flex flex-wrap gap-1">
                    {VARIABLE_CHIPS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => {
                          const cfg = { ...((selectedNode.data as any).config || {}), template: `${((selectedNode.data as any).config?.template || "")} ${v}`.trim() };
                          setNodes((nds) =>
                            nds.map((n) => (n.id === selectedNode.id ? { ...n, data: { ...n.data, config: cfg } } : n))
                          );
                        }}
                        className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono cursor-pointer"
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Node Config / Template</label>
                  <Input
                    value={(selectedNode.data as any).config?.template || ""}
                    onChange={(e) => {
                      const cfg = { ...((selectedNode.data as any).config || {}), template: e.target.value };
                      setNodes((nds) =>
                        nds.map((n) => (n.id === selectedNode.id ? { ...n, data: { ...n.data, config: cfg } } : n))
                      );
                    }}
                    placeholder="e.g. {{trigger.email}}"
                  />
                </div>
              </Card>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="p-4 space-y-3">
              <h3 className="text-xs font-semibold flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-500" /> Human Approval Queue
                </span>
                <Badge tone="neutral">{approvals.length}</Badge>
              </h3>
              {approvals.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">No pending approval tasks.</p>
              ) : (
                approvals.slice(0, 5).map((task) => (
                  <div
                    key={task.id}
                    className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold">{task.title || "Workflow Approval"}</div>
                      <div className="text-[11px] text-zinc-500">Status: {task.status}</div>
                    </div>
                    {task.status === "pending" && (
                      <div className="flex items-center gap-1">
                        <Button size="sm" variant="secondary" onClick={() => decideApproval(task.id, "approved")}>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => decideApproval(task.id, "rejected")}>
                          <XCircle className="w-3.5 h-3.5 text-rose-500" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </Card>

            <Card className="p-4 space-y-3">
              <h3 className="text-xs font-semibold flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-indigo-500" /> Execution Logs (Click to Debug)
                </span>
                <Badge tone="neutral">{executions.length}</Badge>
              </h3>
              {executions.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">Run or dry-run a workflow to inspect execution logs.</p>
              ) : (
                <div className="space-y-2">
                  {executions.slice(0, 5).map((ex) => (
                    <div
                      key={ex.id}
                      onClick={() => inspectExecution(ex.id)}
                      className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs cursor-pointer hover:border-indigo-400"
                    >
                      <div>
                        <span className="font-semibold">{ex.is_dry_run ? "Dry Run" : "Live Run"}</span>
                        <span className="text-zinc-500 ml-2 font-mono text-[11px]">{String(ex.id).slice(0, 8)}</span>
                      </div>
                      <Badge tone={ex.status === "completed" ? "green" : ex.status === "failed" ? "red" : "amber"}>
                        {ex.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
              {selectedExecution?.node_logs?.length > 0 && (
                <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
                  <div className="text-[11px] font-semibold text-zinc-500">Node-by-Node Trace (Secrets Redacted)</div>
                  {selectedExecution.node_logs.map((nl: any, i: number) => (
                    <div key={i} className="text-[11px] p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 flex items-center justify-between">
                      <span className="font-mono">{nl.node_id} ({nl.node_type})</span>
                      <Badge tone={nl.status === "completed" ? "green" : "amber"}>{nl.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </ModuleShell>
  );
};
