import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  LayoutGrid,
  List,
  Plus,
  Search,
  Star,
  X,
} from "lucide-react";
import { FIELD_GROUPS, FIELD_SPECS, type FieldSpec } from "../../lib/fieldSpecs";
import { Card } from "../ui/Primitives";
import { FieldIcon } from "./FieldIcon";

const FAVORITES_KEY = "anvaya_studio_fav_fields_v2";
const USAGE_KEY = "anvaya_studio_usage_fields_v2";

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

interface FieldLibraryPanelProps {
  recentTypes: string[];
  onAddField: (spec: FieldSpec) => void;
}

export const FieldLibraryPanel: React.FC<FieldLibraryPanelProps> = ({
  recentTypes,
  onAddField,
}) => {
  const [search, setSearch] = useState("");
  const [activeGroup, setActiveGroup] = useState("all");
  const [viewMode, setViewMode] = useState<"expanded" | "compact">("expanded");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [hoveredSpec, setHoveredSpec] = useState<FieldSpec | null>(null);
  const [focusedIdx, setFocusedIdx] = useState<number>(-1);
  const [favorites, setFavorites] = useState<string[]>(() =>
    readStorage<string[]>(FAVORITES_KEY, ["short_text", "email", "file_upload", "signature"])
  );
  const [usageCounts, setUsageCounts] = useState<Record<string, number>>(() =>
    readStorage<Record<string, number>>(USAGE_KEY, {
      short_text: 12,
      email: 10,
      single_choice: 8,
      file_upload: 7,
      star_rating: 6,
    })
  );

  const toggleFavorite = (type: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = favorites.includes(type)
      ? favorites.filter((t) => t !== type)
      : [type, ...favorites].slice(0, 12);
    setFavorites(next);
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleInsert = (spec: FieldSpec) => {
    const nextCounts = { ...usageCounts, [spec.type]: (usageCounts[spec.type] || 0) + 1 };
    setUsageCounts(nextCounts);
    try {
      localStorage.setItem(USAGE_KEY, JSON.stringify(nextCounts));
    } catch {
      // ignore
    }
    onAddField(spec);
  };

  const filteredSpecs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FIELD_SPECS.filter((spec) => {
      if (activeGroup !== "all" && spec.group !== activeGroup) return false;
      if (!q) return true;
      return (
        spec.label.toLowerCase().includes(q) ||
        spec.type.toLowerCase().includes(q) ||
        spec.description.toLowerCase().includes(q) ||
        spec.group.toLowerCase().includes(q) ||
        spec.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [search, activeGroup]);

  const groupedSpecs = useMemo(() => {
    const map = new Map<string, FieldSpec[]>();
    for (const spec of filteredSpecs) {
      const list = map.get(spec.group) || [];
      list.push(spec);
      map.set(spec.group, list);
    }
    return Array.from(map.entries());
  }, [filteredSpecs]);

  const frequentSpecs = useMemo(() => {
    return Object.entries(usageCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([t]) => FIELD_SPECS.find((s) => s.type === t))
      .filter(Boolean) as FieldSpec[];
  }, [usageCounts]);

  const favoriteSpecs = useMemo(
    () => favorites.map((t) => FIELD_SPECS.find((s) => s.type === t)).filter(Boolean) as FieldSpec[],
    [favorites]
  );

  const recentSpecs = useMemo(
    () => recentTypes.map((t) => FIELD_SPECS.find((s) => s.type === t)).filter(Boolean) as FieldSpec[],
    [recentTypes]
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!filteredSpecs.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocusedIdx((prev) => Math.min(filteredSpecs.length - 1, prev + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocusedIdx((prev) => Math.max(0, prev - 1));
    } else if (e.key === "Enter" && focusedIdx >= 0 && filteredSpecs[focusedIdx]) {
      e.preventDefault();
      handleInsert(filteredSpecs[focusedIdx]);
    }
  };

  return (
    <Card className="lg:col-span-3 p-3.5 space-y-3 lg:sticky lg:top-16 max-h-[84vh] flex flex-col relative">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs font-semibold text-zinc-900 dark:text-white">Field Library</span>
          <span className="ml-1.5 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
            {filteredSpecs.length}/{FIELD_SPECS.length}
          </span>
        </div>
        <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 p-0.5 bg-zinc-50 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setViewMode("expanded")}
            className={`p-1 rounded-md transition cursor-pointer ${
              viewMode === "expanded"
                ? "bg-white dark:bg-zinc-800 text-indigo-600 shadow-xs"
                : "text-zinc-400 hover:text-zinc-600"
            }`}
            title="Expanded list with descriptions"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("compact")}
            className={`p-1 rounded-md transition cursor-pointer ${
              viewMode === "compact"
                ? "bg-white dark:bg-zinc-800 text-indigo-600 shadow-xs"
                : "text-zinc-400 hover:text-zinc-600"
            }`}
            title="Compact 2-column grid"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Search input with keyboard navigation */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setFocusedIdx(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search 72 fields, aliases..."
          aria-label="Search 72 field types"
          className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 focus:outline-none focus:border-indigo-500"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Category Filter Dropdown */}
      <select
        value={activeGroup}
        onChange={(e) => setActiveGroup(e.target.value)}
        aria-label="Filter field category"
        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
      >
        {FIELD_GROUPS.map((g) => (
          <option key={g.id} value={g.id}>
            {g.label}
          </option>
        ))}
      </select>

      {/* Quick Access Pills: Favorites, Recent, Frequent */}
      {!search && activeGroup === "all" && (
        <div className="space-y-2 pb-1 border-b border-zinc-100 dark:border-zinc-800/80">
          {favoriteSpecs.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> Favorites
              </div>
              <div className="flex flex-wrap gap-1">
                {favoriteSpecs.slice(0, 6).map((spec) => (
                  <button
                    key={spec.type}
                    type="button"
                    onClick={() => handleInsert(spec)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-50/80 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/60 transition cursor-pointer"
                  >
                    <FieldIcon name={spec.icon} className="w-3 h-3" />
                    {spec.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {recentSpecs.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                <Clock className="w-3 h-3" /> Recently Used
              </div>
              <div className="flex flex-wrap gap-1">
                {recentSpecs.slice(0, 4).map((spec) => (
                  <button
                    key={spec.type}
                    type="button"
                    onClick={() => handleInsert(spec)}
                    className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 transition cursor-pointer"
                  >
                    + {spec.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {frequentSpecs.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                <Flame className="w-3 h-3 text-orange-500" /> Frequent
              </div>
              <div className="flex flex-wrap gap-1">
                {frequentSpecs.map((spec) => (
                  <button
                    key={spec.type}
                    type="button"
                    onClick={() => handleInsert(spec)}
                    className="px-2 py-0.5 rounded-md text-[11px] bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition cursor-pointer"
                  >
                    {spec.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Categorized Collapsible Field List */}
      <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5">
        {groupedSpecs.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-400">
            No field types match &quot;{search}&quot;
          </div>
        ) : (
          groupedSpecs.map(([groupName, specs]) => {
            const isCollapsed = Boolean(collapsedGroups[groupName]) && !search;
            return (
              <div key={groupName} className="space-y-1">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }))
                  }
                  className="w-full flex items-center justify-between px-1 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <span className="flex items-center gap-1">
                    {isCollapsed ? (
                      <ChevronRight className="w-3 h-3" />
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                    {groupName}
                  </span>
                  <span className="text-zinc-400">{specs.length}</span>
                </button>

                {!isCollapsed && (
                  <div className={viewMode === "compact" ? "grid grid-cols-2 gap-1" : "space-y-1"}>
                    {specs.map((spec) => {
                      const isFav = favorites.includes(spec.type);
                      const globalIdx = filteredSpecs.findIndex((s) => s.type === spec.type);
                      const isFocused = globalIdx === focusedIdx;
                      return (
                        <div
                          key={spec.type}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData("application/anvaya-field-type", spec.type);
                            e.dataTransfer.effectAllowed = "copy";
                          }}
                          onMouseEnter={() => setHoveredSpec(spec)}
                          onMouseLeave={() => setHoveredSpec((cur) => (cur?.type === spec.type ? null : cur))}
                          onClick={() => handleInsert(spec)}
                          data-testid={`library-field-${spec.type}`}
                          className={`group flex items-start justify-between gap-1.5 px-2.5 py-2 rounded-lg text-left border transition cursor-pointer ${
                            isFocused
                              ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40"
                              : "border-transparent hover:border-indigo-200 dark:hover:border-indigo-900/60 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30"
                          }`}
                        >
                          <div className="flex items-start gap-2 min-w-0">
                            <div className="p-1 rounded-md bg-zinc-100 dark:bg-zinc-800/80 text-zinc-500 group-hover:bg-indigo-100 dark:group-hover:bg-indigo-950 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 shrink-0 mt-0.5">
                              <FieldIcon name={spec.icon} className="w-3.5 h-3.5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-zinc-800 dark:text-zinc-100 truncate">
                                {spec.label}
                              </div>
                              {viewMode === "expanded" && (
                                <div className="text-[10px] text-zinc-500 dark:text-zinc-400 line-clamp-1 leading-tight mt-0.5">
                                  {spec.description}
                                </div>
                              )}
                            </div>
                          </div>
                          {viewMode === "expanded" && (
                            <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition">
                              <button
                                type="button"
                                onClick={(e) => toggleFavorite(spec.type, e)}
                                className="p-1 rounded hover:bg-white dark:hover:bg-zinc-800 cursor-pointer"
                                title={isFav ? "Remove favorite" : "Pin to favorites"}
                              >
                                <Star
                                  className={`w-3 h-3 ${
                                    isFav ? "fill-amber-400 text-amber-400" : "text-zinc-400"
                                  }`}
                                />
                              </button>
                              <Plus className="w-3.5 h-3.5 text-indigo-500" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Hover Preview Footer Card */}
      {hoveredSpec && (
        <div className="p-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-800 text-white text-[11px] space-y-1 shadow-md border border-zinc-700/80">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold flex items-center gap-1.5">
              <FieldIcon name={hoveredSpec.icon} className="w-3.5 h-3.5 text-indigo-400" />
              {hoveredSpec.label}
            </span>
            <code className="text-[10px] text-indigo-300 font-mono">{hoveredSpec.type}</code>
          </div>
          <p className="text-zinc-300 leading-snug">{hoveredSpec.description}</p>
          <div className="text-[10px] text-zinc-400">
            Click or drag onto canvas · {hoveredSpec.specificProperties.length} field props ·{" "}
            {hoveredSpec.specificDesign.length} design tokens
          </div>
        </div>
      )}
    </Card>
  );
};
