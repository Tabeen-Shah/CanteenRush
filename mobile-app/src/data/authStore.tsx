import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export type AuthUser = {
  role: "student" | "staff" | "admin";
  name: string;
  studentId?: string; // only students have this
  staffId?: string; // only staff have this
  adminId?: string; // only the admin has this
  email?: string;
};

type AuthContextValue = {
  user: AuthUser | null; // null = nobody is logged in
  token: string | null; // the "pass" we show to the server in later requests
  signIn: (token: string, user: AuthUser) => void;
  signOut: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

// Wrap the whole app with this once (in the root _layout.tsx)
export function AuthProvider({ children }: { children: ReactNode }) {
  // Kept in memory only: the student logs in again when the app is closed.
  // TODO: save the token on the phone later so the login is remembered.
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      signIn: (newToken, newUser) => {
        setToken(newToken);
        setUser(newUser);
      },
      signOut: () => {
        setToken(null);
        setUser(null);
      },
    }),
    [user, token]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Use this hook in any screen to read the logged-in student
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}