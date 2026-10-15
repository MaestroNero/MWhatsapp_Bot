import { useAuth } from "@/lib/auth";
export function usePermissions() {
  const { user } = useAuth();
  const canAdmin = user?.role === "admin" || user?.role === "super_admin";
  return { canAdmin, canManage: canAdmin || user?.role === "moderator" };
}
