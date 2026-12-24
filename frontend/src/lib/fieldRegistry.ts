/**
 * Complete 72 Field, Input & Content Type Registry for Anvaya Studio.
 * Derived directly from schema-driven FIELD_SPECS to guarantee single source of truth.
 */
import { FIELD_GROUPS, FIELD_SPECS, FIELD_SPEC_MAP, getFieldSpec, type FieldSpec } from "./fieldSpecs";

export interface FieldTypeDef {
  type: string;
  label: string;
  category: string;
  group: string;
  icon: string;
  description: string;
  aliases: string[];
  hasInput: boolean;
  defaultConfig?: Record<string, any>;
  defaultDesign?: Record<string, any>;
}

export const FIELD_CATEGORIES = [
  { id: "all", label: "All (72)" },
  { id: "text", label: "Text" },
  { id: "contact", label: "Contact" },
  { id: "numeric", label: "Numeric" },
  { id: "choice", label: "Choice" },
  { id: "location", label: "Location" },
  { id: "datetime", label: "Date & Time" },
  { id: "scale", label: "Scales & Matrix" },
  { id: "media", label: "Media & Signature" },
  { id: "logic", label: "Formulas" },
  { id: "compliance", label: "Compliance" },
  { id: "advanced", label: "Advanced" },
  { id: "assessment", label: "Quiz" },
  { id: "layout", label: "Layout" },
  { id: "content", label: "Content" },
];

export const FIELD_REGISTRY: FieldTypeDef[] = FIELD_SPECS.map((s: FieldSpec) => ({
  type: s.type,
  label: s.label,
  category: s.category,
  group: s.group,
  icon: s.icon,
  description: s.description,
  aliases: s.aliases,
  hasInput: s.hasInput,
  defaultConfig: s.defaultConfig,
  defaultDesign: s.defaultDesign,
}));

export { FIELD_GROUPS, FIELD_SPECS, FIELD_SPEC_MAP, getFieldSpec };
