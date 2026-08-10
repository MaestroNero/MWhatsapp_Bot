import { Switch, Route, Redirect } from "wouter";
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
import Dashboard from "./pages/dashboard";
import Simulator from "./pages/simulator";
import LoginPage from "./pages/login";
import RulesPage from "./pages/rules";
import TemplatesPage from "./pages/templates";
import ContactsPage from "./pages/contacts";
import SecurityPage from "./pages/security";
import SettingsPage from "./pages/settings";
import BotSettingsPage from "./pages/bot-settings";
import TelegramSettingsPage from "./pages/telegram-settings";
import LogsPage from "./pages/logs";
import AnalyticsPage from "./pages/analytics";
import WhatsAppPage from "./pages/whatsapp";
import BroadcastPage from "./pages/broadcast";
import WorkflowBuilderPage from "./pages/workflow-builder";
import AIAgentsPage from "./pages/ai-agents";
import ConversationsPage from "./pages/conversations";
import ScheduledMessagesPage from "./pages/scheduled-messages";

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
  return (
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
      <Route path="/conversations">{() => <ProtectedRoute component={ConversationsPage} />}</Route>
      <Route path="/scheduled">{() => <ProtectedRoute component={ScheduledMessagesPage} minRole="moderator" />}</Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function RealtimeProvider({ children }: { children: React.ReactNode }) {
  useRealtimeSync();
  return <>{children}</>;
}

function App() {
  return (
    <ThemeProvider defaultTheme="dark">
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <WhatsAppProvider>
            <RealtimeProvider>
              <TooltipProvider>
                <Toaster />
                <Router />
              </TooltipProvider>
            </RealtimeProvider>
          </WhatsAppProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
