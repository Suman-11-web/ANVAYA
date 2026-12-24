import React, { useEffect, useMemo, useState } from "react";
import {
  Database,
  Plus,
  Download,
  Upload,
  Table2,
  Kanban,
  LayoutGrid,
  Calendar as CalendarIcon,
  List as ListIcon,
  GitMerge,
  CopyCheck,
  History,
  Trash2,
  Search,
  Layers,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { apiRequest, apiUrl } from "../../lib/api";
import { useAppStore } from "../../stores/appStore";
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Select } from "../../components/ui/Primitives";
import { ModuleHeader, ModuleShell } from "../../components/ui/ModuleHeader";

export const DataStudioPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [tables, setTables] = useState<any[]>([]);
  const [selectedTable, setSelectedTable] = useState<any>(null);
  const [records, setRecords] = useState<any[]>([]);
  const [forms, setForms] = useState<any[]>([]);
  const [mappings, setMappings] = useState<any[]>([]);
  const [viewMode, setViewMode] = useState<"spreadsheet" | "kanban" | "gallery" | "calendar" | "list">("spreadsheet");
  const [newTableName, setNewTableName] = useState("");
  const [searchRow, setSearchRow] = useState("");
  const [newRecordValues, setNewRecordValues] = useState<Record<string, string>>({});
  const [newColLabel, setNewColLabel] = useState("");
  const [newColType, setNewColType] = useState("text");
  const [editingCell, setEditingCell] = useState<{ recId: string; colKey: string; value: string } | null>(null);
  const [duplicates, setDuplicates] = useState<any>(null);
  const [confirmMergeGroup, setConfirmMergeGroup] = useState<any>(null);
  const [qualityReport, setQualityReport] = useState<any>(null);
  const [lineage, setLineage] = useState<any[]>([]);
  const [drawerRecord, setDrawerRecord] = useState<any>(null);
  const [mapFormId, setMapFormId] = useState("");
  const [mappingPreview, setMappingPreview] = useState<any>(null);

  const loadTables = async () => {
    try {
      const [tRes, fRes, mRes] = await Promise.all([
        apiRequest("/api/v1/data/tables/"),
        apiRequest("/api/v1/forms/"),
        apiRequest("/api/v1/data/mappings/"),
      ]);
      const tList = tRes.results || tRes || [];
      setTables(tList);
      setForms(fRes.results || fRes || []);
      setMappings(mRes.results || mRes || []);
      if (tList.length > 0 && !selectedTable) {
        setSelectedTable(tList[0]);
      } else if (selectedTable) {
        const refreshed = tList.find((x: any) => x.id === selectedTable.id);
        if (refreshed) setSelectedTable(refreshed);
      }
    } catch (e: any) {
      addToast(e.message || "Failed to load Data Studio", "error");
    }
  };

  const loadRecords = async (tableId: string) => {
    try {
      const [recRes, qRes] = await Promise.all([
        apiRequest(`/api/v1/data/tables/${tableId}/records/`),
        apiRequest(`/api/v1/data/tables/${tableId}/quality/`).catch(() => null),
      ]);
      setRecords(recRes.results || recRes || []);
      setQualityReport(qRes);
    } catch {
      setRecords([]);
    }
  };

  useEffect(() => {
    loadTables();
  }, []);

  useEffect(() => {
    if (selectedTable?.id) {
      loadRecords(selectedTable.id);
      setDuplicates(null);
      setLineage([]);
      setDrawerRecord(null);
      setMappingPreview(null);
      setSearchRow("");
    }
  }, [selectedTable?.id]);

  const createTable = async () => {
    if (!newTableName.trim()) return;
    try {
      const created = await apiRequest("/api/v1/data/tables/", {
        method: "POST",
        body: {
          name: newTableName.trim(),
          columns: [
            { key: "title", label: "Title", type: "text", required: true },
            { key: "status", label: "Status", type: "select", options: ["New", "In Progress", "Completed"] },
            { key: "owner", label: "Owner", type: "text" },
            { key: "amount", label: "Value", type: "number" },
          ],
        },
      });
      setNewTableName("");
      addToast(`Created table "${created.name}"`, "success");
      await loadTables();
      setSelectedTable(created);
    } catch (e: any) {
      addToast(e.message || "Failed to create table", "error");
    }
  };

  const addColumn = async () => {
    if (!selectedTable || !newColLabel.trim()) return;
    const key = newColLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    try {
      const updated = await apiRequest(`/api/v1/data/tables/${selectedTable.id}/add_column/`, {
        method: "POST",
        body: { key, label: newColLabel.trim(), type: newColType },
      });
      setNewColLabel("");
      setSelectedTable(updated);
      addToast(`Added column "${newColLabel.trim()}"`, "success");
      loadTables();
    } catch (e: any) {
      addToast(e.message || "Failed to add column", "error");
    }
  };

  const addRecord = async () => {
    if (!selectedTable) return;
    try {
      await apiRequest(`/api/v1/data/tables/${selectedTable.id}/records/`, {
        method: "POST",
        body: { data: newRecordValues },
      });
      setNewRecordValues({});
      addToast("Record inserted", "success");
      loadRecords(selectedTable.id);
    } catch (e: any) {
      addToast(e.message || "Failed to add record", "error");
    }
  };

  const saveInlineCell = async () => {
    if (!editingCell) return;
    const rec = records.find((r) => r.id === editingCell.recId);
    if (!rec) return;
    try {
      const nextData = { ...(rec.data || {}), [editingCell.colKey]: editingCell.value };
      await apiRequest(`/api/v1/data/records/${rec.id}/`, {
        method: "PATCH",
        body: { data: nextData },
      });
      setRecords((prev) => prev.map((r) => (r.id === rec.id ? { ...r, data: nextData } : r)));
      setEditingCell(null);
      addToast("Cell updated", "success");
    } catch (e: any) {
      addToast(e.message || "Update failed", "error");
    }
  };

  const deleteRecord = async (recordId: string) => {
    try {
      await apiRequest(`/api/v1/data/records/${recordId}/`, { method: "DELETE" });
      addToast("Record removed", "info");
      if (selectedTable) loadRecords(selectedTable.id);
    } catch (e: any) {
      addToast(e.message || "Delete failed", "error");
    }
  };

  const checkDuplicates = async () => {
    if (!selectedTable) return;
    const key = selectedTable.columns?.[0]?.key || "title";
    try {
      const res = await apiRequest(
        `/api/v1/data/tables/${selectedTable.id}/duplicates/?column=${encodeURIComponent(key)}`
      );
      setDuplicates(res);
      addToast(`Duplicate scan complete: ${res.duplicate_groups?.length || 0} group(s)`, "info");
    } catch (e: any) {
      addToast(e.message || "Duplicate check failed", "error");
    }
  };

  const executeMergeDuplicates = async () => {
    if (!selectedTable || !confirmMergeGroup) return;
    const ids: string[] = confirmMergeGroup.record_ids || [];
    if (ids.length < 2) return;
    try {
      await apiRequest(`/api/v1/data/tables/${selectedTable.id}/merge_duplicates/`, {
        method: "POST",
        body: { primary_id: ids[0], duplicate_ids: ids.slice(1) },
      });
      addToast("Duplicate records merged into primary record", "success");
      setConfirmMergeGroup(null);
      await loadRecords(selectedTable.id);
      checkDuplicates();
    } catch (e: any) {
      addToast(e.message || "Merge failed", "error");
    }
  };

  const openRecordDrawer = async (rec: any) => {
    setDrawerRecord(rec);
    try {
      const res = await apiRequest(`/api/v1/data/records/${rec.id}/lineage/`);
      setLineage(res.events || res || []);
    } catch {
      setLineage([]);
    }
  };

  const createMapping = async () => {
    if (!selectedTable || !mapFormId) return;
    try {
      await apiRequest("/api/v1/data/mappings/", {
        method: "POST",
        body: { form: mapFormId, table: selectedTable.id, field_mappings: {}, is_active: true },
      });
      addToast("Form-to-Table auto-sync mapping connected", "success");
      setMapFormId("");
      loadTables();
    } catch (e: any) {
      addToast(e.message || "Failed to create mapping", "error");
    }
  };

  const testMapping = async (mappingId: string) => {
    try {
      const res = await apiRequest(`/api/v1/data/mappings/${mappingId}/test_mapping/`, {
        method: "POST",
        body: { sample_answers: { title: "Sample Lead", status: "New", owner: "Ananya", amount: 5000 } },
      });
      setMappingPreview(res);
      addToast("Mapping dry-run preview generated", "success");
    } catch (e: any) {
      addToast(e.message || "Mapping test failed", "error");
    }
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedTable) return;
    try {
      const csvText = await file.text();
      const res = await apiRequest(`/api/v1/data/tables/${selectedTable.id}/import_csv/`, {
        method: "POST",
        body: { csv_text: csvText },
      });
      addToast(`Imported ${res.imported_count || 0} rows from CSV`, "success");
      loadRecords(selectedTable.id);
    } catch (err: any) {
      addToast(err.message || "CSV import failed", "error");
    }
    e.target.value = "";
  };

  const exportTable = async (fmt: "csv" | "xlsx") => {
    if (!selectedTable) return;
    try {
      const token = localStorage.getItem("anvaya_access_token");
      const wsId = localStorage.getItem("anvaya_workspace_id");
      const res = await fetch(apiUrl(`/api/v1/data/tables/${selectedTable.id}/export/?export_format=${fmt}`), {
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
      a.download = `${selectedTable.slug || selectedTable.name}.${fmt}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      addToast(e.message || "Export failed", "error");
    }
  };

  const columns: { key: string; label: string; type?: string }[] =
    selectedTable?.columns?.length > 0
      ? selectedTable.columns
      : [
          { key: "title", label: "Title" },
          { key: "status", label: "Status" },
        ];

  const filteredRecords = useMemo(() => {
    if (!searchRow.trim()) return records;
    const q = searchRow.toLowerCase();
    return records.filter((r) => JSON.stringify(r.data || {}).toLowerCase().includes(q));
  }, [records, searchRow]);

  return (
    <ModuleShell>
      <ModuleHeader
        icon={<Database className="w-5 h-5" />}
        title="Anvaya Data Studio"
        subtitle="Relational tables, inline spreadsheet editing, 5 views, form-sync mapper, data quality & duplicate merge, and lineage."
        badge={<Badge tone="indigo">{tables.length} Tables</Badge>}
        actions={
          <div className="flex items-center gap-2">
            <Input
              placeholder="New table name..."
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              className="w-44 sm:w-52"
            />
            <Button onClick={createTable} size="sm">
              <Plus className="w-4 h-4" /> New Table
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Table Rail */}
        <div className="lg:col-span-3 space-y-4">
          <Card className="p-3.5 space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 px-2 pb-1 flex items-center justify-between">
              <span>Relational Tables</span>
              <span>{tables.length}</span>
            </div>
            {tables.length === 0 ? (
              <p className="text-xs text-zinc-500 px-2 py-5 text-center">No tables yet. Create one above.</p>
            ) : (
              tables.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedTable(t)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between transition cursor-pointer ${
                    selectedTable?.id === t.id
                      ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-900/60"
                      : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Layers className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span className="truncate">{t.name}</span>
                  </span>
                  <Badge tone="neutral">{t.record_count ?? 0}</Badge>
                </button>
              ))
            )}
          </Card>

          {selectedTable && (
            <Card className="p-4 space-y-3">
              <div className="text-xs font-semibold flex items-center gap-1.5 text-zinc-900 dark:text-zinc-100">
                <GitMerge className="w-3.5 h-3.5 text-indigo-500" /> Form-to-Table Sync
              </div>
              <Select value={mapFormId} onChange={(e) => setMapFormId(e.target.value)}>
                <option value="">Select form to map...</option>
                {forms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title}
                  </option>
                ))}
              </Select>
              <Button size="sm" variant="secondary" className="w-full" onClick={createMapping} disabled={!mapFormId}>
                Connect Form
              </Button>
              <div className="space-y-1.5 pt-1">
                {mappings
                  .filter((m) => m.table === selectedTable.id)
                  .map((m) => (
                    <div
                      key={m.id}
                      className="text-[11px] text-zinc-600 dark:text-zinc-400 flex items-center justify-between gap-2 border-t border-zinc-200 dark:border-zinc-800 pt-2"
                    >
                      <span className="truncate">{m.form_title || `Form ${String(m.form).slice(0, 8)}`}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => testMapping(m.id)}
                          className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Test
                        </button>
                        <Badge tone="green">Synced</Badge>
                      </div>
                    </div>
                  ))}
              </div>
              {mappingPreview && (
                <pre className="p-2.5 rounded-lg bg-zinc-950 text-zinc-200 text-[10px] overflow-x-auto">
                  {JSON.stringify(mappingPreview.mapped_record || mappingPreview, null, 2)}
                </pre>
              )}
            </Card>
          )}

          {qualityReport && (
            <Card className="p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Data Quality
                </span>
                <Badge tone={(qualityReport.quality_score ?? 100) >= 80 ? "green" : "amber"}>
                  {qualityReport.quality_score ?? 100}/100
                </Badge>
              </div>
              <div className="text-[11px] text-zinc-500">
                Completeness: {qualityReport.completeness_percent ?? 100}% · Records: {qualityReport.total_records ?? records.length}
              </div>
            </Card>
          )}
        </div>

        {/* Main Workbench */}
        <div className="lg:col-span-9 space-y-4">
          {!selectedTable ? (
            <EmptyState
              title="Select or create a relational table"
              description="Store structured records directly from Anvaya Studio forms or import spreadsheets via CSV."
            />
          ) : (
            <>
              {/* Toolbar */}
              <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">{selectedTable.name}</h2>
                  <Badge tone="indigo">{filteredRecords.length} rows</Badge>
                  <div className="relative hidden sm:block">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={searchRow}
                      onChange={(e) => setSearchRow(e.target.value)}
                      placeholder="Filter rows..."
                      className="pl-8 pr-3 py-1 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 focus:outline-none focus:border-indigo-500 w-44"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                    {(
                      [
                        { id: "spreadsheet", icon: Table2, label: "Grid" },
                        { id: "kanban", icon: Kanban, label: "Kanban" },
                        { id: "gallery", icon: LayoutGrid, label: "Gallery" },
                        { id: "calendar", icon: CalendarIcon, label: "Calendar" },
                        { id: "list", icon: ListIcon, label: "List" },
                      ] as const
                    ).map((v) => {
                      const Icon = v.icon;
                      return (
                        <button
                          key={v.id}
                          onClick={() => setViewMode(v.id)}
                          className={`px-2 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 transition cursor-pointer ${
                            viewMode === v.id
                              ? "bg-white dark:bg-zinc-950 text-indigo-600 dark:text-indigo-400 shadow-xs"
                              : "text-zinc-600 dark:text-zinc-400"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" /> <span className="hidden md:inline">{v.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Import CSV
                    <input type="file" accept=".csv" className="hidden" onChange={handleCsvImport} />
                  </label>
                  <Button size="sm" variant="secondary" onClick={checkDuplicates}>
                    <CopyCheck className="w-3.5 h-3.5" /> Duplicates
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => exportTable("csv")}>
                    <Download className="w-3.5 h-3.5" /> CSV
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => exportTable("xlsx")}>
                    XLSX
                  </Button>
                </div>
              </Card>

              {/* Quick Insert Row + Add Column */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                <Card className="xl:col-span-8 p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Quick Insert Record</div>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                    {columns.slice(0, 4).map((col) => (
                      <Input
                        key={col.key}
                        placeholder={col.label || col.key}
                        value={newRecordValues[col.key] || ""}
                        onChange={(e) =>
                          setNewRecordValues((prev) => ({ ...prev, [col.key]: e.target.value }))
                        }
                      />
                    ))}
                    <Button size="sm" onClick={addRecord}>
                      <Plus className="w-3.5 h-3.5" /> Insert Row
                    </Button>
                  </div>
                </Card>

                <Card className="xl:col-span-4 p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Add Column</div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Column label..."
                      value={newColLabel}
                      onChange={(e) => setNewColLabel(e.target.value)}
                    />
                    <Select value={newColType} onChange={(e) => setNewColType(e.target.value)}>
                      <option value="text">Text</option>
                      <option value="number">Number</option>
                      <option value="select">Select</option>
                      <option value="date">Date</option>
                    </Select>
                    <Button size="sm" variant="secondary" onClick={addColumn}>
                      Add
                    </Button>
                  </div>
                </Card>
              </div>

              {duplicates && (
                <Card className="p-4 border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
                  <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                    Duplicate Scan: {duplicates.duplicate_groups?.length || 0} matching group(s) on column{" "}
                    <code className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50">{duplicates.column}</code>
                  </div>
                  {(duplicates.duplicate_groups || []).map((g: any, idx: number) => (
                    <div key={idx} className="flex items-center justify-between text-xs bg-white dark:bg-zinc-950 p-2.5 rounded-lg border border-amber-200 dark:border-amber-900">
                      <span>Value &quot;{g.value}&quot; ({g.count} records)</span>
                      <Button size="sm" variant="secondary" onClick={() => setConfirmMergeGroup(g)}>
                        Merge Duplicates
                      </Button>
                    </div>
                  ))}
                </Card>
              )}

              {viewMode === "spreadsheet" && (
                <Card className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-left">
                        {columns.map((c) => (
                          <th key={c.key} className="px-4 py-3 font-semibold text-zinc-500">
                            {c.label || c.key}
                          </th>
                        ))}
                        <th className="px-4 py-3 font-semibold text-zinc-500 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {filteredRecords.length === 0 ? (
                        <tr>
                          <td colSpan={columns.length + 1} className="px-4 py-10 text-center text-zinc-500">
                            No records match. Insert a row above or submit a connected form.
                          </td>
                        </tr>
                      ) : (
                        filteredRecords.map((rec) => (
                          <tr key={rec.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 transition-colors">
                            {columns.map((c) => {
                              const isEditing = editingCell?.recId === rec.id && editingCell?.colKey === c.key;
                              return (
                                <td
                                  key={c.key}
                                  className="px-4 py-3 text-zinc-800 dark:text-zinc-200 cursor-text"
                                  onClick={() => {
                                    if (!isEditing) {
                                      setEditingCell({ recId: rec.id, colKey: c.key, value: String(rec.data?.[c.key] ?? "") });
                                    }
                                  }}
                                >
                                  {isEditing ? (
                                    <div className="flex items-center gap-1">
                                      <Input
                                        autoFocus
                                        value={editingCell.value}
                                        onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                        onKeyDown={(e) => {
                                          if (e.key === "Enter") saveInlineCell();
                                          if (e.key === "Escape") setEditingCell(null);
                                        }}
                                        onBlur={saveInlineCell}
                                      />
                                    </div>
                                  ) : (
                                    <span>{String(rec.data?.[c.key] ?? "—")}</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                              <Button size="sm" variant="ghost" onClick={() => openRecordDrawer(rec)}>
                                <History className="w-3.5 h-3.5" /> Details
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => deleteRecord(rec.id)}>
                                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                              </Button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </Card>
              )}

              {viewMode === "kanban" && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {["New", "In Progress", "Completed"].map((lane) => {
                    const laneRecs = filteredRecords.filter(
                      (r) => (r.data?.status || "New").toLowerCase() === lane.toLowerCase()
                    );
                    return (
                      <Card key={lane} className="p-3.5 space-y-2.5 bg-zinc-50/50 dark:bg-zinc-900/30">
                        <div className="flex items-center justify-between text-xs font-semibold px-1">
                          <span>{lane}</span>
                          <Badge tone="neutral">{laneRecs.length}</Badge>
                        </div>
                        {laneRecs.map((r) => (
                          <div
                            key={r.id}
                            onClick={() => openRecordDrawer(r)}
                            className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs shadow-2xs cursor-pointer hover:border-indigo-400"
                          >
                            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {r.data?.title || r.data?.[columns[0]?.key] || r.id.slice(0, 8)}
                            </div>
                            <div className="text-[11px] text-zinc-500 mt-1">{r.data?.owner || "Unassigned"}</div>
                          </div>
                        ))}
                      </Card>
                    );
                  })}
                </div>
              )}

              {viewMode === "gallery" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredRecords.map((r) => (
                    <Card
                      key={r.id}
                      onClick={() => openRecordDrawer(r)}
                      className="p-4 space-y-2.5 hover:border-indigo-300 dark:hover:border-indigo-800 transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold truncate">
                          {r.data?.title || r.data?.[columns[0]?.key] || "Record"}
                        </span>
                        <Badge tone="indigo">{r.data?.status || "Active"}</Badge>
                      </div>
                      <div className="space-y-1 text-xs text-zinc-500">
                        {Object.entries(r.data || {})
                          .slice(0, 4)
                          .map(([k, v]) => (
                            <div key={k} className="flex justify-between gap-2">
                              <span className="font-medium text-zinc-600 dark:text-zinc-400">{k}:</span>
                              <span className="truncate">{String(v)}</span>
                            </div>
                          ))}
                      </div>
                    </Card>
                  ))}
                </div>
              )}

              {viewMode === "calendar" && (
                <Card className="p-5 space-y-3">
                  <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Chronological Record Timeline</div>
                  <div className="space-y-2">
                    {filteredRecords.map((r) => (
                      <div
                        key={r.id}
                        onClick={() => openRecordDrawer(r)}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900"
                      >
                        <div className="flex items-center gap-3">
                          <Badge tone="indigo">
                            {r.created_at ? new Date(r.created_at).toLocaleDateString() : "Today"}
                          </Badge>
                          <span className="font-semibold">{r.data?.title || r.data?.[columns[0]?.key] || r.id.slice(0, 8)}</span>
                        </div>
                        <Badge tone="neutral">{r.data?.status || "Active"}</Badge>
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              {viewMode === "list" && (
                <Card className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {filteredRecords.map((r) => (
                    <div
                      key={r.id}
                      onClick={() => openRecordDrawer(r)}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{r.data?.title || r.data?.[columns[0]?.key] || r.id.slice(0, 8)}</div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          {Object.entries(r.data || {}).map(([k, v]) => `${k}: ${v}`).join(" · ")}
                        </div>
                      </div>
                      <Badge tone="indigo">{r.data?.status || "Active"}</Badge>
                    </div>
                  ))}
                </Card>
              )}

              {/* Record Detail & Lineage Drawer */}
              {drawerRecord && (
                <Card className="p-5 space-y-4 border-indigo-200 dark:border-indigo-900/60">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-indigo-500" /> Record Inspector ({drawerRecord.id.slice(0, 8)})
                    </h3>
                    <Button size="sm" variant="ghost" onClick={() => setDrawerRecord(null)}>
                      <X className="w-4 h-4" /> Close
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    {Object.entries(drawerRecord.data || {}).map(([k, v]) => (
                      <div key={k} className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                        <div className="text-[10px] uppercase tracking-wider text-zinc-400">{k}</div>
                        <div className="font-medium mt-0.5 break-words">{String(v ?? "—")}</div>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-indigo-500" /> Data Lineage Trail
                    </div>
                    {lineage.length === 0 ? (
                      <p className="text-xs text-zinc-500">No lineage events recorded for this row yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {lineage.map((ev: any) => (
                          <div key={ev.id} className="text-xs border-l-2 border-indigo-500 pl-3 py-1">
                            <span className="font-semibold">{ev.event_type}</span> —{" "}
                            <span className="text-zinc-500">{ev.source_label || ev.source_type}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmMergeGroup)}
        title="Merge duplicate records?"
        description={`This will keep the primary record and merge/remove ${Math.max(0, (confirmMergeGroup?.record_ids?.length || 1) - 1)} duplicate record(s) with a logged lineage event.`}
        confirmLabel="Merge Now"
        onConfirm={executeMergeDuplicates}
        onCancel={() => setConfirmMergeGroup(null)}
      />
    </ModuleShell>
  );
};
