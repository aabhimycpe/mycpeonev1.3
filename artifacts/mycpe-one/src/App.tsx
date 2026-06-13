import { useEffect } from "react";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { homeRouteForUser } from "@/lib/home-route";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CandidateQuickViewProvider } from "@/components/candidate-quick-view-dialog";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import { Layout, AdminLayout } from "@/components/layout";
import { AuthProvider } from "@/lib/auth-context";
import { AuthGate, ModuleGate, RoleGate } from "@/components/auth-gate";

import LoginPage from "@/pages/login";
import RegisterPage from "@/pages/register";
import ClientRegisterPage from "@/pages/client-register";
import { PortalLayout } from "@/components/portal-layout";
import PortalJobsPage from "@/pages/portal/jobs";
import PortalJobDetailPage from "@/pages/portal/job-detail";
import PortalApplicationsPage from "@/pages/portal/applications";
import PortalAssessmentPage from "@/pages/portal/assessment";
import PortalProfilePage from "@/pages/portal/profile";
import { ClientLayout } from "@/components/client-layout";
import ClientMarketplacePage from "@/pages/client/marketplace";
import ClientCandidateDetailPage from "@/pages/client/candidate-detail";
import ClientShortlistPage from "@/pages/client/shortlist";
import ClientInterviewsPage from "@/pages/client/interviews";
import ClientAccountPage from "@/pages/client/account";
import HomePage from "@/pages/home";
import Dashboard from "@/pages/dashboard";
import JobsList from "@/pages/jobs";
import NewJob from "@/pages/jobs-new";
import EditJob from "@/pages/jobs-edit";
import JobDetail from "@/pages/job-detail";
import CandidatesList from "@/pages/candidates";
import NewCandidate from "@/pages/candidates-new";
import CandidateDetail from "@/pages/candidate-detail";
import Pipeline from "@/pages/pipeline";
import ModuleComingSoon from "@/pages/module-coming-soon";
import {
  HrDashboard,
  LdDashboard,
  FinanceDashboard,
} from "@/pages/department-dashboard";
import Settings from "@/pages/settings";
import LdQuestionBankPage from "@/pages/ld-question-bank";
import LdSimulationsPage from "@/pages/ld-simulations";
import UsersPage from "@/pages/users";
import DepartmentsPage from "@/pages/departments";
import IndustriesPage from "@/pages/industries";
import MarketplacePage from "@/pages/marketplace";
import ClientsPage from "@/pages/clients";
import { DepartmentGeneric } from "@/pages/department-generic";
import AgentsPage from "@/pages/agents";
import AgentsLibraryPage from "@/pages/agents-library";
import AgentsIntegrationsPage from "@/pages/agents-integrations";
import AgentsMessageTemplatesPage from "@/pages/agents-message-templates";
import AgentConversationsPage from "@/pages/agent-conversations";
import WorkflowsPage from "@/pages/workflows";
import WorkflowBuilderPage from "@/pages/workflow-builder";
import WorkflowRunsPage from "@/pages/workflow-runs";
import { AgentSettingsShell } from "@/pages/agent-settings";
import AiHubPage from "@/pages/ai-hub";
import AdminConsole from "@/pages/admin-console";
import AdminApiKeys from "@/pages/admin-api-keys";
import AdminDatabase from "@/pages/admin-database";
import ActivityPage from "@/pages/activity";
import AiCommunicationConversationPage from "@/pages/ai-communication-conversation";
import AiCommunicationProfilingPage from "@/pages/ai-communication-profiling";
import AiCommunicationProfileDetailPage from "@/pages/ai-communication-profile-detail";
import AiCommunicationTriagePage from "@/pages/ai-communication-triage";
import { AiCommunicationShell } from "@/components/ai-communication/shell";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

// "/" is now a neutral redirect dispatcher. Business admins go to the Home
// overview, members to their first enabled module, superadmins to the console.
// The recruitment dashboard lives at its own /recruitment route.
function RootRoute() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  useEffect(() => {
    if (user) {
      const target = homeRouteForUser(user);
      if (target !== "/") setLocation(target, { replace: true });
    }
  }, [user, setLocation]);
  return null;
}

// Redirect helper that preserves the current query string. Used for legacy
// /agents/* URLs (including the Microsoft 365 OAuth callback which redirects
// to /agents/integrations?ms365=...).
function RedirectTo({ to }: { to: string }) {
  const [, setLocation] = useLocation();
  useEffect(() => {
    const search = typeof window !== "undefined" ? window.location.search : "";
    setLocation(to + search, { replace: true });
  }, [to, setLocation]);
  return null;
}

// Role-aware default landing for /agent-settings: admins see My Agents,
// members see Workflows (which is open to all roles).
function AgentSettingsIndexRedirect() {
  const { user } = useAuth();
  const target =
    user?.role === "business_admin"
      ? "/agent-settings/agents"
      : "/agent-settings/workflows";
  return <RedirectTo to={target} />;
}

function BusinessApp() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={RootRoute} />
        <Route path="/home">
          <RoleGate role="business_admin">
            <HomePage />
          </RoleGate>
        </Route>
        <Route path="/recruitment">
          <ModuleGate moduleKey="recruitment">
            <Dashboard />
          </ModuleGate>
        </Route>
        <Route path="/jobs">
          <ModuleGate moduleKey="recruitment">
            <JobsList />
          </ModuleGate>
        </Route>
        <Route path="/jobs/new">
          <ModuleGate moduleKey="recruitment">
            <NewJob />
          </ModuleGate>
        </Route>
        <Route path="/jobs/:id/edit">
          <ModuleGate moduleKey="recruitment">
            <EditJob />
          </ModuleGate>
        </Route>
        <Route path="/jobs/:id">
          <ModuleGate moduleKey="recruitment">
            <JobDetail />
          </ModuleGate>
        </Route>
        <Route path="/candidates">
          <ModuleGate moduleKey="recruitment">
            <CandidatesList />
          </ModuleGate>
        </Route>
        <Route path="/candidates/new">
          <ModuleGate moduleKey="recruitment">
            <NewCandidate />
          </ModuleGate>
        </Route>
        <Route path="/candidates/:id">
          <ModuleGate moduleKey="recruitment">
            <CandidateDetail />
          </ModuleGate>
        </Route>
        <Route path="/pipeline">
          <ModuleGate moduleKey="recruitment">
            <Pipeline />
          </ModuleGate>
        </Route>
        <Route path="/activity">
          <ModuleGate moduleKey="recruitment">
            <ActivityPage />
          </ModuleGate>
        </Route>

        <Route path="/hr">
          <ModuleGate moduleKey="hr">
            <HrDashboard />
          </ModuleGate>
        </Route>
        <Route path="/ld">
          <ModuleGate moduleKey="ld">
            <LdDashboard />
          </ModuleGate>
        </Route>
        <Route path="/ld/question-bank">
          <ModuleGate moduleKey="ld">
            <LdQuestionBankPage />
          </ModuleGate>
        </Route>
        <Route path="/ld/simulations">
          <ModuleGate moduleKey="ld">
            <LdSimulationsPage />
          </ModuleGate>
        </Route>
        <Route path="/finance">
          <ModuleGate moduleKey="finance">
            <FinanceDashboard />
          </ModuleGate>
        </Route>
        {/* Legacy per-module conversations URLs now redirect to the module
            dashboard, which hosts the inline chat composer. Query string
            (e.g. ?agent=Onboarding+Agent) is preserved by RedirectTo. */}
        <Route path="/hr/conversations">
          <RedirectTo to="/hr" />
        </Route>
        <Route path="/ld/conversations">
          <RedirectTo to="/ld" />
        </Route>
        <Route path="/finance/conversations">
          <RedirectTo to="/finance" />
        </Route>
        <Route path="/hr/workflows">
          <ModuleGate moduleKey="hr">
            <WorkflowsPage />
          </ModuleGate>
        </Route>
        <Route path="/ld/workflows">
          <ModuleGate moduleKey="ld">
            <WorkflowsPage />
          </ModuleGate>
        </Route>
        <Route path="/finance/workflows">
          <ModuleGate moduleKey="finance">
            <WorkflowsPage />
          </ModuleGate>
        </Route>
        {/* HR is now a real module at /hr; keep IT as a coming-soon placeholder. */}
        <Route path="/modules/it" component={ModuleComingSoon} />

        <Route path="/users">
          <RoleGate role="business_admin">
            <UsersPage />
          </RoleGate>
        </Route>

        <Route path="/departments">
          <RoleGate role="business_admin">
            <DepartmentsPage />
          </RoleGate>
        </Route>

        <Route path="/marketplace">
          <ModuleGate moduleKey="recruitment">
            <MarketplacePage />
          </ModuleGate>
        </Route>
        <Route path="/clients">
          <ModuleGate moduleKey="recruitment">
            <RoleGate role="business_admin">
              <ClientsPage />
            </RoleGate>
          </ModuleGate>
        </Route>
        <Route path="/industries">
          <ModuleGate moduleKey="recruitment">
            <RoleGate role="business_admin">
              <IndustriesPage />
            </RoleGate>
          </ModuleGate>
        </Route>

        {/* Custom (business-defined) departments. Generic only — gated on the
            department key, which doubles as the per-user entitlement. */}
        <Route path="/dept/:key">
          {(params) => (
            <ModuleGate moduleKey={params.key}>
              <DepartmentGeneric deptKey={params.key} />
            </ModuleGate>
          )}
        </Route>

        {/* Copilot — promoted out of the AI Agents module into a global tool */}
        <Route path="/copilot" component={AgentConversationsPage} />

        {/* AI Hub — launcher page for all AI tools */}
        <Route path="/ai-hub" component={AiHubPage} />

        {/* Agent Settings — admin/operator surface for agents, workflows,
            templates and integrations. */}
        <Route path="/agent-settings">
          <AgentSettingsIndexRedirect />
        </Route>
        <Route path="/agent-settings/agents">
          <AgentSettingsShell>
            <RoleGate role="business_admin">
              <AgentsPage />
            </RoleGate>
          </AgentSettingsShell>
        </Route>
        <Route path="/agent-settings/library">
          <AgentSettingsShell>
            <RoleGate role="business_admin">
              <AgentsLibraryPage />
            </RoleGate>
          </AgentSettingsShell>
        </Route>
        <Route path="/agent-settings/workflows">
          <AgentSettingsShell>
            <WorkflowsPage />
          </AgentSettingsShell>
        </Route>
        <Route path="/agent-settings/workflows/new">
          <AgentSettingsShell>
            <RoleGate role="business_admin">
              <WorkflowBuilderPage />
            </RoleGate>
          </AgentSettingsShell>
        </Route>
        <Route path="/agent-settings/workflows/:id/runs">
          <AgentSettingsShell>
            <WorkflowRunsPage />
          </AgentSettingsShell>
        </Route>
        <Route path="/agent-settings/workflows/:id">
          <AgentSettingsShell>
            <RoleGate role="business_admin">
              <WorkflowBuilderPage />
            </RoleGate>
          </AgentSettingsShell>
        </Route>
        <Route path="/agent-settings/templates">
          <RedirectTo to="/ai-communication/templates" />
        </Route>
        <Route path="/agent-settings/integrations">
          <AgentSettingsShell>
            <AgentsIntegrationsPage />
          </AgentSettingsShell>
        </Route>

        {/* Legacy /agents/* redirects. The Microsoft 365 OAuth callback on
            the API server still redirects to /agents/integrations?ms365=...,
            so these must preserve the query string. */}
        <Route path="/agents/conversations">
          <RedirectTo to="/copilot" />
        </Route>
        <Route path="/agents/integrations">
          <RedirectTo to="/agent-settings/integrations" />
        </Route>
        <Route path="/agents/message-templates">
          <RedirectTo to="/ai-communication/templates" />
        </Route>
        <Route path="/agents/workflows/new">
          <RedirectTo to="/agent-settings/workflows/new" />
        </Route>
        <Route path="/agents/workflows/:id/runs">
          {(params) => (
            <RedirectTo to={`/agent-settings/workflows/${params.id}/runs`} />
          )}
        </Route>
        <Route path="/agents/workflows/:id">
          {(params) => (
            <RedirectTo to={`/agent-settings/workflows/${params.id}`} />
          )}
        </Route>
        <Route path="/agents/workflows">
          <RedirectTo to="/agent-settings/workflows" />
        </Route>
        <Route path="/agents">
          <RedirectTo to="/agent-settings/agents" />
        </Route>

        {/* AI Communication — cross-module, not gated on any single module */}
        <Route path="/ai-communication">
          <RedirectTo to="/ai-communication/triage" />
        </Route>
        <Route path="/ai-communication/triage">
          <AiCommunicationShell>
            <AiCommunicationTriagePage />
          </AiCommunicationShell>
        </Route>
        <Route path="/ai-communication/conversation">
          <AiCommunicationShell>
            <AiCommunicationConversationPage />
          </AiCommunicationShell>
        </Route>
        <Route path="/ai-communication/profiling/:contactId">
          <AiCommunicationShell>
            <AiCommunicationProfileDetailPage />
          </AiCommunicationShell>
        </Route>
        <Route path="/ai-communication/profiling">
          <AiCommunicationShell>
            <AiCommunicationProfilingPage />
          </AiCommunicationShell>
        </Route>
        <Route path="/ai-communication/templates">
          <AiCommunicationShell>
            <RoleGate role="business_admin">
              <AgentsMessageTemplatesPage />
            </RoleGate>
          </AiCommunicationShell>
        </Route>

        <Route path="/settings" component={Settings} />

        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

// Candidate-facing portal. Confined to /portal/* and only accessible to users
// with the "candidate" role (AuthGate handles the redirect both ways). Uses its
// own PortalLayout shell with distinct branding from the internal app.
function PortalApp() {
  return (
    <PortalLayout>
      <Switch>
        <Route path="/jobs/:id" component={PortalJobDetailPage} />
        <Route path="/jobs" component={PortalJobsPage} />
        <Route path="/applications/:id/assessment" component={PortalAssessmentPage} />
        <Route path="/applications" component={PortalApplicationsPage} />
        <Route path="/profile" component={PortalProfilePage} />
        <Route path="/">
          <RootPortalRedirect />
        </Route>
        <Route component={NotFound} />
      </Switch>
    </PortalLayout>
  );
}

function RootPortalRedirect() {
  const [, setLocation] = useLocation();
  useEffect(() => {
    setLocation("/jobs", { replace: true });
  }, [setLocation]);
  return null;
}

// External client-company portal. Confined to /client/* and only accessible to
// users with the "client" role (AuthGate handles redirects both ways). Uses its
// own ClientLayout shell with distinct branding from the internal app and the
// candidate portal.
function ClientApp() {
  return (
    <ClientLayout>
      <Switch>
        <Route path="/marketplace/:id" component={ClientCandidateDetailPage} />
        <Route path="/marketplace" component={ClientMarketplacePage} />
        <Route path="/shortlist" component={ClientShortlistPage} />
        <Route path="/interviews" component={ClientInterviewsPage} />
        <Route path="/account" component={ClientAccountPage} />
        <Route path="/">
          <RootClientRedirect />
        </Route>
        <Route component={NotFound} />
      </Switch>
    </ClientLayout>
  );
}

function RootClientRedirect() {
  const [, setLocation] = useLocation();
  useEffect(() => {
    setLocation("/marketplace", { replace: true });
  }, [setLocation]);
  return null;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={LoginPage} />
      <Route path="/register" component={RegisterPage} />
      <Route path="/client-register" component={ClientRegisterPage} />

      <Route path="/portal" nest>
        <AuthGate require="candidate">
          <PortalApp />
        </AuthGate>
      </Route>

      <Route path="/client" nest>
        <AuthGate require="client">
          <ClientApp />
        </AuthGate>
      </Route>

      <Route path="/admin/api-keys">
        <AuthGate require="superadmin">
          <AdminLayout>
            <AdminApiKeys />
          </AdminLayout>
        </AuthGate>
      </Route>

      <Route path="/admin/database">
        <AuthGate require="superadmin">
          <AdminLayout>
            <AdminDatabase />
          </AdminLayout>
        </AuthGate>
      </Route>

      <Route path="/admin">
        <AuthGate require="superadmin">
          <AdminLayout>
            <AdminConsole />
          </AdminLayout>
        </AuthGate>
      </Route>

      <Route>
        <AuthGate require="business">
          <BusinessApp />
        </AuthGate>
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <CandidateQuickViewProvider>
              <Router />
            </CandidateQuickViewProvider>
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
