import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AppWindow,
  ArrowRight,
  BarChart3,
  Beaker,
  Bot,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Cpu,
  CreditCard,
  Database,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  FolderOpen,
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
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Store,
  Terminal,
  Upload,
  Users,
  Wand2,
  Workflow,
  Zap,
} from "lucide-react";
import { Button } from "../../components/ui/Primitives";
import { FadeIn } from "../../components/ui/Motion";
import { FieldRenderer, type FormFieldSchema } from "../../components/forms/FieldRenderer";

/* -------------------------------------------------------------------------- */
/*  Data & Constants                                                          */
/* -------------------------------------------------------------------------- */

const HERO_STATS = [
  { value: "72", label: "Canonical Field Types" },
  { value: "20", label: "Integrated Modules" },
  { value: "6", label: "Native Upload Engines" },
  { value: "< 50ms", label: "Live Schema Validation" },
];

const MARQUEE_ITEMS = [
  "72 Canonical Field Types",
  "AI Form Architect",
  "Relational Data Studio",
  "Visual Flow Automation",
  "Digital Twin Simulation Lab",
  "Git-Style Form Versioning",
  "Voice-First Intake",
  "Dynamic PDF Generation",
  "Conditional Logic Engine",
  "Multi-Tenant RBAC",
  "Custom Domains & White-Label",
  "REST API & Signed Webhooks",
];

const SHOWCASE_STAGES = [
  {
    id: "studio",
    label: "Anvaya Studio",
    badge: "01 · Design & Logic",
    headline: "72-field visual studio with per-field design tokens",
    accent: "from-indigo-500 to-violet-500",
  },
  {
    id: "data",
    label: "Data Studio",
    badge: "02 · Relational Tables",
    headline: "Every submission syncs into live relational grids",
    accent: "from-cyan-500 to-indigo-500",
  },
  {
    id: "flow",
    label: "Flow Automation",
    badge: "03 · Zero-Code Flows",
    headline: "Trigger AI scoring, PDFs, Slack & webhooks instantly",
    accent: "from-violet-500 to-fuchsia-500",
  },
] as const;

const PLAYGROUND_FIELDS: FormFieldSchema[] = [
  {
    key: "full_name",
    type: "short_text",
    label: "Applicant Full Name",
    placeholder: "Aarav Sharma",
    required: true,
  },
  {
    key: "experience_rating",
    type: "star_rating",
    label: "Platform Readiness Score",
    max: 5,
  },
  {
    key: "budget_estimate",
    type: "currency",
    label: "Estimated Project Budget",
    currency: "INR",
    placeholder: "25000",
  },
  {
    key: "brief_doc",
    type: "document_upload",
    label: "Attach Project Brief (PDF / DOCX)",
    max_size_mb: 10,
  },
];

const AI_PRESETS: Record<string, { title: string; fields: { label: string; type: string; required?: boolean }[] }> = {
  "SaaS Enterprise Onboarding": {
    title: "Enterprise Customer Onboarding",
    fields: [
      { label: "Organization Legal Name", type: "short_text", required: true },
      { label: "Primary Technical Contact", type: "email", required: true },
      { label: "Target Go-Live Window", type: "date_range", required: true },
      { label: "Security & DPA Signed PDF", type: "document_upload", required: true },
      { label: "Expected Monthly Active Seats", type: "number" },
      { label: "SSO Identity Provider", type: "single_choice" },
    ],
  },
  "Clinical Patient Intake": {
    title: "Consent-First Patient Intake",
    fields: [
      { label: "Patient Full Name", type: "short_text", required: true },
      { label: "Date of Birth", type: "date", required: true },
      { label: "Symptom Severity Scale", type: "opinion_scale", required: true },
      { label: "Insurance Card Scan", type: "image_upload" },
      { label: "HIPAA Consent & Signature", type: "signature", required: true },
    ],
  },
  "Vendor Procurement RFP": {
    title: "Vendor Procurement & Compliance",
    fields: [
      { label: "Vendor Company & Tax ID", type: "masked_code", required: true },
      { label: "Annual Contract Quote", type: "currency", required: true },
      { label: "Deliverables Matrix", type: "repeating_group", required: true },
      { label: "SOC 2 / ISO Certificate", type: "file_upload", required: true },
      { label: "Terms & SLA Acceptance", type: "terms_acceptance", required: true },
    ],
  },
};

const DATA_STUDIO_ROWS = [
  { id: "REC-401", org: "Apex Robotics", owner: "Meera Nair", score: 94, amount: "₹28,400", status: "Approved" },
  { id: "REC-402", org: "Vanguard Bio", owner: "Liam Chen", score: 88, amount: "₹42,000", status: "In Review" },
  { id: "REC-403", org: "Kiteworks Studio", owner: "Rohan Verma", score: 76, amount: "₹14,500", status: "New" },
  { id: "REC-404", org: "Solstice Energy", owner: "Elena Rostova", score: 97, amount: "₹64,000", status: "Approved" },
];

const ECOSYSTEM_MODULES = [
  { name: "Anvaya Studio", cat: "Core", desc: "72-field visual form & survey engine with per-field design tokens.", icon: FileText, grad: "from-indigo-500 to-blue-600" },
  { name: "AI Intelligence", cat: "Core", desc: "Prompt-to-form architect, smart summaries & sentiment analysis.", icon: Sparkles, grad: "from-violet-500 to-purple-600" },
  { name: "Voice Forms", cat: "Core", desc: "Hands-free conversational voice intake with auto-transcription.", icon: Mic, grad: "from-cyan-500 to-teal-600" },
  { name: "Data Studio", cat: "Core", desc: "Relational spreadsheets, views, lookups & real-time formulas.", icon: Database, grad: "from-blue-500 to-indigo-600" },
  { name: "Flow Studio", cat: "Core", desc: "Visual trigger-condition-action workflow orchestration.", icon: Workflow, grad: "from-fuchsia-500 to-pink-600" },
  { name: "Insights & BI", cat: "Core", desc: "Drop-off funnels, field timing heatmaps & conversion analytics.", icon: BarChart3, grad: "from-emerald-500 to-teal-600" },
  { name: "Anvaya Network", cat: "Ecosystem", desc: "Cross-workspace shared schemas & collaborative templates.", icon: Network, grad: "from-indigo-500 to-cyan-500" },
  { name: "Simulation Lab", cat: "Ecosystem", desc: "Digital Twin synthetic respondents to stress-test forms pre-launch.", icon: FlaskConical, grad: "from-amber-500 to-orange-600" },
  { name: "Versions", cat: "Ecosystem", desc: "Git-style branches, visual schema diffs & 1-click rollbacks.", icon: GitBranch, grad: "from-slate-600 to-zinc-800" },
  { name: "Experiments", cat: "Ecosystem", desc: "Built-in A/B testing for layouts, copy & completion lift.", icon: Beaker, grad: "from-rose-500 to-pink-600" },
  { name: "Applications", cat: "Ecosystem", desc: "Turn forms + tables into internal portals & client apps.", icon: AppWindow, grad: "from-sky-500 to-blue-600" },
  { name: "Blueprints", cat: "Ecosystem", desc: "Packaged end-to-end form + table + flow bundles.", icon: Package, grad: "from-violet-500 to-indigo-600" },
  { name: "AI Agents", cat: "Ecosystem", desc: "Autonomous workspace assistants grounded in your table records.", icon: Bot, grad: "from-purple-500 to-fuchsia-600" },
  { name: "Documents & PDF", cat: "Ecosystem", desc: "Generate branded contracts, receipts & PDFs from submissions.", icon: FileSpreadsheet, grad: "from-emerald-500 to-green-600" },
  { name: "File Manager", cat: "Ecosystem", desc: "Centralized secure vault for all 6 uploaded media & doc types.", icon: FolderOpen, grad: "from-amber-500 to-yellow-600" },
  { name: "Marketplace", cat: "Ecosystem", desc: "Discover & install community templates, themes & connectors.", icon: Store, grad: "from-pink-500 to-rose-600" },
  { name: "Developer Console", cat: "Workspace", desc: "REST API keys, signed webhooks, SDKs & delivery logs.", icon: Code2, grad: "from-zinc-700 to-slate-900" },
  { name: "Teams & Orgs", cat: "Workspace", desc: "Multi-workspace RBAC, invites & granular role permissions.", icon: Users, grad: "from-blue-600 to-cyan-600" },
  { name: "Agency Console", cat: "Workspace", desc: "Manage client sub-workspaces with custom white-label branding.", icon: Building2, grad: "from-indigo-600 to-violet-600" },
  { name: "Privacy & Domains", cat: "Workspace", desc: "Custom CNAME domains, retention policies, 2FA & audit trails.", icon: ShieldCheck, grad: "from-teal-500 to-emerald-600" },
];

const SOLUTIONS = [
  {
    id: "product",
    label: "Product & Engineering",
    icon: Code2,
    title: "Turn bug reports & beta feedback into structured sprints",
    desc: "Capture logs, screen recordings, severity ratings, and environment metadata directly into relational triage tables with automated webhook dispatch.",
    bullets: ["Auto-attach screenshots, video & JSON logs", "Route P0 bugs straight to engineering flows", "Track feature request votes in Data Studio"],
  },
  {
    id: "ops",
    label: "Operations & RevOps",
    icon: Layers,
    title: "Replace scattered spreadsheets with governed intake pipelines",
    desc: "Standardize vendor onboarding, procurement approvals, and SLA tracking with multi-stage conditional routing and signed PDF summaries.",
    bullets: ["Formula-driven budget & quote calculations", "Multi-step approval workflows with audit logs", "Zero-copy sync to relational workspace tables"],
  },
  {
    id: "hr",
    label: "HR & Recruitment",
    icon: Users,
    title: "Run end-to-end hiring & employee onboarding in one place",
    desc: "Collect resumes, portfolio links, scored assessments, and e-signatures, then trigger automated offer letters and IT provisioning flows.",
    bullets: ["Native PDF/DOCX resume uploads & previews", "Auto-scored technical screening quizzes", "Instant candidate pipeline views"],
  },
  {
    id: "agencies",
    label: "Agencies & Studios",
    icon: Building2,
    title: "Deliver white-labeled client portals at scale",
    desc: "Spin up dedicated client workspaces with custom domains, tailored brand themes, creative brief forms, and automated project kickoffs.",
    bullets: ["Isolated multi-client workspace management", "Custom domains & per-form design systems", "Reusable Blueprints for instant client setup"],
  },
  {
    id: "health",
    label: "Healthcare & Clinics",
    icon: HeartPulse,
    title: "Consent-first patient intake with strict privacy controls",
    desc: "Capture medical histories, insurance scans, consent checkboxes, and digital signatures with workspace retention controls and encryption.",
    bullets: ["Explicit consent & e-signature fields", "Configurable data retention & redaction", "Mobile-ready bedside & pre-visit layouts"],
  },
  {
    id: "edu",
    label: "Education & Assessments",
    icon: GraduationCap,
    title: "Build interactive quizzes, exams & admissions portals",
    desc: "Combine timed assessments, scored questions, file submissions, and instant performance analytics in a clean distraction-free interface.",
    bullets: ["Auto-graded quiz & scored question types", "Instant cohort analytics & exportable CSVs", "Accessible multi-language & RTL support"],
  },
];

const API_SNIPPETS: Record<"curl" | "typescript" | "python", string> = {
  curl: `curl -X POST /api/v1/forms/ \\
  -H "Authorization: Bearer anv_live_98f2a1..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "Enterprise Onboarding",
    "status": "published",
    "schema": [
      { "key": "company", "type": "short_text", "required": true },
      { "key": "contract", "type": "document_upload", "max_size_mb": 20 }
    ]
  }'`,
  typescript: `const res = await fetch("/api/v1/forms/", {
  method: "POST",
  headers: {
    "Authorization": "Bearer anv_live_98f2a1...",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    title: "Enterprise Onboarding",
    status: "published",
    schema: [
      { key: "company", type: "short_text", required: true },
      { key: "contract", type: "document_upload", max_size_mb: 20 },
    ],
  }),
});
const form = await res.json();`,
  python: `import requests

resp = requests.post(
    "/api/v1/forms/",
    headers={"Authorization": "Bearer anv_live_98f2a1..."},
    json={
        "title": "Enterprise Onboarding",
        "status": "published",
        "schema": [
            {"key": "company", "type": "short_text", "required": True},
            {"key": "contract", "type": "document_upload", "max_size_mb": 20},
        ],
    },
)
print(resp.json()["slug"])`,
};

const PRICING_TIERS = [
  {
    name: "Starter",
    badge: "Free Forever",
    monthly: 0,
    annual: 0,
    desc: "Everything solo builders and early teams need to launch smart forms.",
    features: [
      "All 72 canonical field types",
      "Unlimited forms & live previews",
      "Relational Data Studio (up to 1,000 rows)",
      "Basic Flow Automation & webhooks",
      "CSV & JSON exports",
    ],
    cta: "Start Free",
    to: "/register",
    highlighted: false,
  },
  {
    name: "Pro Studio",
    badge: "Most Popular",
    monthly: 99,
    annual: 79,
    desc: "For growing teams automating intake, documents, AI insights & workflows.",
    features: [
      "Everything in Starter, unlimited rows",
      "AI Form Architect & Response Analyst",
      "Digital Twin Simulation Lab & A/B Tests",
      "Dynamic PDF generation & custom domains",
      "Git-style Versions, branches & rollbacks",
      "Priority email & webhook retries",
    ],
    cta: "Start Pro at ₹99",
    to: "/register",
    highlighted: true,
  },
  {
    name: "Enterprise",
    badge: "Best Value",
    monthly: 199,
    annual: 159,
    desc: "Dedicated governance, white-label agency controls & compliance guarantees.",
    features: [
      "Unlimited workspaces & Agency Console",
      "Granular RBAC, 2FA & full Audit Logs",
      "Custom data retention & Privacy Center",
      "Dedicated REST API rate limits & SLAs",
      "White-label branding & custom CNAMEs",
    ],
    cta: "Go Enterprise",
    to: "/pricing",
    highlighted: false,
  },
];

const FAQS = [
  {
    q: "How is Anvaya different from traditional form builders?",
    a: "Traditional form tools stop at collecting responses into a flat inbox. Anvaya unifies a 72-field visual Studio, relational Data Studio, visual Flow automation, AI Form Architect, Digital Twin testing, and Git-style versioning in one cohesive workspace.",
  },
  {
    q: "Are all 72 field types really interactive and customizable?",
    a: "Yes. Every canonical field type—from file/image/audio/video uploads and HTML5 signatures to formulas, matrices, rankings, NPS, and repeating groups—has its own schema-driven Properties & Design controls with live desktop/tablet/mobile preview.",
  },
  {
    q: "Can I test my forms before sharing them with real users?",
    a: "Yes. Anvaya's Simulation Lab runs Digital Twin synthetic personas through your form logic, conditional branches, and validation rules to predict completion time and spot drop-off friction before you publish.",
  },
  {
    q: "Can developers integrate Anvaya via REST API and webhooks?",
    a: "Absolutely. Every workspace includes a Developer Console with scoped API keys, full REST endpoints for forms, submissions, and tables, plus signed outbound webhooks with delivery logs.",
  },
];

/* -------------------------------------------------------------------------- */
/*  Component                                                                 */
/* -------------------------------------------------------------------------- */

export const LandingPage: React.FC = () => {
  // Hero 3-stage showcase
  const [stageIdx, setStageIdx] = useState(0);
  const [stagePaused, setStagePaused] = useState(false);

  // Interactive playground
  const [activeTab, setActiveTab] = useState<"studio" | "ai" | "logic" | "data" | "flow" | "sim">("studio");
  const [demoValues, setDemoValues] = useState<Record<string, any>>({
    full_name: "Aarav Sharma",
    experience_rating: 5,
    budget_estimate: 18500,
  });
  const [demoSubmitted, setDemoSubmitted] = useState(false);

  // AI Architect state
  const [aiPrompt, setAiPrompt] = useState<string>("SaaS Enterprise Onboarding");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiResult, setAiResult] = useState(AI_PRESETS["SaaS Enterprise Onboarding"]);

  // Conditional logic state
  const [logicPlan, setLogicPlan] = useState<"Starter" | "Growth" | "Enterprise">("Enterprise");
  const [logicSeats, setLogicSeats] = useState(45);

  // Data studio state
  const [dataRows, setDataRows] = useState(DATA_STUDIO_ROWS);
  const [dataFilter, setDataFilter] = useState<"All" | "Approved" | "In Review" | "New">("All");

  // Flow dry-run state
  const [flowStep, setFlowStep] = useState<number>(-1);
  const [flowRunning, setFlowRunning] = useState(false);

  // Digital Twin sim state
  const [simPersonas, setSimPersonas] = useState(250);
  const [simRunning, setSimRunning] = useState(false);
  const [simResult, setSimResult] = useState({ completion: 92.4, avgTime: "1m 18s", friction: "Low" });

  // Ecosystem filter
  const [ecoFilter, setEcoFilter] = useState<"All" | "Core" | "Ecosystem" | "Workspace">("All");

  // Solutions & API
  const [activeSolution, setActiveSolution] = useState(SOLUTIONS[0].id);
  const [apiLang, setApiLang] = useState<"curl" | "typescript" | "python">("curl");
  const [copiedApi, setCopiedApi] = useState(false);

  // Pricing & FAQ
  const [annualBilling, setAnnualBilling] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Auto-cycle hero showcase
  useEffect(() => {
    if (stagePaused) return;
    const id = setInterval(() => {
      setStageIdx((prev) => (prev + 1) % SHOWCASE_STAGES.length);
    }, 4500);
    return () => clearInterval(id);
  }, [stagePaused]);

  const filteredModules = useMemo(() => {
    if (ecoFilter === "All") return ECOSYSTEM_MODULES;
    return ECOSYSTEM_MODULES.filter((m) => m.cat === ecoFilter);
  }, [ecoFilter]);

  const currentSolution = useMemo(
    () => SOLUTIONS.find((s) => s.id === activeSolution) || SOLUTIONS[0],
    [activeSolution]
  );

  const filteredDataRows = useMemo(() => {
    if (dataFilter === "All") return dataRows;
    return dataRows.filter((r) => r.status === dataFilter);
  }, [dataRows, dataFilter]);

  const handleGenerateAi = (promptKey?: string) => {
    const key = promptKey || aiPrompt;
    setAiPrompt(key);
    setAiGenerating(true);
    setTimeout(() => {
      if (AI_PRESETS[key]) {
        setAiResult(AI_PRESETS[key]);
      } else {
        setAiResult({
          title: key.trim() || "Custom Intelligent Form",
          fields: [
            { label: "Respondent Name", type: "short_text", required: true },
            { label: "Work Email", type: "email", required: true },
            { label: "Priority & Category", type: "single_choice", required: true },
            { label: "Supporting Attachment", type: "document_upload" },
            { label: "Satisfaction Rating", type: "star_rating" },
          ],
        });
      }
      setAiGenerating(false);
    }, 480);
  };

  const runFlowDryRun = () => {
    if (flowRunning) return;
    setFlowRunning(true);
    setFlowStep(0);
    [1, 2, 3].forEach((step, idx) => {
      setTimeout(() => {
        setFlowStep(step);
        if (step === 3) setFlowRunning(false);
      }, (idx + 1) * 550);
    });
  };

  const runSimulation = () => {
    if (simRunning) return;
    setSimRunning(true);
    setTimeout(() => {
      const lift = simPersonas >= 500 ? 94.1 : simPersonas >= 250 ? 92.4 : 89.8;
      setSimResult({
        completion: lift,
        avgTime: simPersonas >= 500 ? "1m 11s" : "1m 18s",
        friction: lift > 91 ? "Optimal" : "Moderate",
      });
      setSimRunning(false);
    }, 650);
  };

  const copyApiSnippet = () => {
    navigator.clipboard?.writeText(API_SNIPPETS[apiLang]);
    setCopiedApi(true);
    setTimeout(() => setCopiedApi(false), 1800);
  };

  const cycleRowStatus = (id: string) => {
    const order = ["New", "In Review", "Approved"];
    setDataRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: order[(order.indexOf(r.status) + 1) % order.length] } : r))
    );
  };

  const activeStage = SHOWCASE_STAGES[stageIdx];

  return (
    <div className="relative overflow-x-clip">
      {/* ================================================================== */}
      {/* 1. CINEMATIC ANIMATED HERO                                         */}
      {/* ================================================================== */}
      <section className="relative pt-14 pb-20 sm:pt-20 sm:pb-28 overflow-hidden">
        {/* Animated Aurora & Grid Backdrop */}
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div
            className="absolute -top-32 left-1/2 -translate-x-1/2 w-[920px] h-[520px] rounded-full opacity-30 dark:opacity-25 blur-3xl"
            style={{
              background:
                "radial-gradient(circle at 30% 40%, #4F46E5 0%, #7C3AED 45%, #06B6D4 100%)",
              animation: "anvaya-aurora 16s ease-in-out infinite alternate",
            }}
          />
          <div
            className="absolute inset-0 opacity-[0.04] dark:opacity-[0.07]"
            style={{
              backgroundImage:
                "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
              backgroundSize: "48px 48px",
              maskImage: "radial-gradient(ellipse 75% 65% at 50% 25%, #000 40%, transparent 100%)",
              WebkitMaskImage: "radial-gradient(ellipse 75% 65% at 50% 25%, #000 40%, transparent 100%)",
            }}
          />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-4xl mx-auto text-center">
            {/* Pulsing Announcement Pill */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/50 text-xs font-semibold text-indigo-700 dark:text-indigo-300 shadow-xs mb-6"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-600 dark:bg-indigo-400" />
              </span>
              <span>Anvaya Studio v2.4 · 72 Field Types · Real-Time Data & Flows</span>
            </motion.div>

            {/* Display Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.06 }}
              className="text-4xl sm:text-6xl lg:text-[64px] font-extrabold tracking-tight text-zinc-950 dark:text-white leading-[1.06]"
              style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
            >
              Build intelligent forms.{" "}
              <span className="text-gradient-brand">Orchestrate everything after.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.14 }}
              className="mt-6 text-base sm:text-lg text-zinc-600 dark:text-zinc-400 max-w-2xl mx-auto leading-relaxed"
            >
              Anvaya (अन्वय) unites a 72-field visual Form Studio, relational Data Studio, AI Form Architect,
              Digital Twin testing, and visual Flow Automation in one blazing-fast platform.
            </motion.p>

            {/* Dual CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.22 }}
              className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5"
            >
              <Link to="/register" className="w-full sm:w-auto">
                <Button
                  size="lg"
                  className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600 hover:brightness-110 border-0 shadow-lg shadow-indigo-500/25 text-white font-semibold"
                >
                  Start Building Free <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <a href="#demo" className="w-full sm:w-auto">
                <Button
                  variant="secondary"
                  size="lg"
                  className="w-full sm:w-auto px-7 py-3.5 rounded-xl font-semibold border-zinc-300 dark:border-zinc-700"
                >
                  <Play className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Try Interactive Playground
                </Button>
              </a>
            </motion.div>

            {/* 4-Stat Metric Strip */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.3 }}
              className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-3xl mx-auto"
            >
              {HERO_STATS.map((st) => (
                <div
                  key={st.label}
                  className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/75 dark:bg-zinc-900/60 backdrop-blur-md px-4 py-3.5 shadow-xs"
                >
                  <div
                    className="text-2xl font-extrabold text-zinc-950 dark:text-white tracking-tight"
                    style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
                  >
                    {st.value}
                  </div>
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {st.label}
                  </div>
                </div>
              ))}
            </motion.div>
          </div>

          {/* Live 3-Stage Auto-Cycling Interactive Workspace Showcase */}
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.34 }}
            onMouseEnter={() => setStagePaused(true)}
            onMouseLeave={() => setStagePaused(false)}
            className="mt-14 relative"
          >
            {/* Outer Glow Frame */}
            <div className="absolute -inset-1 rounded-[28px] bg-gradient-to-r from-indigo-500/30 via-violet-500/30 to-cyan-500/30 blur-xl opacity-60 dark:opacity-50 -z-10" />

            <div className="rounded-3xl border border-zinc-200/90 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 shadow-2xl overflow-hidden">
              {/* macOS Window Chrome + Stage Pills */}
              <div className="px-4 sm:px-6 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-900/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-rose-400/90" />
                  <span className="w-3 h-3 rounded-full bg-amber-400/90" />
                  <span className="w-3 h-3 rounded-full bg-emerald-400/90" />
                  <span className="ml-2 text-xs font-mono text-zinc-500 dark:text-zinc-400 hidden sm:inline">
                    workspace / acme-growth / {activeStage.id}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 bg-zinc-200/60 dark:bg-zinc-800/80 p-1 rounded-xl">
                  {SHOWCASE_STAGES.map((st, idx) => {
                    const active = idx === stageIdx;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setStageIdx(idx)}
                        className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          active
                            ? "text-white"
                            : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="heroStagePill"
                            className={`absolute inset-0 rounded-lg bg-gradient-to-r ${st.accent} shadow-sm`}
                            transition={{ type: "spring", stiffness: 380, damping: 30 }}
                          />
                        )}
                        <span className="relative z-10">{st.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Animated Stage Viewport */}
              <div className="p-5 sm:p-8 min-h-[340px] bg-gradient-to-b from-white to-zinc-50/70 dark:from-zinc-950 dark:to-zinc-900/50">
                <AnimatePresence mode="wait">
                  {stageIdx === 0 && (
                    <motion.div
                      key="stage-studio"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -12 }}
                      transition={{ duration: 0.35 }}
                      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
                    >
                      {/* Left Field Palette */}
                      <div className="lg:col-span-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                          Field Library (72)
                        </div>
                        {[
                          { name: "Document Upload", tag: "PDF/DOCX", icon: Upload },
                          { name: "E-Signature Pad", tag: "Canvas", icon: FileText },
                          { name: "Formula Engine", tag: "AST", icon: Cpu },
                          { name: "NPS & Scales", tag: "0–10", icon: BarChart3 },
                          { name: "Relational Lookup", tag: "Table", icon: Database },
                        ].map((f) => {
                          const Icon = f.icon;
                          return (
                            <div
                              key={f.name}
                              className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/60 text-xs"
                            >
                              <span className="flex items-center gap-2 font-medium text-zinc-800 dark:text-zinc-200">
                                <Icon className="w-3.5 h-3.5 text-indigo-500" />
                                {f.name}
                              </span>
                              <span className="text-[10px] font-mono text-zinc-400">{f.tag}</span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Center Live Canvas */}
                      <div className="lg:col-span-6 rounded-2xl border-2 border-indigo-500/30 bg-white dark:bg-zinc-900 p-5 shadow-md space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                              Live Form Canvas
                            </span>
                            <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                              Enterprise Partner Intake
                            </h3>
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            Published · v2.4
                          </span>
                        </div>
                        <div className="space-y-3">
                          <div className="p-3 rounded-xl border border-indigo-400/70 bg-indigo-50/40 dark:bg-indigo-950/30">
                            <div className="flex items-center justify-between text-xs font-semibold text-zinc-900 dark:text-white mb-1.5">
                              <span>Organization Name *</span>
                              <span className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                                Selected · short_text
                              </span>
                            </div>
                            <div className="h-9 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 px-3 flex items-center text-xs text-zinc-500">
                              Apex Robotics Pvt. Ltd.
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800">
                              <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                                Deal Value (INR)
                              </div>
                              <div className="h-8 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-2.5 flex items-center text-xs font-mono text-zinc-700 dark:text-zinc-300">
                                ₹48,000.00
                              </div>
                            </div>
                            <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800">
                              <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                                Security Review PDF
                              </div>
                              <div className="h-8 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/40 border border-dashed border-indigo-300 dark:border-indigo-700 px-2.5 flex items-center gap-1.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                                <CheckCircle2 className="w-3.5 h-3.5" /> soc2-report.pdf
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Right Properties Engine */}
                      <div className="lg:col-span-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                            Properties & Design
                          </span>
                          <Sliders className="w-3.5 h-3.5 text-indigo-500" />
                        </div>
                        <div className="space-y-2.5 text-xs">
                          <div className="flex items-center justify-between py-1.5 border-b border-zinc-100 dark:border-zinc-800">
                            <span className="text-zinc-500">Input Style</span>
                            <span className="font-semibold text-zinc-900 dark:text-white">Outlined</span>
                          </div>
                          <div className="flex items-center justify-between py-1.5 border-b border-zinc-100 dark:border-zinc-800">
                            <span className="text-zinc-500">Border Radius</span>
                            <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">12px</span>
                          </div>
                          <div className="flex items-center justify-between py-1.5 border-b border-zinc-100 dark:border-zinc-800">
                            <span className="text-zinc-500">Validation</span>
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">Required + Regex</span>
                          </div>
                          <div className="flex items-center justify-between py-1.5">
                            <span className="text-zinc-500">Logic Rules</span>
                            <span className="font-semibold text-violet-600 dark:text-violet-400">2 Active</span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {stageIdx === 1 && (
                    <motion.div
                      key="stage-data"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -12 }}
                      transition={{ duration: 0.35 }}
                      className="space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <span className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-400 uppercase tracking-wider">
                            Relational Data Studio
                          </span>
                          <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                            Live Synced Submissions Grid · 4 Active Records
                          </h3>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 font-semibold">
                            Total Pipeline: ₹1,48,900
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                            Auto-Synced
                          </span>
                        </div>
                      </div>
                      <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-zinc-50 dark:bg-zinc-800/70 text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                            <tr>
                              <th className="py-3 px-4 font-semibold">Record ID</th>
                              <th className="py-3 px-4 font-semibold">Organization</th>
                              <th className="py-3 px-4 font-semibold">Owner</th>
                              <th className="py-3 px-4 font-semibold">AI Score</th>
                              <th className="py-3 px-4 font-semibold">Deal Value</th>
                              <th className="py-3 px-4 font-semibold">Stage</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                            {DATA_STUDIO_ROWS.map((r) => (
                              <tr key={r.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                                <td className="py-3 px-4 font-mono text-zinc-500">{r.id}</td>
                                <td className="py-3 px-4 font-semibold text-zinc-900 dark:text-white">{r.org}</td>
                                <td className="py-3 px-4 text-zinc-600 dark:text-zinc-300">{r.owner}</td>
                                <td className="py-3 px-4">
                                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                                    {r.score}/100
                                  </span>
                                </td>
                                <td className="py-3 px-4 font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                                  {r.amount}
                                </td>
                                <td className="py-3 px-4">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                      r.status === "Approved"
                                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                        : r.status === "In Review"
                                        ? "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                        : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                                    }`}
                                  >
                                    {r.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </motion.div>
                  )}

                  {stageIdx === 2 && (
                    <motion.div
                      key="stage-flow"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -12 }}
                      transition={{ duration: 0.35 }}
                      className="space-y-6 py-4"
                    >
                      <div className="text-center">
                        <span className="text-[11px] font-semibold text-fuchsia-600 dark:text-fuchsia-400 uppercase tracking-wider">
                          Anvaya Flow Orchestrator
                        </span>
                        <h3 className="text-base font-bold text-zinc-950 dark:text-white mt-0.5">
                          Automated Submission Pipeline · Runs in 180ms
                        </h3>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
                        {[
                          { step: "Trigger", title: "Form Submitted", sub: "Enterprise Intake", color: "from-indigo-500 to-blue-600", icon: Zap },
                          { step: "Intelligence", title: "AI Lead Scoring", sub: "Score ≥ 85 → Priority", color: "from-violet-500 to-purple-600", icon: Sparkles },
                          { step: "Document", title: "Generate PDF", sub: "Branded Proposal", color: "from-fuchsia-500 to-pink-600", icon: FileSpreadsheet },
                          { step: "Dispatch", title: "Sync & Webhook", sub: "Data Studio + Slack", color: "from-emerald-500 to-teal-600", icon: Workflow },
                        ].map((node, i) => {
                          const Icon = node.icon;
                          return (
                            <div
                              key={node.title}
                              className="relative rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-sm"
                            >
                              <div
                                className={`w-9 h-9 rounded-xl bg-gradient-to-br ${node.color} text-white flex items-center justify-center shadow-sm mb-3`}
                              >
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                0{i + 1} · {node.step}
                              </div>
                              <div className="text-sm font-bold text-zinc-950 dark:text-white mt-0.5">
                                {node.title}
                              </div>
                              <div className="text-xs text-zinc-500 mt-1">{node.sub}</div>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* 2. INFINITE CAPABILITY MARQUEE                                     */}
      {/* ================================================================== */}
      <section className="py-5 border-y border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 overflow-hidden">
        <div
          className="flex w-max gap-8 whitespace-nowrap"
          style={{ animation: "anvaya-marquee 34s linear infinite" }}
        >
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <div
              key={`${item}-${idx}`}
              className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-zinc-600 dark:text-zinc-300"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ================================================================== */}
      {/* 3. INTERACTIVE PRODUCT PLAYGROUND (6 LIVE DEMOS)                   */}
      {/* ================================================================== */}
      <section id="demo" className="py-20 sm:py-28">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <FadeIn className="text-center max-w-3xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
              Interactive Product Playground
            </span>
            <h2
              className="mt-2.5 text-3xl sm:text-5xl font-extrabold tracking-tight text-zinc-950 dark:text-white"
              style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
            >
              Experience all 6 engines right here.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
              No signup required to test. Click through live fields, AI schema generation, conditional routing,
              relational tables, workflow dry-runs, and Digital Twin simulations.
            </p>
          </FadeIn>

          {/* Animated Pill Tabs */}
          <div className="mt-10 flex flex-wrap justify-center gap-2">
            {[
              { id: "studio", label: "Studio & Uploads", icon: FileText },
              { id: "ai", label: "AI Architect", icon: Sparkles },
              { id: "logic", label: "Conditional Logic", icon: GitBranch },
              { id: "data", label: "Data Studio", icon: Database },
              { id: "flow", label: "Flow Dry-Run", icon: Workflow },
              { id: "sim", label: "Simulation Lab", icon: FlaskConical },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`relative inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    active
                      ? "text-white"
                      : "text-zinc-600 dark:text-zinc-300 bg-zinc-100/80 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="activePlaygroundTab"
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 shadow-md shadow-indigo-500/20"
                      transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    />
                  )}
                  <Icon className="w-4 h-4 relative z-10" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Playground Panel */}
          <div className="mt-8 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 shadow-xl p-6 sm:p-8">
            <AnimatePresence mode="wait">
              {/* TAB 1: LIVE FIELD RENDERER */}
              {activeTab === "studio" && (
                <motion.div
                  key="tab-studio"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8"
                >
                  <div className="lg:col-span-7 space-y-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-lg font-bold text-zinc-950 dark:text-white">
                          Live 72-Field Renderer Sandbox
                        </h3>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          Interact with real Anvaya Studio components including drag-and-drop file uploads.
                        </p>
                      </div>
                      <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                        preview mode
                      </span>
                    </div>

                    <div className="space-y-4">
                      {PLAYGROUND_FIELDS.map((field) => (
                        <FieldRenderer
                          key={field.key}
                          field={field}
                          mode="preview"
                          value={demoValues[field.key]}
                          onChange={(val) => {
                            setDemoSubmitted(false);
                            setDemoValues((prev) => ({ ...prev, [field.key]: val }));
                          }}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                      <Button
                        onClick={() => setDemoSubmitted(true)}
                        className="rounded-xl px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500"
                      >
                        Validate & Test Submit <ArrowRight className="w-4 h-4" />
                      </Button>
                      {demoSubmitted && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" /> Payload validated & synced!
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-5 rounded-2xl bg-zinc-950 text-zinc-100 p-5 border border-zinc-800 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs text-zinc-400 pb-3 border-b border-zinc-800">
                        <span className="font-mono font-semibold text-indigo-400">live_submission.json</span>
                        <span>Real-time schema state</span>
                      </div>
                      <pre className="mt-4 text-xs font-mono text-emerald-300 overflow-x-auto leading-relaxed">
                        {JSON.stringify(
                          {
                            form_slug: "enterprise-intake-demo",
                            valid: Boolean(demoValues.full_name),
                            answers: demoValues,
                          },
                          null,
                          2
                        )}
                      </pre>
                    </div>
                    <div className="mt-6 pt-3 border-t border-zinc-800 flex items-center justify-between text-[11px] text-zinc-400">
                      <span>Schema-validated client + server</span>
                      <Link to="/register" className="text-indigo-400 hover:underline font-semibold">
                        Open full Studio →
                      </Link>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 2: AI FORM ARCHITECT */}
              {activeTab === "ai" && (
                <motion.div
                  id="ai-architect"
                  key="tab-ai"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8"
                >
                  <div className="lg:col-span-5 space-y-4">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 dark:text-violet-400">
                      <Wand2 className="w-4 h-4" /> AI Form Architect
                    </div>
                    <h3 className="text-xl font-bold text-zinc-950 dark:text-white">
                      Describe your workflow. Get a 72-field schema in seconds.
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {Object.keys(AI_PRESETS).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleGenerateAi(preset)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                            aiPrompt === preset
                              ? "border-violet-500 bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300"
                              : "border-zinc-200 dark:border-zinc-800 hover:border-violet-400 text-zinc-600 dark:text-zinc-300"
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                        placeholder="Describe any form you want to build..."
                        className="flex-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                      />
                      <Button onClick={() => handleGenerateAi()} className="rounded-xl bg-violet-600 hover:bg-violet-500 border-0">
                        {aiGenerating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                        Generate
                      </Button>
                    </div>
                  </div>

                  <div className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-zinc-950 dark:text-white">{aiResult.title}</span>
                      <span className="text-[11px] font-mono text-violet-600 dark:text-violet-400">
                        {aiResult.fields.length} fields generated
                      </span>
                    </div>
                    <div className="space-y-2">
                      {aiResult.fields.map((f, idx) => (
                        <div
                          key={`${f.label}-${idx}`}
                          className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="w-5 h-5 rounded-md bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300 font-mono text-[10px] font-bold flex items-center justify-center">
                              {idx + 1}
                            </span>
                            <span className="font-semibold text-zinc-800 dark:text-zinc-100">{f.label}</span>
                            {f.required && <span className="text-rose-500 font-bold">*</span>}
                          </div>
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                            {f.type}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 3: CONDITIONAL LOGIC */}
              {activeTab === "logic" && (
                <motion.div
                  key="tab-logic"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
                >
                  <div className="lg:col-span-6 space-y-5">
                    <div>
                      <h3 className="text-lg font-bold text-zinc-950 dark:text-white">
                        Real-Time Branching & Dynamic Scoring
                      </h3>
                      <p className="text-xs text-zinc-500 mt-1">
                        Adjust the plan tier or team size to watch dependent compliance fields and routing update live.
                      </p>
                    </div>
                    <div className="space-y-3">
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Select Plan Tier
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(["Starter", "Growth", "Enterprise"] as const).map((tier) => (
                          <button
                            key={tier}
                            type="button"
                            onClick={() => setLogicPlan(tier)}
                            className={`py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                              logicPlan === tier
                                ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                                : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                            }`}
                          >
                            {tier}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-zinc-700 dark:text-zinc-300">Active Team Seats</span>
                        <span className="font-mono text-indigo-600 dark:text-indigo-400">{logicSeats} seats</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={200}
                        step={5}
                        value={logicSeats}
                        onChange={(e) => setLogicSeats(Number(e.target.value))}
                        className="w-full accent-indigo-600 cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 p-5 space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      Evaluated Branch Output
                    </div>
                    <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-700 dark:text-zinc-200">Assigned Queue</span>
                      <span className="font-bold text-indigo-600 dark:text-indigo-400">
                        {logicPlan === "Enterprise" || logicSeats >= 50
                          ? "Dedicated Solutions Architect"
                          : logicPlan === "Growth"
                          ? "Mid-Market Onboarding"
                          : "Self-Serve Fast Track"}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-700 dark:text-zinc-200">
                        Security & DPA Upload Block
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          logicPlan === "Enterprise"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800"
                        }`}
                      >
                        {logicPlan === "Enterprise" ? "Visible & Required" : "Hidden"}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-700 dark:text-zinc-200">Estimated Annual Quote</span>
                      <span className="font-mono font-bold text-zinc-950 dark:text-white">
                        ₹{(logicSeats * (logicPlan === "Enterprise" ? 199 : logicPlan === "Growth" ? 99 : 0)).toLocaleString("en-IN")}/mo
                      </span>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 4: DATA STUDIO */}
              {activeTab === "data" && (
                <motion.div
                  id="data-studio"
                  key="tab-data"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-zinc-950 dark:text-white">
                        Relational Data Studio
                      </h3>
                      <p className="text-xs text-zinc-500">
                        Click any status badge below to update the record live in place.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(["All", "Approved", "In Review", "New"] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setDataFilter(st)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            dataFilter === st
                              ? "bg-indigo-600 text-white"
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-zinc-50 dark:bg-zinc-800/70 text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                        <tr>
                          <th className="py-3 px-4 font-semibold">ID</th>
                          <th className="py-3 px-4 font-semibold">Organization</th>
                          <th className="py-3 px-4 font-semibold">Owner</th>
                          <th className="py-3 px-4 font-semibold">AI Score</th>
                          <th className="py-3 px-4 font-semibold">Value</th>
                          <th className="py-3 px-4 font-semibold">Status (click to cycle)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        {filteredDataRows.map((row) => (
                          <tr key={row.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                            <td className="py-3 px-4 font-mono text-zinc-500">{row.id}</td>
                            <td className="py-3 px-4 font-semibold text-zinc-900 dark:text-white">{row.org}</td>
                            <td className="py-3 px-4 text-zinc-600 dark:text-zinc-300">{row.owner}</td>
                            <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                              {row.score}
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold">{row.amount}</td>
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                onClick={() => cycleRowStatus(row.id)}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                                  row.status === "Approved"
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    : row.status === "In Review"
                                    ? "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                    : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                                }`}
                              >
                                {row.status}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </motion.div>
              )}

              {/* TAB 5: FLOW AUTOMATION DRY-RUN */}
              {activeTab === "flow" && (
                <motion.div
                  id="workflows"
                  key="tab-flow"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-zinc-950 dark:text-white">
                        Visual Flow Automation Dry-Run
                      </h3>
                      <p className="text-xs text-zinc-500">
                        Test trigger-condition-action execution latency before turning a workflow live.
                      </p>
                    </div>
                    <Button onClick={runFlowDryRun} disabled={flowRunning} className="rounded-xl">
                      {flowRunning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                      {flowRunning ? "Executing..." : "Run Dry-Run"}
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {[
                      { name: "1. Form Trigger", detail: "Submission received", ms: "14ms" },
                      { name: "2. AI Enrichment", detail: "Lead score computed (94)", ms: "62ms" },
                      { name: "3. PDF Generator", detail: "Signed summary rendered", ms: "78ms" },
                      { name: "4. Webhook & Sync", detail: "Data Studio + Slack OK", ms: "29ms" },
                    ].map((node, idx) => {
                      const done = flowStep >= idx;
                      const current = flowStep === idx && flowRunning;
                      return (
                        <div
                          key={node.name}
                          className={`p-4 rounded-2xl border transition-all ${
                            done
                              ? "border-emerald-500/60 bg-emerald-50/50 dark:bg-emerald-950/20"
                              : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-zinc-900 dark:text-white">{node.name}</span>
                            {done ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                            )}
                          </div>
                          <p className="text-xs text-zinc-500 mt-1.5">{node.detail}</p>
                          <div className="mt-3 text-[11px] font-mono text-zinc-400">
                            {current ? "Running..." : done ? `Completed · ${node.ms}` : "Waiting"}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* TAB 6: DIGITAL TWIN SIMULATION LAB */}
              {activeTab === "sim" && (
                <motion.div
                  id="digital-twin"
                  key="tab-sim"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
                >
                  <div className="lg:col-span-6 space-y-4">
                    <h3 className="text-lg font-bold text-zinc-950 dark:text-white">
                      Digital Twin Simulation Lab
                    </h3>
                    <p className="text-xs text-zinc-500 leading-relaxed">
                      Stress-test your form with synthetic personas before launch to measure predicted completion rate,
                      average completion time, and mobile drop-off hotspots.
                    </p>
                    <div className="flex items-center gap-2">
                      {[100, 250, 500].map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setSimPersonas(cnt)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                            simPersonas === cnt
                              ? "border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                              : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300"
                          }`}
                        >
                          {cnt} Personas
                        </button>
                      ))}
                      <Button onClick={runSimulation} disabled={simRunning} className="rounded-xl ml-auto">
                        {simRunning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FlaskConical className="w-4 h-4" />}
                        Simulate
                      </Button>
                    </div>
                  </div>
                  <div className="lg:col-span-6 grid grid-cols-3 gap-3">
                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950 text-center">
                      <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                        {simResult.completion}%
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-1">Predicted Completion</div>
                    </div>
                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950 text-center">
                      <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 font-mono">
                        {simResult.avgTime}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-1">Median Time</div>
                    </div>
                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950 text-center">
                      <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                        {simResult.friction}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-1">Friction Index</div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* 4. PRO-MAX BENTO ARCHITECTURE GRID                                 */}
      {/* ================================================================== */}
      <section className="py-20 bg-zinc-50/70 dark:bg-zinc-900/30 border-y border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <FadeIn className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
              Engineered for Craft
            </span>
            <h2
              className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-white"
              style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
            >
              Every layer built to work as one system.
            </h2>
          </FadeIn>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-6 gap-5">
            <div className="md:col-span-4 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-7 relative overflow-hidden group hover:border-indigo-400/60 transition">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-md mb-5">
                <Sliders className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-bold text-zinc-950 dark:text-white">
                Schema-Driven Properties & Design Engine
              </h3>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 max-w-xl leading-relaxed">
                Every one of our 72 canonical field types ships with dedicated validation, typography, spacing,
                border radius, shadow, and responsive desktop/tablet/mobile overrides—zero CSS hacks needed.
              </p>
            </div>

            <div className="md:col-span-2 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-gradient-to-br from-indigo-600 to-violet-700 text-white p-7 flex flex-col justify-between shadow-lg">
              <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="mt-6">
                <h3 className="text-xl font-bold">AI Native Core</h3>
                <p className="mt-2 text-sm text-indigo-100 leading-relaxed">
                  Generate multi-step forms, summarize thousands of responses, and deploy workspace AI Agents.
                </p>
              </div>
            </div>

            <div className="md:col-span-2 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-7 hover:border-cyan-400/60 transition">
              <div className="w-10 h-10 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center mb-4">
                <GitBranch className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-zinc-950 dark:text-white">Git-Style Versioning</h3>
              <p className="mt-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Create draft branches, inspect visual field diffs, and roll back any published schema in one click.
              </p>
            </div>

            <div className="md:col-span-2 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-7 hover:border-emerald-400/60 transition">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
                <Lock className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-zinc-950 dark:text-white">Enterprise Governance</h3>
              <p className="mt-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Workspace RBAC, 2FA, privacy retention policies, signed webhooks, and immutable audit trails built in.
              </p>
            </div>

            <div className="md:col-span-2 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-7 hover:border-amber-400/60 transition">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-4">
                <Globe className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-zinc-950 dark:text-white">Global & Multi-Channel</h3>
              <p className="mt-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Publish via hosted links, custom CNAME domains, voice intake, or embedded SDK widgets with RTL support.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* 5. FILTERABLE 20-MODULE ECOSYSTEM                                  */}
      {/* ================================================================== */}
      <section id="ecosystem" className="py-20 sm:py-28">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                Complete Ecosystem
              </span>
              <h2
                className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-white"
                style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
              >
                20 modules. Zero patchwork glue.
              </h2>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 self-start">
              {(["All", "Core", "Ecosystem", "Workspace"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setEcoFilter(cat)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    ecoFilter === cat
                      ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs"
                      : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.name}
                  className="group rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 hover:border-indigo-400/70 hover:shadow-lg hover:-translate-y-0.5 transition-all"
                >
                  <div className="flex items-center justify-between mb-3.5">
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${mod.grad} text-white flex items-center justify-center shadow-sm`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                      {mod.cat}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-zinc-950 dark:text-white">{mod.name}</h3>
                  <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{mod.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* 6. INDUSTRY SOLUTIONS + DEVELOPER API TERMINAL                     */}
      {/* ================================================================== */}
      <section id="solutions" className="py-20 bg-zinc-50/70 dark:bg-zinc-900/30 border-y border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-20">
          {/* Solutions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                Built for Every Team
              </span>
              <h2
                className="text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white"
                style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
              >
                Tailored workflows across industries.
              </h2>
              <div className="pt-2 space-y-1.5">
                {SOLUTIONS.map((sol) => {
                  const Icon = sol.icon;
                  const active = sol.id === activeSolution;
                  return (
                    <button
                      key={sol.id}
                      type="button"
                      onClick={() => setActiveSolution(sol.id)}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left text-sm font-semibold transition cursor-pointer ${
                        active
                          ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20"
                          : "bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-indigo-400"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{sol.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-7 sm:p-9 shadow-lg">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold mb-4">
                <Briefcase className="w-3.5 h-3.5" /> {currentSolution.label}
              </div>
              <h3 className="text-2xl font-bold text-zinc-950 dark:text-white">{currentSolution.title}</h3>
              <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {currentSolution.desc}
              </p>
              <ul className="mt-6 space-y-3">
                {currentSolution.bullets.map((b) => (
                  <li key={b} className="flex items-center gap-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-7">
                <Link to="/templates">
                  <Button variant="secondary" className="rounded-xl">
                    Browse {currentSolution.label} Templates <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>

          {/* Developer API Terminal */}
          <div id="integrations" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                <Terminal className="w-3.5 h-3.5" /> Developer First
              </span>
              <h2
                className="text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white"
                style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
              >
                Clean REST APIs & signed webhooks.
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Create forms programmatically, ingest verified submissions, and stream real-time events straight into
                your backend or data warehouse.
              </p>
              <Link to="/docs" className="inline-block">
                <Button variant="secondary" className="rounded-xl">
                  Read Developer Docs <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>

            <div className="lg:col-span-7 rounded-3xl bg-zinc-950 border border-zinc-800 shadow-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  {(["curl", "typescript", "python"] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setApiLang(lang)}
                      className={`px-3 py-1 rounded-lg text-xs font-mono font-semibold transition cursor-pointer ${
                        apiLang === lang
                          ? "bg-indigo-600 text-white"
                          : "text-zinc-400 hover:text-white hover:bg-zinc-800"
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={copyApiSnippet}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition cursor-pointer"
                >
                  {copiedApi ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedApi ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="p-5 text-xs font-mono text-indigo-200 overflow-x-auto leading-relaxed">
                {API_SNIPPETS[apiLang]}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* 7. TRANSPARENT PRICING                                             */}
      {/* ================================================================== */}
      <section className="py-20 sm:py-28">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
              Simple Pricing
            </span>
            <h2
              className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-white"
              style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
            >
              Start free. Scale without surprises.
            </h2>

            <div className="mt-6 inline-flex items-center gap-3 p-1.5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setAnnualBilling(false)}
                className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  !annualBilling ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs" : "text-zinc-500"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setAnnualBilling(true)}
                className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  annualBilling ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs" : "text-zinc-500"
                }`}
              >
                Annual
                <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px]">
                  Save 20%
                </span>
              </button>
            </div>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
            {PRICING_TIERS.map((tier) => (
              <div
                key={tier.name}
                className={`rounded-3xl p-7 flex flex-col justify-between transition ${
                  tier.highlighted
                    ? "border-2 border-indigo-500 bg-gradient-to-b from-indigo-50/60 to-white dark:from-indigo-950/40 dark:to-zinc-950 shadow-xl shadow-indigo-500/10"
                    : "border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-zinc-950 dark:text-white">{tier.name}</h3>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        tier.highlighted
                          ? "bg-indigo-600 text-white"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                      }`}
                    >
                      {tier.badge}
                    </span>
                  </div>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span
                      className="text-4xl font-extrabold text-zinc-950 dark:text-white"
                      style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
                    >
                      ₹{annualBilling ? tier.annual : tier.monthly}
                    </span>
                    <span className="text-xs text-zinc-500">/ workspace / mo</span>
                  </div>
                  <p className="mt-2.5 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{tier.desc}</p>

                  <ul className="mt-6 space-y-2.5">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                        <Check className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link to={tier.to} className="mt-8 block">
                  <Button
                    variant={tier.highlighted ? "primary" : "secondary"}
                    className="w-full py-2.5 rounded-xl font-semibold"
                  >
                    {tier.cta} <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* 8. FAQ ACCORDION + CINEMATIC DARK CTA                              */}
      {/* ================================================================== */}
      <section className="pb-20 sm:pb-28">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="text-center mb-10">
            <h2
              className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white"
              style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
            >
              Frequently asked questions
            </h2>
          </div>

          <div className="space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 flex items-center justify-between text-left text-sm font-semibold text-zinc-950 dark:text-white cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-zinc-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-4 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>

        {/* Cinematic Dark Gradient Final CTA */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-20">
          <div className="relative rounded-[32px] overflow-hidden bg-zinc-950 text-white px-6 py-14 sm:px-14 sm:py-20 text-center shadow-2xl border border-zinc-800">
            <div
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[720px] h-[360px] rounded-full opacity-40 blur-3xl"
              style={{
                background: "radial-gradient(circle, #4F46E5 0%, #7C3AED 50%, #06B6D4 100%)",
              }}
            />
            <div className="relative z-10 max-w-2xl mx-auto">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-indigo-200 mb-5">
                <CreditCard className="w-3.5 h-3.5" /> No credit card required
              </div>
              <h2
                className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight"
                style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
              >
                Ready to go beyond forms?
              </h2>
              <p className="mt-4 text-sm sm:text-base text-zinc-300 leading-relaxed">
                Launch your Anvaya workspace in 30 seconds and connect forms, relational tables, AI intelligence, and
                automated workflows.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                <Link to="/register" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-100 border-0 font-bold shadow-lg"
                  >
                    Create Free Workspace <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link to="/templates" className="w-full sm:w-auto">
                  <Button
                    variant="ghost"
                    size="lg"
                    className="w-full sm:w-auto px-7 py-3.5 rounded-xl text-white border border-white/20 hover:bg-white/10"
                  >
                    Explore Templates
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
