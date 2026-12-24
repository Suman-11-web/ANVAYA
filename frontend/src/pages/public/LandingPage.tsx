import React, { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AppWindow,
  ArrowRight,
  BarChart3,
  Bot,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Database,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  GitBranch,
  Globe,
  GraduationCap,
  HeartPulse,
  Layers,
  Lock,
  Mic,
  Network,
  Package,
  Play,
  Plus,
  ShieldCheck,
  Sliders,
  Sparkles,
  Store,
  Upload,
  Users,
  Webhook,
  WifiOff,
  Workflow,
  Zap,
} from "lucide-react";
import { Button } from "../../components/ui/Primitives";
import { FadeIn } from "../../components/ui/Motion";
import { FieldRenderer, FormFieldSchema } from "../../components/forms/FieldRenderer";

const INITIAL_DEMO_FIELDS: FormFieldSchema[] = [
  { key: "full_name", type: "short_text", label: "Full Name", placeholder: "Aarav Sharma", required: true },
  { key: "work_email", type: "email", label: "Work Email", placeholder: "aarav@studio.co", required: true },
  { key: "resume_doc", type: "document_upload", label: "Resume / Proposal (PDF or DOCX)", allowed_types: ".pdf,.docx", max_size_mb: 5 },
  { key: "satisfaction", type: "star_rating", label: "Experience Rating", max: 5 },
];

const DEMO_TABLE_ROWS = [
  { id: "REC-104", name: "Meera Nair", team: "Product Design", score: "5 / 5", status: "Approved", file: "portfolio.pdf" },
  { id: "REC-103", name: "Rohan Kulkarni", team: "Engineering", score: "4 / 5", status: "In Review", file: "architecture.pdf" },
  { id: "REC-102", name: "Elena Vance", team: "Operations", score: "5 / 5", status: "Approved", file: "vendor-kit.docx" },
  { id: "REC-101", name: "Kenji Sato", team: "Security", score: "5 / 5", status: "Completed", file: "audit-brief.pdf" },
];

const ECOSYSTEM_MODULES = [
  { name: "Anvaya Studio", desc: "Visual 72-field form, survey, quiz, and intake builder.", icon: FileText },
  { name: "Anvaya Intelligence", desc: "Generate schemas, conditional logic, and insights with AI.", icon: Sparkles },
  { name: "Anvaya Data Studio", desc: "Turn form submissions into relational tables and views.", icon: Database },
  { name: "Anvaya Flow", desc: "Visual workflow automation with approvals and webhooks.", icon: Workflow },
  { name: "Anvaya Insights", desc: "Live completion funnels, drop-off, and response analytics.", icon: BarChart3 },
  { name: "Anvaya Network", desc: "Visual dependency graph linking forms, tables, and flows.", icon: Network },
  { name: "Simulation Lab", desc: "Test branches and edge cases with a Form Digital Twin.", icon: FlaskConical },
  { name: "Anvaya Versions", desc: "Git-inspired branches, visual diffs, and instant rollbacks.", icon: GitBranch },
  { name: "Anvaya Applications", desc: "Compose internal portals from forms and live tables.", icon: AppWindow },
  { name: "Anvaya Agents", desc: "Configurable AI assistants grounded in workspace records.", icon: Bot },
  { name: "Anvaya Documents", desc: "Generate branded PDFs, certificates, and invoices from data.", icon: FileSpreadsheet },
  { name: "Anvaya Voice", desc: "Hands-free voice-assisted intake and audio uploads.", icon: Mic },
  { name: "Anvaya Connect", desc: "Signed webhooks, REST APIs, and external integrations.", icon: Webhook },
  { name: "Anvaya Experiments", desc: "Run A/B tests on form copy and layouts to lift conversion.", icon: Sliders },
  { name: "Blueprints", desc: "One-click multi-module business starter kits.", icon: Package },
  { name: "Marketplace", desc: "Curated templates for forms, workflows, and themes.", icon: Store },
  { name: "Developer Console", desc: "Scoped API tokens, delivery logs, and OpenAPI docs.", icon: Code2 },
  { name: "Teams & Agency", desc: "Multi-workspace RBAC and client portal management.", icon: Users },
  { name: "Custom Domains", desc: "Publish forms under your own branded domain.", icon: Globe },
  { name: "Privacy Center", desc: "Retention policies, consent controls, and audit trails.", icon: ShieldCheck },
];

const FAQS = [
  {
    q: "How is Anvaya different from traditional form builders?",
    a: "Traditional form tools stop at collecting answers into a flat spreadsheet. Anvaya unifies a 72-field visual studio, relational Data Studio, visual workflow automation, Git-style versioning, and pre-launch Digital Twin simulation in one workspace.",
  },
  {
    q: "How are uploaded files and documents secured?",
    a: "Every file uploaded through a published form is validated by MIME type, extension allowlist, file size limit, and workspace storage quota. Files are stored privately and can only be downloaded by authorized workspace members—never exposed via public URLs.",
  },
  {
    q: "Can I test complex conditional logic before publishing a form?",
    a: "Yes. Anvaya Simulation Lab runs synthetic positive and negative test cases against your form schema, formulas, and conditional rules, flagging broken references or conflicts before a single respondent sees it.",
  },
  {
    q: "Do I need an AI provider account to use Anvaya?",
    a: "No. Core form creation, Data Studio, Flow Studio, Simulation Lab, and deterministic form generation work out of the box. You can optionally configure your own AI provider credentials (encrypted at rest) for advanced LLM workflows.",
  },
  {
    q: "Does Anvaya support offline submissions and multi-language forms?",
    a: "Yes. Published forms support offline queueing with idempotent sync when connectivity returns, plus localized interfaces and RTL support.",
  },
];

const API_SNIPPETS: Record<string, string> = {
  curl: `curl -X GET "/api/v1/forms/" \\
  -H "Authorization: Bearer <WORKSPACE_TOKEN>" \\
  -H "X-Workspace-ID: <WORKSPACE_ID>"`,
  typescript: `const res = await fetch("/api/v1/forms/", {
  headers: {
    Authorization: "Bearer <WORKSPACE_TOKEN>",
    "X-Workspace-ID": "<WORKSPACE_ID>",
  },
});
const forms = await res.json();`,
  python: `import requests

resp = requests.get(
    "/api/v1/forms/",
    headers={
        "Authorization": "Bearer <WORKSPACE_TOKEN>",
        "X-Workspace-ID": "<WORKSPACE_ID>",
    },
)
print(resp.json())`,
};

export const LandingPage: React.FC = () => {
  const [demoTab, setDemoTab] = useState<"builder" | "ai" | "logic" | "data" | "flow" | "sim">("builder");
  const [demoFields, setDemoFields] = useState<FormFieldSchema[]>(INITIAL_DEMO_FIELDS);
  const [demoAnswers, setDemoAnswers] = useState<Record<string, any>>({ satisfaction: 5 });

  const [aiPrompt, setAiPrompt] = useState("Client onboarding form with NDA document upload, budget slider, and signature");
  const [aiOutput, setAiOutput] = useState<Array<{ label: string; type: string; required?: boolean }>>([
    { label: "Company Name", type: "short_text", required: true },
    { label: "Primary Contact Email", type: "email", required: true },
    { label: "Signed NDA Document", type: "document_upload", required: true },
    { label: "Estimated Monthly Budget", type: "slider" },
    { label: "Authorized Signature", type: "signature", required: true },
  ]);

  const [logicRole, setLogicRole] = useState("Enterprise");
  const [logicNeedFile, setLogicNeedFile] = useState(true);
  const [tableSearch, setTableSearch] = useState("");
  const [flowStep, setFlowStep] = useState<number>(-1);
  const [simRun, setSimRun] = useState({ count: 50, health: 98, coverage: 100, passed: 49, flagged: 1, ran: false });
  const [apiLang, setApiLang] = useState<"curl" | "typescript" | "python">("typescript");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const runFlowDemo = () => {
    setFlowStep(0);
    setTimeout(() => setFlowStep(1), 450);
    setTimeout(() => setFlowStep(2), 900);
    setTimeout(() => setFlowStep(3), 1350);
  };

  const generateDemoAI = (promptText: string) => {
    setAiPrompt(promptText);
    const lower = promptText.toLowerCase();
    const generated: Array<{ label: string; type: string; required?: boolean }> = [
      { label: "Full Name", type: "short_text", required: true },
      { label: "Email Address", type: "email", required: true },
    ];
    if (lower.includes("resume") || lower.includes("nda") || lower.includes("document") || lower.includes("upload")) {
      generated.push({ label: "Supporting Document Upload", type: "document_upload", required: true });
    }
    if (lower.includes("budget") || lower.includes("slider") || lower.includes("rating")) {
      generated.push({ label: "Score / Budget Range", type: "slider" });
    }
    if (lower.includes("signature") || lower.includes("consent")) {
      generated.push({ label: "Electronic Signature", type: "signature", required: true });
    }
    if (lower.includes("quiz") || lower.includes("assessment")) {
      generated.push({ label: "Scored Knowledge Question", type: "quiz_question", required: true });
    }
    if (generated.length < 4) {
      generated.push({ label: "Project Details", type: "long_text" });
      generated.push({ label: "Preferred Start Date", type: "date" });
    }
    setAiOutput(generated);
  };

  const addQuickDemoField = (type: string, label: string) => {
    const key = `${type}_${demoFields.length + 1}`;
    setDemoFields((prev) => [...prev, { key, type, label, options: ["Option A", "Option B", "Option C"] }]);
  };

  const filteredRows = DEMO_TABLE_ROWS.filter(
    (r) =>
      r.name.toLowerCase().includes(tableSearch.toLowerCase()) ||
      r.team.toLowerCase().includes(tableSearch.toLowerCase()) ||
      r.status.toLowerCase().includes(tableSearch.toLowerCase())
  );

  return (
    <div className="overflow-x-clip">
      {/* 1. ANIMATED HERO SECTION */}
      <section className="relative pt-16 pb-20 sm:pt-24 sm:pb-28 bg-grid-subtle border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-3xl mx-auto text-center">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-medium mb-6"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Anvaya अन्वय · Intelligent Forms, Data Studio & Workflow Automation</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.05 }}
              className="text-4xl sm:text-6xl font-semibold tracking-tight text-zinc-950 dark:text-white leading-[1.08]"
            >
              Beyond Forms.{" "}
              <span className="text-indigo-600 dark:text-indigo-400">Beyond Data.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1 }}
              className="mt-6 text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl mx-auto"
            >
              Build 72-field interactive forms with secure file uploads, sync submissions into relational Data Studio tables, automate approvals visually, and test every logic branch before launch.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.15 }}
              className="mt-8 flex flex-wrap items-center justify-center gap-3"
            >
              <Link to="/register">
                <Button size="lg">
                  Get Started Free <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <a href="#demo">
                <Button variant="secondary" size="lg">
                  <Play className="w-4 h-4" /> Try Interactive Demo
                </Button>
              </a>
            </motion.div>
          </div>

          {/* Interactive Hero Architecture Preview */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.22 }}
            className="mt-14 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-xl overflow-hidden"
          >
            <div className="h-10 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                <span className="ml-3 text-[11px] font-mono text-zinc-500">anvaya.studio / vendor-onboarding</span>
              </div>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300">
                Sample Workspace Preview
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-zinc-800">
              <div className="lg:col-span-5 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    <FileText className="w-3.5 h-3.5" /> 1. Visual Form Studio
                  </span>
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">● Published v2.4</span>
                </div>
                <div className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 bg-zinc-50/50 dark:bg-zinc-900/30">
                  <div>
                    <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Vendor Name *</div>
                    <div className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-800 dark:text-zinc-200">
                      Kaveri Precision Robotics Pvt Ltd
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Compliance Certificate (PDF)</div>
                    <div className="px-3 py-2.5 rounded-lg border border-dashed border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 font-medium">
                        <Upload className="w-3.5 h-3.5" /> iso-27001-cert.pdf
                      </span>
                      <span className="text-[11px] text-emerald-600 font-medium">Private · 1.2 MB</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-4 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <Database className="w-3.5 h-3.5" /> 2. Relational Data Studio
                  </span>
                  <span className="text-[11px] text-zinc-400">Auto-synced</span>
                </div>
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden text-xs">
                  <div className="grid grid-cols-3 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 font-medium text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                    <span>Vendor</span>
                    <span>Doc</span>
                    <span>Status</span>
                  </div>
                  {[
                    { v: "Kaveri Robotics", d: "PDF", s: "Verified" },
                    { v: "Deccan Cloud", d: "DOCX", s: "In Review" },
                    { v: "Narmada Labs", d: "PDF", s: "Verified" },
                  ].map((row) => (
                    <div key={row.v} className="grid grid-cols-3 px-3 py-2 border-b last:border-b-0 border-zinc-100 dark:border-zinc-800/70 items-center">
                      <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">{row.v}</span>
                      <span className="font-mono text-[11px] text-zinc-500">{row.d}</span>
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">{row.s}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-3 p-6 space-y-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                  <Workflow className="w-3.5 h-3.5" /> 3. Flow Automation
                </span>
                <div className="space-y-2">
                  {[
                    { label: "Trigger: Form Submitted", tone: "border-indigo-200 dark:border-indigo-900/60" },
                    { label: "Validate Private File", tone: "border-zinc-200 dark:border-zinc-800" },
                    { label: "Create Table Record", tone: "border-emerald-200 dark:border-emerald-900/60" },
                    { label: "Route Approval Task", tone: "border-amber-200 dark:border-amber-900/60" },
                  ].map((node) => (
                    <div key={node.label} className={`px-3 py-2 rounded-lg border ${node.tone} bg-white dark:bg-zinc-900 flex items-center justify-between text-xs`}>
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">{node.label}</span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. INTERACTIVE PRODUCT DEMONSTRATIONS */}
      <section id="demo" className="py-20 sm:py-24 max-w-7xl mx-auto px-4 sm:px-6">
        <FadeIn>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Interactive Product Playground
              </span>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white mt-2">
                Experience Anvaya live—right here.
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 self-start md:self-auto">
              Interactive Sandbox · Sample Data
            </span>
          </div>

          <div className="flex flex-wrap gap-2 mb-6">
            {[
              { id: "builder", label: "Form Builder & Uploads", icon: FileText },
              { id: "ai", label: "AI Form Architect", icon: Sparkles },
              { id: "logic", label: "Conditional Logic", icon: Sliders },
              { id: "data", label: "Data Studio", icon: Database },
              { id: "flow", label: "Workflow Automation", icon: Workflow },
              { id: "sim", label: "Simulation Lab & Insights", icon: FlaskConical },
            ].map((t) => {
              const Icon = t.icon;
              const active = demoTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDemoTab(t.id as any)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                    active
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                      : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-indigo-400"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-sm overflow-hidden">
            {demoTab === "builder" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-zinc-800">
                <div className="lg:col-span-4 p-5 bg-zinc-50/70 dark:bg-zinc-900/40 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Click to add field</div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { type: "file_upload", label: "File Upload" },
                      { type: "signature", label: "Signature Pad" },
                      { type: "nps", label: "NPS (0–10)" },
                      { type: "slider", label: "Range Slider" },
                      { type: "date_range", label: "Date Range" },
                      { type: "ranking", label: "Ranking" },
                    ].map((item) => (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => addQuickDemoField(item.type, item.label)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-indigo-400 transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-indigo-500" />
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-zinc-500 pt-2">
                    Try dragging a file into the Document Upload box or clicking stars in the live preview on the right.
                  </p>
                </div>
                <div className="lg:col-span-8 p-6 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
                    <div>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-white">Live Interactive Form Preview</div>
                      <div className="text-xs text-zinc-500">Sample form · {demoFields.length} fields</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDemoFields(INITIAL_DEMO_FIELDS);
                        setDemoAnswers({ satisfaction: 5 });
                      }}
                      className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Reset sample
                    </button>
                  </div>
                  <div className="space-y-4 max-w-xl">
                    {demoFields.map((f) => (
                      <FieldRenderer
                        key={f.key}
                        field={f}
                        value={demoAnswers[f.key]}
                        onChange={(v) => setDemoAnswers((prev) => ({ ...prev, [f.key]: v }))}
                        mode="preview"
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {demoTab === "ai" && (
              <div id="ai-architect" className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 space-y-3">
                  <div className="text-sm font-semibold text-zinc-900 dark:text-white">Describe the form you need</div>
                  <textarea
                    rows={3}
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3 text-sm focus:outline-none focus:border-indigo-500"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Hiring application with resume upload and signature",
                      "Customer NPS survey with rating slider",
                      "Security compliance quiz with scored questions",
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => generateDemoAI(preset)}
                        className="text-[11px] px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <Button size="sm" onClick={() => generateDemoAI(aiPrompt)}>
                    <Sparkles className="w-3.5 h-3.5" /> Generate Sample Schema
                  </Button>
                </div>
                <div className="lg:col-span-7 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 bg-zinc-50/50 dark:bg-zinc-900/40 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-zinc-500">
                    <span className="font-semibold text-zinc-900 dark:text-white">Generated Form Fields (Sample)</span>
                    <span>{aiOutput.length} fields</span>
                  </div>
                  {aiOutput.map((f, i) => (
                    <div key={`${f.label}-${i}`} className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs">
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">
                        {f.label} {f.required && <span className="text-rose-500">*</span>}
                      </span>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300">
                        {f.type}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {demoTab === "logic" && (
              <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 space-y-3">
                  <div className="text-sm font-semibold text-zinc-900 dark:text-white">Active Conditional Rule (Sample)</div>
                  <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs space-y-2 font-mono">
                    <div><span className="text-indigo-600 font-semibold">IF</span> plan_tier == "Enterprise"</div>
                    <div><span className="text-emerald-600 font-semibold">THEN SHOW</span> security_questionnaire</div>
                    <div><span className="text-emerald-600 font-semibold">AND REQUIRE</span> nda_document</div>
                  </div>
                </div>
                <div className="lg:col-span-7 space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block mb-2">
                      Select Plan Tier (triggers rule live)
                    </label>
                    <div className="flex gap-2">
                      {["Starter", "Pro", "Enterprise"].map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => setLogicRole(tier)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-medium border cursor-pointer ${
                            logicRole === tier
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
                          }`}
                        >
                          {tier}
                        </button>
                      ))}
                    </div>
                  </div>
                  {logicRole === "Enterprise" ? (
                    <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-2">
                      <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                        Dynamically Revealed: Enterprise Security & NDA Upload
                      </div>
                      <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                        <input
                          type="checkbox"
                          checked={logicNeedFile}
                          onChange={(e) => setLogicNeedFile(e.target.checked)}
                          className="accent-indigo-600"
                        />
                        Require SOC 2 / ISO document attachment
                      </label>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-xs text-zinc-500">
                      Enterprise compliance fields are automatically hidden for {logicRole} respondents.
                    </div>
                  )}
                </div>
              </div>
            )}

            {demoTab === "data" && (
              <div id="data-studio" className="p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-white">Anvaya Data Studio — Sample Records</div>
                    <div className="text-xs text-zinc-500">Relational grid view with linked file attachments</div>
                  </div>
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Filter sample records..."
                    className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs w-full sm:w-60"
                  />
                </div>
                <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                      <tr>
                        <th className="p-3 font-medium">Record ID</th>
                        <th className="p-3 font-medium">Respondent</th>
                        <th className="p-3 font-medium">Department</th>
                        <th className="p-3 font-medium">Rating</th>
                        <th className="p-3 font-medium">Attachment</th>
                        <th className="p-3 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                      {filteredRows.map((row) => (
                        <tr key={row.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                          <td className="p-3 font-mono text-zinc-500">{row.id}</td>
                          <td className="p-3 font-medium text-zinc-900 dark:text-white">{row.name}</td>
                          <td className="p-3 text-zinc-600 dark:text-zinc-300">{row.team}</td>
                          <td className="p-3 font-medium text-amber-600 dark:text-amber-400">{row.score}</td>
                          <td className="p-3 font-mono text-indigo-600 dark:text-indigo-400">{row.file}</td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-medium">
                              {row.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {demoTab === "flow" && (
              <div id="workflows" className="p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-white">Visual Workflow Automation (Sample)</div>
                    <div className="text-xs text-zinc-500">Run a dry-run execution to watch each step complete</div>
                  </div>
                  <Button size="sm" onClick={runFlowDemo}>
                    <Play className="w-3.5 h-3.5" /> Run Sample Dry-Run
                  </Button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  {[
                    { title: "1. Form Trigger", desc: "On submission with PDF" },
                    { title: "2. Branch Condition", desc: "Budget >= 50,000" },
                    { title: "3. Data Studio Sync", desc: "Insert into Deals table" },
                    { title: "4. Approval & Webhook", desc: "Notify reviewer securely" },
                  ].map((step, i) => {
                    const done = flowStep >= i;
                    return (
                      <div
                        key={step.title}
                        className={`p-4 rounded-xl border transition-all ${
                          done
                            ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20"
                            : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-white">{step.title}</span>
                          {done && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                        </div>
                        <div className="text-xs text-zinc-500">{step.desc}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {demoTab === "sim" && (
              <div id="digital-twin" className="p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-white">Anvaya Simulation Lab — Form Digital Twin (Sample)</div>
                    <div className="text-xs text-zinc-500">Stress-test required fields, formulas, and conditional branches before publishing</div>
                  </div>
                  <Button
                    size="sm"
                    onClick={() =>
                      setSimRun({ count: 50, health: 100, coverage: 100, passed: 50, flagged: 0, ran: true })
                    }
                  >
                    <FlaskConical className="w-3.5 h-3.5" /> Run 50-Case Simulation
                  </Button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: "Health Score", value: `${simRun.health} / 100` },
                    { label: "Branch Coverage", value: `${simRun.coverage}%` },
                    { label: "Passed Cases", value: `${simRun.passed} / ${simRun.count}` },
                    { label: "Logic Conflicts", value: String(simRun.flagged) },
                  ].map((m) => (
                    <div key={m.label} className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40">
                      <div className="text-xs text-zinc-500">{m.label}</div>
                      <div className="text-xl font-semibold text-zinc-950 dark:text-white mt-1">{m.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </FadeIn>
      </section>

      {/* 3. FEATURE BENTO GRID */}
      <section className="py-20 bg-zinc-50/70 dark:bg-zinc-900/30 border-y border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <FadeIn>
            <div className="max-w-2xl mb-12">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Engineered for Depth
              </span>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white mt-2">
                Everything a modern data & workflow team needs.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
              <div className="md:col-span-3 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 space-y-2">
                <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </div>
                <h3 className="text-base font-semibold text-zinc-950 dark:text-white">72 Native Field & Content Types</h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  From drag-and-drop document uploads, signatures, and matrices to formulas, rankings, repeating groups, and scored quizzes.
                </p>
              </div>

              <div className="md:col-span-3 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 space-y-2">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <h3 className="text-base font-semibold text-zinc-950 dark:text-white">Private File Storage & Authorized Downloads</h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Enforce MIME rules, max file size, and workspace quotas automatically. Uploaded files stay private and download only for authorized workspace members.
                </p>
              </div>

              <div className="md:col-span-2 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 space-y-2">
                <GitBranch className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Git-Inspired Versioning</h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Snapshot schemas, compare field diffs across versions, and roll back published changes safely.
                </p>
              </div>

              <div className="md:col-span-2 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 space-y-2">
                <WifiOff className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">Offline-First & Save-and-Resume</h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Respondents never lose progress. Drafts auto-save locally and queue cleanly for idempotent sync.
                </p>
              </div>

              <div className="md:col-span-2 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 space-y-2">
                <Zap className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">12 Experience Modes</h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Switch seamlessly between Traditional, Conversational, Multi-Step, Survey, Quiz, Booking, and Kiosk modes.
                </p>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* 4. COMPLETE 20-MODULE ECOSYSTEM */}
      <section id="ecosystem" className="py-20 max-w-7xl mx-auto px-4 sm:px-6">
        <FadeIn>
          <div className="max-w-2xl mb-12">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Complete Product Ecosystem
            </span>
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white mt-2">
              20 connected modules in one unified platform.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {ECOSYSTEM_MODULES.map((m) => {
              const Icon = m.icon;
              return (
                <div
                  key={m.name}
                  className="p-4 rounded-xl border border-zinc-200/90 dark:border-zinc-800/90 bg-white dark:bg-zinc-950 hover:border-indigo-300 dark:hover:border-indigo-700 transition"
                >
                  <div className="flex items-center gap-2.5 mb-2">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">{m.name}</h3>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{m.desc}</p>
                </div>
              );
            })}
          </div>
        </FadeIn>
      </section>

      {/* 5. INDUSTRY SOLUTIONS & INTEGRATIONS */}
      <section id="solutions" className="py-20 bg-zinc-50/70 dark:bg-zinc-900/30 border-y border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-16">
          <FadeIn>
            <div className="max-w-2xl mb-10">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Built for Every Team
              </span>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white mt-2">
                Adaptable across industries and workflows.
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { title: "Product & Engineering", desc: "Capture bug reports with screenshots, route triage flows, and run beta feedback experiments.", icon: Code2 },
                { title: "HR & Recruitment", desc: "Collect resumes securely, score technical quizzes, and manage candidate pipelines in Data Studio.", icon: Users },
                { title: "Operations & Approvals", desc: "Automate purchase orders, vendor onboarding, and multi-step approval gates.", icon: Briefcase },
                { title: "Agencies & Consultancies", desc: "Run isolated client workspaces, custom domains, and automated PDF deliverables.", icon: Building2 },
                { title: "Education & Training", desc: "Build timed assessments, auto-graded quizzes, and student registration portals.", icon: GraduationCap },
                { title: "Healthcare & Clinics", desc: "Consent-first intake forms with strict data retention policies and private document uploads.", icon: HeartPulse },
              ].map((sol) => {
                const Icon = sol.icon;
                return (
                  <div key={sol.title} className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 space-y-2.5">
                    <Icon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">{sol.title}</h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{sol.desc}</p>
                  </div>
                );
              })}
            </div>
          </FadeIn>

          <FadeIn>
            <div id="integrations" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-5 space-y-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Developer-First API & Webhooks
                </span>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                  Clean REST APIs, signed webhooks, and OpenAPI docs.
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Create scoped workspace tokens, subscribe to real-time form submission events with HMAC-signed webhooks, and inspect full delivery logs.
                </p>
                <div className="flex items-center gap-3 pt-1">
                  <Link to="/docs">
                    <Button variant="secondary" size="sm">Explore API Docs</Button>
                  </Link>
                  <Link to="/templates">
                    <Button variant="ghost" size="sm">Browse Templates</Button>
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-100 overflow-hidden shadow-lg">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-800 bg-zinc-900/70">
                  <div className="flex items-center gap-1.5">
                    {(["typescript", "python", "curl"] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setApiLang(lang)}
                        className={`px-2.5 py-1 rounded-md text-xs font-mono cursor-pointer transition ${
                          apiLang === lang ? "bg-indigo-600 text-white" : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] font-mono text-zinc-400">REST API v1</span>
                </div>
                <pre className="p-5 text-xs font-mono leading-relaxed overflow-x-auto text-indigo-100">
                  <code>{API_SNIPPETS[apiLang]}</code>
                </pre>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* 6. PRICING COMPARISON */}
      <section className="py-20 max-w-7xl mx-auto px-4 sm:px-6">
        <FadeIn>
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Transparent Pricing
            </span>
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white mt-2">
              Start free. Scale as your team grows.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                name: "Free",
                price: "₹0",
                period: "/month",
                desc: "For individuals, prototypes, and personal projects.",
                features: ["Up to 5 active forms", "All 72 field types", "100 responses / month", "Private file uploads", "Data Studio & Simulation Lab"],
                cta: "Start Free",
                highlight: false,
              },
              {
                name: "Pro",
                price: "₹1,499",
                period: "/month",
                desc: "For growing teams automating workflows and analytics.",
                features: ["Unlimited forms & versions", "10,000 responses / month", "Visual Flow Studio & Webhooks", "Custom branding & PDF generation", "A/B Experiments & AI Architect"],
                cta: "Get Started",
                highlight: true,
              },
              {
                name: "Business",
                price: "₹4,999",
                period: "/month",
                desc: "For agencies and organizations needing governance.",
                features: ["Multi-workspace RBAC & audit logs", "100,000 responses / month", "Custom domains & white-label", "Dedicated retention & privacy rules", "Priority support & SLA"],
                cta: "Contact & Start",
                highlight: false,
              },
            ].map((plan) => (
              <div
                key={plan.name}
                className={`p-6 rounded-2xl border flex flex-col justify-between ${
                  plan.highlight
                    ? "border-indigo-600 ring-1 ring-indigo-600 bg-white dark:bg-zinc-950 shadow-md"
                    : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-zinc-950 dark:text-white">{plan.name}</h3>
                    {plan.highlight && (
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300">
                        Most Popular
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-semibold text-zinc-950 dark:text-white">{plan.price}</span>
                    <span className="text-xs text-zinc-500">{plan.period}</span>
                  </div>
                  <p className="text-xs text-zinc-500 mt-2">{plan.desc}</p>
                  <ul className="mt-6 space-y-2.5 text-xs text-zinc-700 dark:text-zinc-300">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link to="/register" className="mt-8 block">
                  <Button variant={plan.highlight ? "primary" : "secondary"} className="w-full">
                    {plan.cta}
                  </Button>
                </Link>
              </div>
            ))}
          </div>
        </FadeIn>
      </section>

      {/* 7. FAQ ACCORDION */}
      <section className="py-20 bg-zinc-50/70 dark:bg-zinc-900/30 border-y border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <FadeIn>
            <div className="text-center mb-10">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                Frequently asked questions
              </h2>
            </div>
            <div className="space-y-2.5">
              {FAQS.map((item, idx) => {
                const open = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-zinc-950 dark:text-white cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
                    </button>
                    {open && (
                      <div className="px-5 pb-4 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </FadeIn>
        </div>
      </section>

      {/* 8. FINAL CTA */}
      <section className="py-20 max-w-5xl mx-auto px-4 sm:px-6 text-center">
        <FadeIn>
          <div className="rounded-3xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 px-6 py-14 sm:px-12">
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white">
              Ready to build beyond forms?
            </h2>
            <p className="mt-3 text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-xl mx-auto">
              Create your free Anvaya workspace in seconds and launch your first intelligent form, table, and automated workflow today.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link to="/register">
                <Button size="lg">
                  Create Free Workspace <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/pricing">
                <Button variant="secondary" size="lg">View Full Pricing</Button>
              </Link>
            </div>
          </div>
        </FadeIn>
      </section>
    </div>
  );
};
