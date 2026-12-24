import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Shield, Terminal, Activity } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { Badge, Button, Card, CapabilityNotice, Input, Textarea } from "../../components/ui/Primitives";
import { useAppStore } from "../../stores/appStore";

export const PricingPage: React.FC = () => {
  const [plans, setPlans] = useState<any[]>([]);

  useEffect(() => {
    apiRequest("/api/v1/billing/plans/", { skipAuth: true }).then(setPlans).catch(() => {});
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-6 py-16">
      <div className="text-center max-w-2xl mx-auto mb-12">
        <Badge tone="indigo">Transparent SaaS Pricing</Badge>
        <h1 className="text-3xl font-semibold tracking-tight mt-3">Start free, scale when your workflows grow</h1>
        <p className="text-sm text-zinc-500 mt-2">
          All entitlements and quotas are database-driven. Paid subscriptions integrate with SampattuPay (sandbox mode active during development).
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {plans.map((p) => (
          <Card key={p.code} className={`p-5 flex flex-col ${p.code === "pro" ? "border-indigo-500 ring-1 ring-indigo-500/30" : ""}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">{p.name}</h2>
              {p.code === "pro" && <Badge tone="indigo">Popular</Badge>}
            </div>
            <div className="mt-3 text-2xl font-bold">
              {p.is_custom_pricing ? "Custom" : `₹${Number(p.price_inr_monthly).toLocaleString("en-IN")}`}
              {!p.is_custom_pricing && <span className="text-xs font-normal text-zinc-500"> /month</span>}
            </div>
            <p className="text-xs text-zinc-500 mt-1.5 min-h-[32px]">{p.tagline}</p>
            <ul className="mt-4 space-y-2 text-xs text-zinc-600 dark:text-zinc-300 flex-1">
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-indigo-500" /> {p.monthly_response_limit.toLocaleString()} responses / mo</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-indigo-500" /> {p.ai_credits_monthly.toLocaleString()} AI credits / mo + BYOK</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-indigo-500" /> {p.workflow_runs_monthly.toLocaleString()} workflow runs / mo</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-indigo-500" /> Up to {p.max_team_members} team member(s)</li>
              <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-indigo-500" /> {p.storage_limit_mb} MB storage quota</li>
            </ul>
            <Link to={p.is_custom_pricing ? "/contact" : "/register"} className="mt-5">
              <Button variant={p.code === "pro" ? "primary" : "secondary"} className="w-full" size="sm">
                {p.is_custom_pricing ? "Contact Sales" : "Get Started"}
              </Button>
            </Link>
          </Card>
        ))}
      </div>
    </div>
  );
};

export const ProductPage: React.FC = () => {
  const ecosystem = [
    "1. Anvaya Studio — 72+ field types, drag-and-drop, safe AST formulas, visual logic",
    "2. Anvaya Intelligence — Multi-provider AI generator, Form Architect, Business Analyst",
    "3. Anvaya Data Studio — Relational tables, views, mappings, lineage, CSV/Excel export",
    "4. Anvaya Flow — React Flow visual automation, durable jobs, dry-run debugger, approvals",
    "5. Anvaya Insights — Completion funnels, device metrics, field charts, A/B analytics",
    "6. Anvaya Network — Visual dependency graph across forms, tables, flows & apps",
    "7. Anvaya Simulation Lab — Synthetic testing, branch coverage & Digital Twin",
    "8. Anvaya Versions — Git-inspired branches, snapshots, diffs & rollback",
    "9. Anvaya Applications — No-code internal CRM, HR, support & approval portals",
    "10. Anvaya Agents — Scoped AI assistants with human-in-the-loop approval queue",
    "11. Anvaya Documents — Dynamic ReportLab PDF & certificate generation",
    "12. Anvaya Voice — Web Speech API voice capture with text fallback",
    "13. Anvaya Connect — SSRF-guarded webhooks & external API integrations",
    "14. Anvaya Experiments — Controlled traffic-split A/B conversion testing",
    "15. Anvaya Marketplace — 1-click form templates & business process blueprints",
    "16. Anvaya Developers — OpenAPI v1, SHA-256 scoped API keys, JS/TS/Python SDKs",
    "17. Anvaya Workspace — Organizations, teams, invitations & RBAC roles",
    "18. Anvaya Agency — Multi-client workspaces & white-label branding",
    "19. Anvaya Privacy — Retention policies, consent controls & account data export",
    "20. Anvaya Console — Super Admin control center & SQLite-to-PostgreSQL Migration Studio",
  ];
  return (
    <div className="max-w-5xl mx-auto px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">The 20-Module Anvaya Ecosystem</h1>
      <p className="text-sm text-zinc-500 mt-2">Every module shares one multi-tenant database, permission model, and lineage graph.</p>
      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-3">
        {ecosystem.map((item) => (
          <Card key={item} className="p-4 text-xs text-zinc-700 dark:text-zinc-300 font-medium">{item}</Card>
        ))}
      </div>
    </div>
  );
};

export const PublicTemplatesPage: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    apiRequest("/api/v1/ecosystem/marketplace/", { skipAuth: true })
      .then((res) => setItems(res.results || res || []))
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Templates & Marketplace</h1>
      <p className="text-sm text-zinc-500 mt-2">Production-ready forms and business blueprints installable into any Anvaya workspace.</p>
      <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-5">
        {items.map((item) => (
          <Card key={item.id} className="p-5 flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <Badge tone="indigo">{item.category}</Badge>
              <span className="text-[11px] text-zinc-400">{item.install_count} installs</span>
            </div>
            <h3 className="text-sm font-semibold">{item.title}</h3>
            <p className="text-xs text-zinc-500 mt-1 flex-1">{item.description}</p>
            <Link to="/register" className="mt-4">
              <Button size="sm" variant="secondary" className="w-full">Use Template</Button>
            </Link>
          </Card>
        ))}
      </div>
    </div>
  );
};

export const DevelopersPublicPage: React.FC = () => (
  <div className="max-w-5xl mx-auto px-6 py-16 space-y-6">
    <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-medium">
      <Terminal className="w-4 h-4" /> Developer Platform
    </div>
    <h1 className="text-3xl font-semibold tracking-tight">Versioned REST APIs, Webhooks & SDKs</h1>
    <p className="text-sm text-zinc-500">
      Authenticate with JWT Bearer tokens or SHA-256 hashed scoped API keys (X-Anvaya-Key). Explore interactive Swagger/OpenAPI docs at{" "}
      <a href="/api/docs/" target="_blank" rel="noreferrer" className="text-indigo-500 underline">/api/docs/</a>.
    </p>
    <Card className="p-5 font-mono text-xs overflow-x-auto bg-zinc-950 text-zinc-200">
      <pre>{`// TypeScript / JavaScript SDK snippet
const res = await fetch("/api/v1/forms/", {
  headers: { "X-Anvaya-Key": "<YOUR_SCOPED_API_KEY>" }
});
const forms = await res.json();

// Public form submission with idempotency
await fetch("/api/v1/forms/public/my-form/submit/", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    idempotency_key: "req-001",
    answers: { full_name: "Asha", email: "asha@example.com" }
  })
});`}</pre>
    </Card>
  </div>
);

export const SystemStatusPage: React.FC = () => {
  const [statusData, setStatusData] = useState<any>(null);
  const [caps, setCaps] = useState<any>(null);

  useEffect(() => {
    apiRequest("/api/v1/status/", { skipAuth: true }).then(setStatusData).catch(() => {});
    apiRequest("/api/v1/capabilities/", { skipAuth: true }).then(setCaps).catch(() => {});
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-6 py-16 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2">
            <Activity className="w-6 h-6 text-emerald-500" /> System Status & Hosting Capabilities
          </h1>
          <p className="text-xs text-zinc-500 mt-1">Live telemetry from the active Anvaya backend deployment.</p>
        </div>
        <Badge tone="green">{statusData?.status || "Checking..."}</Badge>
      </div>
      {caps?.capabilities && (
        <div className="space-y-2.5">
          {Object.entries(caps.capabilities).map(([k, v]: [string, any]) => (
            <CapabilityNotice key={k} title={k.replace(/_/g, " ").toUpperCase()} available={v.available} note={v.note} />
          ))}
        </div>
      )}
    </div>
  );
};

export const TrustLegalPage: React.FC<{ title: string; body: string }> = ({ title, body }) => (
  <div className="max-w-3xl mx-auto px-6 py-16 space-y-4">
    <div className="flex items-center gap-2 text-indigo-500 text-xs font-medium"><Shield className="w-4 h-4" /> Trust & Governance</div>
    <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
    <Card className="p-6 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed whitespace-pre-line">{body}</Card>
  </div>
);

export const ContactPage: React.FC = () => {
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const { addToast } = useAppStore();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/api/v1/core/tickets/", { method: "POST", body: { email, subject, message }, skipAuth: true });
      addToast("Support ticket submitted successfully.", "success");
      setEmail("");
      setSubject("");
      setMessage("");
    } catch (err: any) {
      addToast(err.message || "Failed to submit ticket", "error");
    }
  };

  return (
    <div className="max-w-lg mx-auto px-6 py-16">
      <Card className="p-6">
        <h1 className="text-xl font-semibold">Contact & Enterprise Support</h1>
        <p className="text-xs text-zinc-500 mt-1">Submit a support request or Enterprise onboarding enquiry.</p>
        <form onSubmit={submit} className="mt-5 space-y-3.5">
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email" />
          <Input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" />
          <Textarea rows={4} required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="How can we help?" />
          <Button type="submit" className="w-full">Submit Request</Button>
        </form>
      </Card>
    </div>
  );
};
