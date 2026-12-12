import type { ReactNode } from "react";
import { Redirect } from "expo-router";
import { useAuth, type AuthUser } from "../data/authStore";

// Shows its content only to the given role. Everybody else is sent to the login screen.
export default function RoleGate({ role, children }: { role: AuthUser["role"]; children: ReactNode }) {
  const { user, ready } = useAuth();

  if (!ready) return null; // the saved login is still being read
  if (user?.role !== role) return <Redirect href="/login" />;

  return <>{children}</>;
}