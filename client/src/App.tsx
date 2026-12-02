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
import { LocaleProvider, useLocale } from "@/lib/i18n";
import NotFound from "@/pages/not-found";

import Dashboard from "./pages/dashboard";
import Simulator from "./pages/simulator";
import LoginPage from "./pages/login";
import RegisterPage from "./pages/register";
import ForgotPasswordPage from "./pages/forgot-password";
import ResetPasswordPage from "./pages/reset-password";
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
import PublicHomePage from "./pages/public/home";
import { TermsPage, PrivacyPage, ContactPage } from "./pages/public/legal";
import {
  CustomerOverviewPage,
  CustomerWhatsAppPage,
  CustomerBillingPage,
  CustomerNotificationsPage,
  CustomerOnboardingPage,
  CustomerApiKeysPage,
  CustomerTeamPage,
} from "./pages/saas/customer-dashboard";
import {
  AdminOverviewPage,
  AdminCustomersPage,
  AdminPlansPage,
  AdminSubscriptionsPage,
  AdminPaymentsPage,
  AdminAnnouncementsPage,
  AdminActivityPage,
  AdminSettingsPage,
} from "./pages/saas/admin-dashboard";
// Unified inbox, channels and publishing load on demand.
const InboxPage = lazy(() => import("./pages/inbox"));
const ChannelsPage = lazy(() => import("./pages/channels"));
const PublishingPage = lazy(() => import("./pages/publishing"));

const ROLE_RANK: Record<string, number> = {
  super_admin: 100,
  admin: 80,
  moderator: 60,
  viewer: 40,
  customer: 20,
};

function ProtectedRoute({
  component: Component,
  minRole = "viewer",
  allowCustomer = false,
  platformAdminOnly = false,
}: {
  component: React.ComponentType;
  minRole?: string;
  allowCustomer?: boolean;
  platformAdminOnly?: boolean;
}) {
  const { user, isLoading, homePath } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background">
        <div className="w-10 h-10 border-3 border-primary/30 border-t-primary rounded-full animate-spin" />
        <span className="text-sm text-muted-foreground">جاري التحميل...</span>
      </div>
    );
  }
  if (!user) return <Redirect to="/login" />;
  if (platformAdminOnly && user.role !== "super_admin") {
    return <Redirect to={homePath} />;
  }
  if (user.role === "customer" && !allowCustomer) {
    return <Redirect to="/dashboard" />;
  }
  if ((ROLE_RANK[user.role] || 0) < (ROLE_RANK[minRole] || 0) && !(allowCustomer && user.role === "customer")) {
    return <Redirect to={homePath} />;
  }
  return <Component />;
}

function LoginRoute() {
  const { user, isLoading, homePath } = useAuth();
  if (isLoading) return null;
  if (user) return <Redirect to={homePath} />;
  return <LoginPage />;
}

function RegisterRoute() {
  const { user, isLoading, homePath } = useAuth();
  if (isLoading) return null;
  if (user) return <Redirect to={homePath} />;
  return <RegisterPage />;
}

function Router() {
  const [location] = useLocation();
  return (
    <PageErrorBoundary resetKey={location}>
    <Switch>
      {/* Public */}
      <Route path="/" component={PublicHomePage} />
      <Route path="/features" component={PublicHomePage} />
      <Route path="/pricing" component={PublicHomePage} />
      <Route path="/faq" component={PublicHomePage} />
      <Route path="/terms" component={TermsPage} />
      <Route path="/privacy" component={PrivacyPage} />
      <Route path="/contact" component={ContactPage} />
      <Route path="/login" component={LoginRoute} />
      <Route path="/register" component={RegisterRoute} />
      <Route path="/forgot-password" component={ForgotPasswordPage} />
      <Route path="/reset-password" component={ResetPasswordPage} />

      {/* Customer SaaS */}
      <Route path="/dashboard">{() => <ProtectedRoute component={CustomerOverviewPage} allowCustomer minRole="customer" />}</Route>
      <Route path="/dashboard/whatsapp">{() => <ProtectedRoute component={CustomerWhatsAppPage} allowCustomer minRole="customer" />}</Route>
      <Route path="/dashboard/billing">{() => <ProtectedRoute component={CustomerBillingPage} allowCustomer minRole="customer" />}</Route>
      <Route path="/dashboard/notifications">{() => <ProtectedRoute component={CustomerNotificationsPage} allowCustomer minRole="customer" />}</Route>
      <Route path="/dashboard/onboarding">{() => <ProtectedRoute component={CustomerOnboardingPage} allowCustomer minRole="customer" />}</Route>
      <Route path="/dashboard/api-keys">{() => <ProtectedRoute component={CustomerApiKeysPage} allowCustomer minRole="customer" />}</Route>
      <Route path="/dashboard/team">{() => <ProtectedRoute component={CustomerTeamPage} allowCustomer minRole="customer" />}</Route>

      {/* Super Admin */}
      <Route path="/admin">{() => <ProtectedRoute component={AdminOverviewPage} platformAdminOnly minRole="super_admin" />}</Route>
      <Route path="/admin/customers">{() => <ProtectedRoute component={AdminCustomersPage} platformAdminOnly minRole="super_admin" />}</Route>
      <Route path="/admin/plans">{() => <ProtectedRoute component={AdminPlansPage} platformAdminOnly minRole="super_admin" />}</Route>
      <Route path="/admin/subscriptions">{() => <ProtectedRoute component={AdminSubscriptionsPage} platformAdminOnly minRole="super_admin" />}</Route>
      <Route path="/admin/payments">{() => <ProtectedRoute component={AdminPaymentsPage} platformAdminOnly minRole="super_admin" />}</Route>
      <Route path="/admin/announcements">{() => <ProtectedRoute component={AdminAnnouncementsPage} platformAdminOnly minRole="super_admin" />}</Route>
      <Route path="/admin/activity">{() => <ProtectedRoute component={AdminActivityPage} platformAdminOnly minRole="super_admin" />}</Route>
      <Route path="/admin/settings">{() => <ProtectedRoute component={AdminSettingsPage} platformAdminOnly minRole="super_admin" />}</Route>

      {/* Legacy ops console (staff) — customers redirected to /dashboard */}
      <Route path="/app">{() => <ProtectedRoute component={Dashboard} />}</Route>
      <Route path="/simulator">{() => <ProtectedRoute component={Simulator} minRole="moderator" />}</Route>
      <Route path="/rules">{() => <ProtectedRoute component={RulesPage} />}</Route>
      <Route path="/templates">{() => <ProtectedRoute component={TemplatesPage} />}</Route>
      <Route path="/contacts">{() => <ProtectedRoute component={ContactsPage} />}</Route>
      <Route path="/security">{() => <ProtectedRoute component={SecurityPage} minRole="moderator" />}</Route>
      <Route path="/settings">{() => <ProtectedRoute component={SettingsPage} minRole="admin" />}</Route>
      <Route path="/bot-settings">{() => <ProtectedRoute component={BotSettingsPage} minRole="admin" allowCustomer />}</Route>
      <Route path="/telegram-settings">{() => <ProtectedRoute component={TelegramSettingsPage} minRole="admin" />}</Route>
      <Route path="/logs">{() => <ProtectedRoute component={LogsPage} minRole="moderator" />}</Route>
      <Route path="/analytics">{() => <ProtectedRoute component={AnalyticsPage} />}</Route>
      <Route path="/whatsapp">{() => <ProtectedRoute component={WhatsAppPage} minRole="moderator" allowCustomer />}</Route>
      <Route path="/broadcast">{() => <ProtectedRoute component={BroadcastPage} minRole="moderator" />}</Route>
      <Route path="/workflow">{() => <ProtectedRoute component={WorkflowBuilderPage} minRole="admin" />}</Route>
      <Route path="/ai-agents">{() => <ProtectedRoute component={AIAgentsPage} minRole="admin" />}</Route>
      <Route path="/inbox">{() => <ProtectedRoute component={InboxPage} />}</Route>
      <Route path="/publishing">{() => <ProtectedRoute component={PublishingPage} minRole="moderator" />}</Route>
      <Route path="/channels">{() => <ProtectedRoute component={ChannelsPage} minRole="moderator" />}</Route>
      <Route path="/conversations">{() => <ProtectedRoute component={ConversationsPage} allowCustomer />}</Route>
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

function AppSuspense({ children }: { children: React.ReactNode }) {
  const { t } = useLocale();
  return <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-muted-foreground" role="status">{t("loading")}</div>}>{children}</Suspense>;
}

function App() {
  return (
    <ThemeProvider defaultTheme="light">
      <LocaleProvider defaultLocale="en">
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <WhatsAppProvider>
              <RealtimeProvider>
                <TooltipProvider><ConfirmProvider>
                  <Toaster />
                  <AppSuspense><Router /></AppSuspense>
                </ConfirmProvider></TooltipProvider>
              </RealtimeProvider>
            </WhatsAppProvider>
          </AuthProvider>
        </QueryClientProvider>
      </LocaleProvider>
    </ThemeProvider>
  );
}

export default App;
