import React, { Suspense, lazy, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useAppStore } from "./stores/appStore";
import { PublicLayout } from "./components/layout/PublicLayout";
import { DashboardLayout } from "./components/layout/DashboardLayout";
import { ToastContainer } from "./components/ui/Primitives";

// Route-level code splitting for optimal initial JS bundle size
const LandingPage = lazy(() =>
  import("./pages/public/LandingPage").then((m) => ({ default: m.LandingPage }))
);
const LoginPage = lazy(() =>
  import("./pages/public/AuthPages").then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import("./pages/public/AuthPages").then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import("./pages/public/AuthPages").then((m) => ({ default: m.ForgotPasswordPage }))
);
const AcceptInvitePage = lazy(() =>
  import("./pages/public/AuthPages").then((m) => ({ default: m.AcceptInvitePage }))
);
const ProductPage = lazy(() =>
  import("./pages/public/PublicInfoPages").then((m) => ({ default: m.ProductPage }))
);
const PricingPage = lazy(() =>
  import("./pages/public/PublicInfoPages").then((m) => ({ default: m.PricingPage }))
);
const PublicTemplatesPage = lazy(() =>
  import("./pages/public/PublicInfoPages").then((m) => ({ default: m.PublicTemplatesPage }))
);
const DevelopersPublicPage = lazy(() =>
  import("./pages/public/PublicInfoPages").then((m) => ({ default: m.DevelopersPublicPage }))
);
const SystemStatusPage = lazy(() =>
  import("./pages/public/PublicInfoPages").then((m) => ({ default: m.SystemStatusPage }))
);
const TrustLegalPage = lazy(() =>
  import("./pages/public/PublicInfoPages").then((m) => ({ default: m.TrustLegalPage }))
);
const ContactPage = lazy(() =>
  import("./pages/public/PublicInfoPages").then((m) => ({ default: m.ContactPage }))
);
const PublicFormRendererPage = lazy(() =>
  import("./pages/public/PublicFormRendererPage").then((m) => ({ default: m.PublicFormRendererPage }))
);

const OverviewPage = lazy(() =>
  import("./pages/dashboard/OverviewPage").then((m) => ({ default: m.OverviewPage }))
);
const FormsListPage = lazy(() =>
  import("./pages/dashboard/FormsListPage").then((m) => ({ default: m.FormsListPage }))
);
const FormWorkspacePage = lazy(() =>
  import("./pages/dashboard/FormWorkspacePage").then((m) => ({ default: m.FormWorkspacePage }))
);
const DataStudioPage = lazy(() =>
  import("./pages/dashboard/DataStudioPage").then((m) => ({ default: m.DataStudioPage }))
);
const FlowStudioPage = lazy(() =>
  import("./pages/dashboard/FlowStudioPage").then((m) => ({ default: m.FlowStudioPage }))
);
const AIIntelligencePage = lazy(() =>
  import("./pages/dashboard/AIAndVoicePages").then((m) => ({ default: m.AIIntelligencePage }))
);
const VoiceFormsPage = lazy(() =>
  import("./pages/dashboard/AIAndVoicePages").then((m) => ({ default: m.VoiceFormsPage }))
);
const AIAgentsPage = lazy(() =>
  import("./pages/dashboard/AIAndVoicePages").then((m) => ({ default: m.AIAgentsPage }))
);

const InsightsPage = lazy(() =>
  import("./pages/dashboard/AnalyticsAndTestingPages").then((m) => ({ default: m.InsightsPage }))
);
const NetworkPage = lazy(() =>
  import("./pages/dashboard/AnalyticsAndTestingPages").then((m) => ({ default: m.NetworkPage }))
);
const SimulationHubPage = lazy(() =>
  import("./pages/dashboard/AnalyticsAndTestingPages").then((m) => ({ default: m.SimulationHubPage }))
);
const VersionsHubPage = lazy(() =>
  import("./pages/dashboard/AnalyticsAndTestingPages").then((m) => ({ default: m.VersionsHubPage }))
);
const ExperimentsHubPage = lazy(() =>
  import("./pages/dashboard/AnalyticsAndTestingPages").then((m) => ({ default: m.ExperimentsHubPage }))
);

const ApplicationsPage = lazy(() =>
  import("./pages/dashboard/BuildAndAssetsPages").then((m) => ({ default: m.ApplicationsPage }))
);
const BlueprintsPage = lazy(() =>
  import("./pages/dashboard/BuildAndAssetsPages").then((m) => ({ default: m.BlueprintsPage }))
);
const DocumentsPage = lazy(() =>
  import("./pages/dashboard/BuildAndAssetsPages").then((m) => ({ default: m.DocumentsPage }))
);
const FileManagerPage = lazy(() =>
  import("./pages/dashboard/BuildAndAssetsPages").then((m) => ({ default: m.FileManagerPage }))
);
const MarketplacePage = lazy(() =>
  import("./pages/dashboard/BuildAndAssetsPages").then((m) => ({ default: m.MarketplacePage }))
);

const DeveloperConsolePage = lazy(() =>
  import("./pages/dashboard/OrgAndGovernancePages").then((m) => ({ default: m.DeveloperConsolePage }))
);
const TeamPage = lazy(() =>
  import("./pages/dashboard/OrgAndGovernancePages").then((m) => ({ default: m.TeamPage }))
);
const AgencyPage = lazy(() =>
  import("./pages/dashboard/OrgAndGovernancePages").then((m) => ({ default: m.AgencyPage }))
);
const CustomDomainsPage = lazy(() =>
  import("./pages/dashboard/OrgAndGovernancePages").then((m) => ({ default: m.CustomDomainsPage }))
);
const PrivacyCenterPage = lazy(() =>
  import("./pages/dashboard/OrgAndGovernancePages").then((m) => ({ default: m.PrivacyCenterPage }))
);
const BillingPage = lazy(() =>
  import("./pages/dashboard/OrgAndGovernancePages").then((m) => ({ default: m.BillingPage }))
);
const SettingsPage = lazy(() =>
  import("./pages/dashboard/OrgAndGovernancePages").then((m) => ({ default: m.SettingsPage }))
);

const SuperAdminConsolePage = lazy(() =>
  import("./pages/admin/SuperAdminConsolePage").then((m) => ({ default: m.SuperAdminConsolePage }))
);

const RouteFallback: React.FC = () => (
  <div className="min-h-[45vh] flex items-center justify-center text-xs text-zinc-500">
    <div className="flex items-center gap-2">
      <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
      Loading module…
    </div>
  </div>
);

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, initialized } = useAppStore();
  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-400 text-xs">
        Initializing Anvaya...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

const SuperAdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, initialized } = useAppStore();
  if (!initialized) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.is_superuser) return <Navigate to="/app" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => {
  const initAuth = useAppStore((s) => s.initAuth);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  return (
    <BrowserRouter>
      <ToastContainer />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Public Marketing & Info */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/product" element={<ProductPage />} />
            <Route path="/features" element={<ProductPage />} />
            <Route path="/templates" element={<PublicTemplatesPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/developers" element={<DevelopersPublicPage />} />
            <Route path="/docs" element={<DevelopersPublicPage />} />
            <Route path="/status" element={<SystemStatusPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route
              path="/security"
              element={
                <TrustLegalPage
                  title="Security & Trust Architecture"
                  body="Anvaya enforces strict multi-tenant workspace isolation, RBAC, Fernet encryption for BYOK credentials, AST-only formula evaluation (zero eval/exec), SSRF protection for outbound webhooks, MIME-validated session-bound file uploads, and HMAC-verified payment webhooks."
                />
              }
            />
            <Route
              path="/privacy"
              element={
                <TrustLegalPage
                  title="Privacy Policy"
                  body="Anvaya collects only the data necessary to operate your workspaces, forms, and workflows. Workspace owners control response retention periods, IP anonymization, explicit respondent consent, and full account data export."
                />
              }
            />
            <Route
              path="/terms"
              element={
                <TrustLegalPage
                  title="Terms of Service"
                  body="Use Anvaya responsibly. Do not use general-purpose forms to collect account passwords, payment card credentials, or unlawful sensitive data. All paid plans are activated exclusively via verified server-side billing webhooks."
                />
              }
            />
          </Route>

          {/* Auth */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/invite/:token" element={<AcceptInvitePage />} />

          {/* Public Form Renderer */}
          <Route path="/f/:slug" element={<PublicFormRendererPage />} />

          {/* Authenticated Dashboard Ecosystem */}
          <Route
            path="/app"
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<OverviewPage />} />
            <Route path="forms" element={<FormsListPage />} />
            <Route path="forms/:id" element={<FormWorkspacePage />} />
            <Route path="ai" element={<AIIntelligencePage />} />
            <Route path="voice" element={<VoiceFormsPage />} />
            <Route path="data" element={<DataStudioPage />} />
            <Route path="flows" element={<FlowStudioPage />} />
            <Route path="insights" element={<InsightsPage />} />
            <Route path="network" element={<NetworkPage />} />
            <Route path="simulation" element={<SimulationHubPage />} />
            <Route path="versions" element={<VersionsHubPage />} />
            <Route path="experiments" element={<ExperimentsHubPage />} />
            <Route path="apps" element={<ApplicationsPage />} />
            <Route path="blueprints" element={<BlueprintsPage />} />
            <Route path="agents" element={<AIAgentsPage />} />
            <Route path="documents" element={<DocumentsPage />} />
            <Route path="files" element={<FileManagerPage />} />
            <Route path="marketplace" element={<MarketplacePage />} />
            <Route path="developers" element={<DeveloperConsolePage />} />
            <Route path="team" element={<TeamPage />} />
            <Route path="agency" element={<AgencyPage />} />
            <Route path="domains" element={<CustomDomainsPage />} />
            <Route path="privacy" element={<PrivacyCenterPage />} />
            <Route path="billing" element={<BillingPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          {/* Super Admin Console */}
          <Route
            path="/superadmin"
            element={
              <SuperAdminRoute>
                <SuperAdminConsolePage />
              </SuperAdminRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

export default App;
