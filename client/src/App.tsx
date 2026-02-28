import { Switch, Route, useLocation, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/lib/auth";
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
import LogsPage from "./pages/logs";
import AnalyticsPage from "./pages/analytics";
import WhatsAppPage from "./pages/whatsapp";
import BroadcastPage from "./pages/broadcast";
import ChatbotBuilderPage from "./pages/chatbot-builder";

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <div className="min-h-screen flex items-center justify-center">جاري التحميل...</div>;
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
      <Route path="/logs">{() => <ProtectedRoute component={LogsPage} />}</Route>
      <Route path="/analytics">{() => <ProtectedRoute component={AnalyticsPage} />}</Route>
      <Route path="/whatsapp">{() => <ProtectedRoute component={WhatsAppPage} />}</Route>
      <Route path="/broadcast">{() => <ProtectedRoute component={BroadcastPage} />}</Route>
      <Route path="/chatbot">{() => <ProtectedRoute component={ChatbotBuilderPage} />}</Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
