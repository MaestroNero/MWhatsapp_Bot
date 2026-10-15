import { lazy, Suspense } from "react";
import { ConfirmProvider } from "@/components/confirm-dialog";
import { Switch, Route, Redirect, useLocation } from "wouter";
import { PageErrorBoundary } from "@/components/error-boundary";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/lib/auth";
import { WhatsAppProvider } from "@/hooks/use-whatsapp";
import { useRealtimeSync } from "@/hooks/use-websocket";
import { ThemeProvider } from "@/lib/theme-provider";
import NotFound from "@/pages/not-found";

// Pages
const Dashboard = lazy(() => import("./pages/dashboard"));
const Simulator = lazy(() => import("./pages/simulator"));
const LoginPage = lazy(() => import("./pages/login"));
const RulesPage = lazy(() => import("./pages/rules"));
const TemplatesPage = lazy(() => import("./pages/templates"));
const ContactsPage = lazy(() => import("./pages/contacts"));
const SecurityPage = lazy(() => import("./pages/security"));
const SettingsPage = lazy(() => import("./pages/settings"));
const BotSettingsPage = lazy(() => import("./pages/bot-settings"));
const TelegramSettingsPage = lazy(() => import("./pages/telegram-settings"));
const LogsPage = lazy(() => import("./pages/logs"));
const AnalyticsPage = lazy(() => import("./pages/analytics"));
const WhatsAppPage = lazy(() => import("./pages/whatsapp"));
const BroadcastPage = lazy(() => import("./pages/broadcast"));
const WorkflowBuilderPage = lazy(() => import("./pages/workflow-builder"));
const AIAgentsPage = lazy(() => import("./pages/ai-agents"));
const ConversationsPage = lazy(() => import("./pages/conversations"));
const ScheduledMessagesPage = lazy(() => import("./pages/scheduled-messages"));
const InboxPage = lazy(() => import("./pages/inbox"));
const ChannelsPage = lazy(() => import("./pages/channels"));
const PublishingPage = lazy(() => import("./pages/publishing"));

const ROLE_RANK: Record<string, number> = { super_admin: 4, admin: 3, moderator: 2, viewer: 1 };

function ProtectedRoute({
  component: Component,
  minRole = "viewer",
}: {
  component: React.ComponentType;
  minRole?: string;
}) {
  const { user, isLoading } = useAuth();
  if (isLoading) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background">
      <div className="w-10 h-10 border-3 border-primary/30 border-t-primary rounded-full animate-spin" />
      <span className="text-sm text-muted-foreground">جاري التحميل...</span>
    </div>
  );
  if (!user) return <Redirect to="/login" />;
  if ((ROLE_RANK[user.role] || 0) < (ROLE_RANK[minRole] || 0)) {
    return <Redirect to="/" />;
  }
  return <Component />;
}

function LoginRoute() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (user) return <Redirect to="/" />;
  return <LoginPage />;
}

function Router() {
  const [location] = useLocation();
  return (
    <PageErrorBoundary resetKey={location}>
    <Switch>
      <Route path="/login" component={LoginRoute} />
      <Route path="/">{() => <ProtectedRoute component={Dashboard} />}</Route>
      <Route path="/simulator">{() => <ProtectedRoute component={Simulator} minRole="moderator" />}</Route>
      <Route path="/rules">{() => <ProtectedRoute component={RulesPage} />}</Route>
      <Route path="/templates">{() => <ProtectedRoute component={TemplatesPage} />}</Route>
      <Route path="/contacts">{() => <ProtectedRoute component={ContactsPage} />}</Route>
      <Route path="/security">{() => <ProtectedRoute component={SecurityPage} minRole="moderator" />}</Route>
      <Route path="/settings">{() => <ProtectedRoute component={SettingsPage} minRole="admin" />}</Route>
      <Route path="/bot-settings">{() => <ProtectedRoute component={BotSettingsPage} minRole="admin" />}</Route>
      <Route path="/telegram-settings">{() => <ProtectedRoute component={TelegramSettingsPage} minRole="admin" />}</Route>
      <Route path="/logs">{() => <ProtectedRoute component={LogsPage} minRole="moderator" />}</Route>
      <Route path="/analytics">{() => <ProtectedRoute component={AnalyticsPage} />}</Route>
      <Route path="/whatsapp">{() => <ProtectedRoute component={WhatsAppPage} minRole="moderator" />}</Route>
      <Route path="/broadcast">{() => <ProtectedRoute component={BroadcastPage} minRole="moderator" />}</Route>
      <Route path="/workflow">{() => <ProtectedRoute component={WorkflowBuilderPage} minRole="admin" />}</Route>
      <Route path="/ai-agents">{() => <ProtectedRoute component={AIAgentsPage} minRole="admin" />}</Route>
      <Route path="/inbox">{() => <ProtectedRoute component={InboxPage} />}</Route>
      <Route path="/publishing">{() => <ProtectedRoute component={PublishingPage} minRole="moderator" />}</Route>
      <Route path="/channels">{() => <ProtectedRoute component={ChannelsPage} minRole="moderator" />}</Route>
      <Route path="/conversations">{() => <ProtectedRoute component={ConversationsPage} />}</Route>
      <Route path="/scheduled">{() => <ProtectedRoute component={ScheduledMessagesPage} minRole="moderator" />}</Route>
      <Route component={NotFound} />
    </Switch>
    </PageErrorBoundary>
  );
}

function RealtimeProvider({ children }: { children: React.ReactNode }) {
  useRealtimeSync();
  return <>{children}</>;
}

function App() {
  return (
    <ThemeProvider defaultTheme="light">
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <WhatsAppProvider>
            <RealtimeProvider>
              <TooltipProvider><ConfirmProvider>
                <Toaster />
                <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-muted-foreground" role="status">جارٍ فتح الصفحة…</div>}><Router /></Suspense>
              </ConfirmProvider></TooltipProvider>
            </RealtimeProvider>
          </WhatsAppProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
