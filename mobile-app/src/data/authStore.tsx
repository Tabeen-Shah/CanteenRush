import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform } from "react-native";

export type AuthUser = {
  role: "student" | "staff" | "admin";
  name: string;
  studentId?: string; // only students have this
  staffId?: string; // only staff have this
  adminId?: string; // only the admin has this
  email?: string;
  contact?: string;
};

type AuthContextValue = {
  user: AuthUser | null; // null = nobody is logged in
  token: string | null; // the "pass" we show to the server in later requests
  ready: boolean; // false until the saved login (browser only) has been read
  signIn: (token: string, user: AuthUser) => void;
  updateUser: (patch: Partial<AuthUser>) => void; // e.g. after Edit Profile
  signOut: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY = "canteenrush-session";

// Browser only. sessionStorage belongs to ONE tab: a refresh keeps the login,
// but another tab (or a new visit) starts logged out, so roles never mix.
// On the phone the login stays in memory.
const webStorage = Platform.OS === "web" && typeof window !== "undefined" ? window.sessionStorage : null;

// Wrap the whole app with this once (in the root _layout.tsx)
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(webStorage === null);

  // Browser only: read the saved login once when the app opens
  useEffect(() => {
    if (!webStorage) return;
    try {
      const saved = webStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        setToken(parsed.token);
        setUser(parsed.user);
      }
    } catch {
      // a broken saved value is ignored
    }
    setReady(true);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      ready,
      signIn: (newToken, newUser) => {
        setToken(newToken);
        setUser(newUser);
        webStorage?.setItem(STORAGE_KEY, JSON.stringify({ token: newToken, user: newUser }));
      },
      updateUser: (patch) => {
        if (!user) return;
        const merged = { ...user, ...patch };
        setUser(merged);
        webStorage?.setItem(STORAGE_KEY, JSON.stringify({ token, user: merged }));
      },
      signOut: () => {
        setToken(null);
        setUser(null);
        webStorage?.removeItem(STORAGE_KEY);
      },
    }),
    [user, token, ready]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Use this hook in any screen to read the logged-in user
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}