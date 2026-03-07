import { Switch, Route, useLocation, Redirect } from "wouter";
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
import ChatbotBuilderPage from "./pages/chatbot-builder";
import WorkflowBuilderPage from "./pages/workflow-builder";
import AIAgentsPage from "./pages/ai-agents";
import ConversationsPage from "./pages/conversations";
import ScheduledMessagesPage from "./pages/scheduled-messages";

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background">
      <div className="w-10 h-10 border-3 border-primary/30 border-t-primary rounded-full animate-spin" />
      <span className="text-sm text-muted-foreground">جاري التحميل...</span>
    </div>
  );
  if (!user) return <Redirect to="/login" />;
  return <Component />;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={LoginPage} />
      <Route path="/">{() => <ProtectedRoute component={Dashboard} />}</Route>
      <Route path="/simulator">{() => <ProtectedRoute component={Simulator} />}</Route>
      <Route path="/rules">{() => <ProtectedRoute component={RulesPage} />}</Route>
      <Route path="/templates">{() => <ProtectedRoute component={TemplatesPage} />}</Route>
      <Route path="/contacts">{() => <ProtectedRoute component={ContactsPage} />}</Route>
      <Route path="/security">{() => <ProtectedRoute component={SecurityPage} />}</Route>
      <Route path="/settings">{() => <ProtectedRoute component={SettingsPage} />}</Route>
      <Route path="/bot-settings">{() => <ProtectedRoute component={BotSettingsPage} />}</Route>
      <Route path="/telegram-settings">{() => <ProtectedRoute component={TelegramSettingsPage} />}</Route>
      <Route path="/logs">{() => <ProtectedRoute component={LogsPage} />}</Route>
      <Route path="/analytics">{() => <ProtectedRoute component={AnalyticsPage} />}</Route>
      <Route path="/whatsapp">{() => <ProtectedRoute component={WhatsAppPage} />}</Route>
      <Route path="/broadcast">{() => <ProtectedRoute component={BroadcastPage} />}</Route>
      <Route path="/chatbot">{() => <ProtectedRoute component={ChatbotBuilderPage} />}</Route>
      <Route path="/workflow">{() => <ProtectedRoute component={WorkflowBuilderPage} />}</Route>
      <Route path="/ai-agents">{() => <ProtectedRoute component={AIAgentsPage} />}</Route>
      <Route path="/conversations">{() => <ProtectedRoute component={ConversationsPage} />}</Route>
      <Route path="/scheduled">{() => <ProtectedRoute component={ScheduledMessagesPage} />}</Route>
      <Route component={NotFound} />
    </Switch>
  );
}

// Global real-time sync component - connects WebSocket and auto-invalidates query cache
function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { isConnected } = useRealtimeSync();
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
