import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

export type AuthUser = {
  role: "student" | "staff" | "admin";
  name: string;
  studentId?: string; // only students have this
  staffId?: string; // only staff have this
  adminId?: string; // only the admin has this
  email?: string;
  contact?: string;
};

// The first screen of every role (login.tsx has the same list)
export const homeFor = (role: AuthUser["role"]) =>
  role === "staff" ? "/staff" : role === "admin" ? "/admin/dashboard" : "/home";

type AuthContextValue = {
  user: AuthUser | null; // null = nobody is logged in
  token: string | null; // the "pass" we show to the server in later requests
  ready: boolean; // false until the saved login has been read
  signIn: (token: string, user: AuthUser) => void;
  updateUser: (patch: Partial<AuthUser>) => void; // e.g. after Edit Profile
  signOut: () => void;
};

type Saved = { token: string; user: AuthUser };

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY = "canteenrush-session";

// Browser: sessionStorage belongs to ONE tab, so Student, Staff and Admin tabs never mix.
// Phone: the login is kept in the phone's secure storage, so the app remembers it after it is closed.
const webStorage = Platform.OS === "web" && typeof window !== "undefined" ? window.sessionStorage : null;

// True when the login token (JWT) is past its end time
function isExpired(token: string): boolean {
  try {
    let payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    payload += "=".repeat((4 - (payload.length % 4)) % 4);
    const data = JSON.parse(atob(payload));
    return typeof data.exp === "number" && data.exp * 1000 <= Date.now();
  } catch {
    return false; // if we cannot read it, the server will decide
  }
}

async function readSaved(): Promise<Saved | null> {
  try {
    const raw = webStorage ? webStorage.getItem(STORAGE_KEY) : await SecureStore.getItemAsync(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Saved;
    if (!saved.token || !saved.user || isExpired(saved.token)) {
      await clearSaved();
      return null;
    }
    return saved;
  } catch {
    return null; // a broken saved value is ignored
  }
}

async function writeSaved(saved: Saved) {
  try {
    const raw = JSON.stringify(saved);
    if (webStorage) webStorage.setItem(STORAGE_KEY, raw);
    else await SecureStore.setItemAsync(STORAGE_KEY, raw);
  } catch {
    // the login still works for this session
  }
}

async function clearSaved() {
  try {
    if (webStorage) webStorage.removeItem(STORAGE_KEY);
    else await SecureStore.deleteItemAsync(STORAGE_KEY);
  } catch {
    // nothing to remove
  }
}

// Wrap the whole app with this once (in the root _layout.tsx)
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  // Read the saved login once when the app opens
  useEffect(() => {
    readSaved().then((saved) => {
      if (saved) {
        setToken(saved.token);
        setUser(saved.user);
      }
      setReady(true);
    });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      ready,
      signIn: (newToken, newUser) => {
        setToken(newToken);
        setUser(newUser);
        writeSaved({ token: newToken, user: newUser });
      },
      updateUser: (patch) => {
        if (!user || !token) return;
        const merged = { ...user, ...patch };
        setUser(merged);
        writeSaved({ token, user: merged });
      },
      signOut: () => {
        setToken(null);
        setUser(null);
        clearSaved();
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