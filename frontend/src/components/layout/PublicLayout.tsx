import React, { useState, useRef, useEffect } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import {
  AppWindow,
  ArrowRight,
  BarChart3,
  Bot,
  Briefcase,
  Building2,
  ChevronDown,
  Code2,
  Database,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  GitBranch,
  GraduationCap,
  HeartPulse,
  Layers,
  Menu,
  Mic,
  Moon,
  Network,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { useAppStore } from "../../stores/appStore";
import { Button } from "../ui/Primitives";

const PRODUCT_ITEMS = [
  { name: "Anvaya Studio", desc: "72-field visual form & survey builder", icon: FileText, to: "/#demo" },
  { name: "Anvaya Intelligence", desc: "AI form architect & response analyst", icon: Sparkles, to: "/#ai-architect" },
  { name: "Anvaya Data Studio", desc: "Relational tables, views & spreadsheets", icon: Database, to: "/#data-studio" },
  { name: "Anvaya Flow", desc: "Visual no-code workflow automation", icon: Workflow, to: "/#workflows" },
  { name: "Anvaya Insights", desc: "Conversion funnels & live analytics", icon: BarChart3, to: "/#demo" },
  { name: "Simulation Lab", desc: "Digital Twin testing before launch", icon: FlaskConical, to: "/#digital-twin" },
  { name: "Anvaya Versions", desc: "Git-style branches, diffs & rollbacks", icon: GitBranch, to: "/#ecosystem" },
  { name: "Applications & Agents", desc: "Internal portals & AI assistants", icon: AppWindow, to: "/#ecosystem" },
  { name: "Voice & Documents", desc: "Voice intake & dynamic PDF generation", icon: Mic, to: "/#ecosystem" },
];

const SOLUTION_ITEMS = [
  { name: "Product & Engineering", desc: "Bug intake, beta feedback & roadmaps", icon: Code2, to: "/#solutions" },
  { name: "Operations & RevOps", desc: "Approvals, vendor onboarding & SLAs", icon: Layers, to: "/#solutions" },
  { name: "HR & Recruitment", desc: "Candidate pipelines, resumes & reviews", icon: Users, to: "/#solutions" },
  { name: "Agencies & Studios", desc: "Multi-workspace client portals & white-label", icon: Building2, to: "/#solutions" },
  { name: "Education & Assessments", desc: "Auto-scored quizzes & student intake", icon: GraduationCap, to: "/#solutions" },
  { name: "Healthcare & Clinics", desc: "Consent-first patient intake & records", icon: HeartPulse, to: "/#solutions" },
  { name: "Enterprise & Compliance", desc: "RBAC, audit logs, retention & encryption", icon: ShieldCheck, to: "/security" },
  { name: "Consultancies", desc: "Proposals, contracts & PDF reports", icon: Briefcase, to: "/#solutions" },
];

export const PublicLayout: React.FC = () => {
  const { theme, toggleTheme, user } = useAppStore();
  const [openMenu, setOpenMenu] = useState<"product" | "solutions" | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => {
    setOpenMenu(null);
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <header
        ref={navRef}
        className="sticky top-0 z-40 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-bold text-base flex items-center justify-center shadow-xs">
              a.
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-semibold tracking-tight text-base text-zinc-950 dark:text-white">anvaya.</span>
              <span className="text-xs text-zinc-400 font-medium">अन्वय</span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1 text-sm font-medium text-zinc-600 dark:text-zinc-300">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === "product" ? null : "product")}
              className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg transition cursor-pointer ${
                openMenu === "product"
                  ? "text-zinc-950 dark:text-white bg-zinc-100 dark:bg-zinc-900"
                  : "hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
              }`}
            >
              Product <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openMenu === "product" ? "rotate-180" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === "solutions" ? null : "solutions")}
              className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg transition cursor-pointer ${
                openMenu === "solutions"
                  ? "text-zinc-950 dark:text-white bg-zinc-100 dark:bg-zinc-900"
                  : "hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
              }`}
            >
              Solutions <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openMenu === "solutions" ? "rotate-180" : ""}`} />
            </button>

            <Link to="/templates" className="px-3 py-2 rounded-lg hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition">
              Templates
            </Link>
            <a href="/#integrations" className="px-3 py-2 rounded-lg hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition">
              Integrations
            </a>
            <Link to="/pricing" className="px-3 py-2 rounded-lg hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition">
              Pricing
            </Link>
            <Link to="/docs" className="px-3 py-2 rounded-lg hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition">
              Developers
            </Link>
            <Link to="/security" className="px-3 py-2 rounded-lg hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition">
              Resources
            </Link>
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-900 transition cursor-pointer"
              aria-label="Toggle theme"
              title="Toggle light/dark theme"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="hidden sm:flex items-center gap-2">
              {user ? (
                <Link to="/app">
                  <Button size="sm">
                    Open Workspace <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              ) : (
                <>
                  <Link to="/login">
                    <Button variant="ghost" size="sm">Sign in</Button>
                  </Link>
                  <Link to="/register">
                    <Button size="sm">Get Started Free</Button>
                  </Link>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300"
              aria-label="Open menu"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Product Mega Menu */}
        {openMenu === "product" && (
          <div className="hidden lg:block absolute left-0 right-0 top-16 border-b border-zinc-200 dark:border-zinc-800 bg-white/98 dark:bg-zinc-950/98 shadow-xl">
            <div className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-12 gap-6">
              <div className="col-span-9 grid grid-cols-3 gap-2">
                {PRODUCT_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.name}
                      href={item.to}
                      onClick={() => setOpenMenu(null)}
                      className="flex items-start gap-3 p-3 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-900 transition group"
                    >
                      <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-zinc-900 dark:text-white">{item.name}</div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{item.desc}</div>
                      </div>
                    </a>
                  );
                })}
              </div>
              <div className="col-span-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col justify-between">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    <Network className="w-3.5 h-3.5" /> Unified Platform
                  </div>
                  <h4 className="text-sm font-semibold text-zinc-900 dark:text-white mt-2">
                    20 modules. One connected workspace.
                  </h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                    Every form connects natively to relational tables, automated flows, AI assistants, and version control.
                  </p>
                </div>
                <Link
                  to="/register"
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Start building free <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Solutions Mega Menu */}
        {openMenu === "solutions" && (
          <div className="hidden lg:block absolute left-0 right-0 top-16 border-b border-zinc-200 dark:border-zinc-800 bg-white/98 dark:bg-zinc-950/98 shadow-xl">
            <div className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-4 gap-3">
              {SOLUTION_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.name}
                    href={item.to}
                    onClick={() => setOpenMenu(null)}
                    className="flex items-start gap-3 p-3 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-900 transition group"
                  >
                    <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-white">{item.name}</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{item.desc}</div>
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        )}

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-4 space-y-3">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <a href="/#demo" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 font-medium">Product Demo</a>
              <a href="/#solutions" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 font-medium">Solutions</a>
              <Link to="/templates" className="px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 font-medium">Templates</Link>
              <Link to="/pricing" className="px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 font-medium">Pricing</Link>
              <Link to="/docs" className="px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 font-medium">Developers</Link>
              <Link to="/security" className="px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 font-medium">Security</Link>
            </div>
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
              {user ? (
                <Link to="/app" className="w-full">
                  <Button className="w-full">Open Workspace</Button>
                </Link>
              ) : (
                <>
                  <Link to="/login" className="flex-1">
                    <Button variant="secondary" className="w-full">Sign in</Button>
                  </Link>
                  <Link to="/register" className="flex-1">
                    <Button className="w-full">Get Started Free</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-2 md:grid-cols-6 gap-8 text-sm">
          <div className="col-span-2 space-y-3">
            <Link to="/" className="inline-flex items-center gap-2">
              <div className="w-7 h-7 rounded-md bg-indigo-600 text-white font-bold text-sm flex items-center justify-center">
                a.
              </div>
              <span className="font-semibold tracking-tight text-zinc-950 dark:text-white">anvaya.</span>
              <span className="text-xs text-zinc-400">अन्वय</span>
            </Link>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-xs">
              Beyond Forms. Beyond Data. The intelligent forms, relational data studio, and workflow automation platform built for modern teams worldwide.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-900 dark:text-zinc-200">Product</div>
            <ul className="space-y-2 text-xs text-zinc-500 dark:text-zinc-400">
              <li><a href="/#demo" className="hover:text-zinc-900 dark:hover:text-white">Anvaya Studio</a></li>
              <li><a href="/#ai-architect" className="hover:text-zinc-900 dark:hover:text-white">AI Intelligence</a></li>
              <li><a href="/#data-studio" className="hover:text-zinc-900 dark:hover:text-white">Data Studio</a></li>
              <li><a href="/#workflows" className="hover:text-zinc-900 dark:hover:text-white">Flow Automation</a></li>
              <li><a href="/#digital-twin" className="hover:text-zinc-900 dark:hover:text-white">Simulation Lab</a></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-900 dark:text-zinc-200">Solutions</div>
            <ul className="space-y-2 text-xs text-zinc-500 dark:text-zinc-400">
              <li><Link to="/templates" className="hover:text-zinc-900 dark:hover:text-white">Templates & Blueprints</Link></li>
              <li><a href="/#integrations" className="hover:text-zinc-900 dark:hover:text-white">Integrations</a></li>
              <li><a href="/#solutions" className="hover:text-zinc-900 dark:hover:text-white">Operations & HR</a></li>
              <li><a href="/#solutions" className="hover:text-zinc-900 dark:hover:text-white">Agencies</a></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-900 dark:text-zinc-200">Developers</div>
            <ul className="space-y-2 text-xs text-zinc-500 dark:text-zinc-400">
              <li><Link to="/docs" className="hover:text-zinc-900 dark:hover:text-white">REST API & SDKs</Link></li>
              <li><Link to="/docs" className="hover:text-zinc-900 dark:hover:text-white">Webhooks & Events</Link></li>
              <li><Link to="/status" className="hover:text-zinc-900 dark:hover:text-white">System Status</Link></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-900 dark:text-zinc-200">Company</div>
            <ul className="space-y-2 text-xs text-zinc-500 dark:text-zinc-400">
              <li><Link to="/pricing" className="hover:text-zinc-900 dark:hover:text-white">Pricing</Link></li>
              <li><Link to="/security" className="hover:text-zinc-900 dark:hover:text-white">Security & Privacy</Link></li>
              <li><Link to="/register" className="hover:text-zinc-900 dark:hover:text-white">Create Free Account</Link></li>
              <li><Link to="/login" className="hover:text-zinc-900 dark:hover:text-white">Sign in</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-zinc-200/80 dark:border-zinc-800/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
            <span>© {new Date().getFullYear()} Anvaya (अन्वय). All rights reserved.</span>
            <div className="flex items-center gap-4">
              <Link to="/security" className="hover:text-zinc-900 dark:hover:text-white">Privacy</Link>
              <Link to="/security" className="hover:text-zinc-900 dark:hover:text-white">Terms</Link>
              <Link to="/status" className="hover:text-zinc-900 dark:hover:text-white">Status</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
