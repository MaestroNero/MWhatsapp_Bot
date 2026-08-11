/** Thin helpers for SaaS endpoints */

async function req<T = any>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
  return data as T;
}

export const saasApi = {
  publicSettings: () => req("/api/public/settings"),
  publicPlans: () => req("/api/public/plans"),
  publicAnnouncements: () => req("/api/public/announcements"),
  register: (body: object) => req("/api/auth/register", { method: "POST", body: JSON.stringify(body) }),
  forgotPassword: (email: string) => req("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) }),
  resetPassword: (token: string, password: string) =>
    req("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) }),
  myDashboard: () => req("/api/saas/me/dashboard"),
  myUsage: () => req("/api/saas/me/usage"),
  mySubscription: () => req("/api/saas/me/subscription"),
  subscribe: (planId: number) => req("/api/saas/me/subscribe", { method: "POST", body: JSON.stringify({ planId }) }),
  myPayments: () => req("/api/saas/me/payments"),
  notifications: (unread?: boolean) => req(`/api/saas/notifications${unread ? "?unread=true" : ""}`),
  markNotifRead: (id: number) => req(`/api/saas/notifications/${id}/read`, { method: "POST" }),
  markAllNotifsRead: () => req("/api/saas/notifications/read-all", { method: "POST" }),
  waStatus: () => req("/api/saas/whatsapp/status"),
  waConnect: () => req("/api/saas/whatsapp/connect", { method: "POST" }),
  waConfig: () => req("/api/saas/whatsapp/config"),
  saveWaConfig: (provider: "web" | "cloud", cloud?: object) =>
    req("/api/saas/whatsapp/config", { method: "PUT", body: JSON.stringify({ provider, cloud }) }),
  onboarding: () => req("/api/saas/onboarding"),
  advanceOnboarding: (step: string) => req("/api/saas/onboarding", { method: "POST", body: JSON.stringify({ step }) }),
  apiKeys: () => req("/api/saas/api-keys"),
  createApiKey: (name: string) => req("/api/saas/api-keys", { method: "POST", body: JSON.stringify({ name }) }),
  revokeApiKey: (id: number) => req(`/api/saas/api-keys/${id}`, { method: "DELETE" }),
  team: () => req("/api/saas/team"),
  inviteTeam: (email: string, role = "member") =>
    req("/api/saas/team/invite", { method: "POST", body: JSON.stringify({ email, role }) }),
  adminOverview: () => req("/api/admin/overview"),
  adminCustomers: (search?: string) => req(`/api/admin/customers${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  patchCustomer: (id: number, body: object) => req(`/api/admin/customers/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  adminPlans: () => req("/api/admin/plans"),
  createPlan: (body: object) => req("/api/admin/plans", { method: "POST", body: JSON.stringify(body) }),
  updatePlan: (id: number, body: object) => req(`/api/admin/plans/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deletePlan: (id: number) => req(`/api/admin/plans/${id}`, { method: "DELETE" }),
  adminSubscriptions: (status?: string) => req(`/api/admin/subscriptions${status ? `?status=${status}` : ""}`),
  adminPayments: (status?: string) => req(`/api/admin/payments${status ? `?status=${status}` : ""}`),
  paymentStatus: (id: number, status: string, notes?: string) =>
    req(`/api/admin/payments/${id}/status`, { method: "POST", body: JSON.stringify({ status, notes }) }),
  adminAnnouncements: () => req("/api/admin/announcements"),
  createAnnouncement: (body: object) => req("/api/admin/announcements", { method: "POST", body: JSON.stringify(body) }),
  updateAnnouncement: (id: number, body: object) => req(`/api/admin/announcements/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteAnnouncement: (id: number) => req(`/api/admin/announcements/${id}`, { method: "DELETE" }),
  adminSettings: () => req("/api/admin/settings"),
  saveSettings: (body: object) => req("/api/admin/settings", { method: "PUT", body: JSON.stringify(body) }),
  adminActivity: (category?: string) => req(`/api/admin/activity${category ? `?category=${category}` : ""}`),
};
