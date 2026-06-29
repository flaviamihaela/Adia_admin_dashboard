import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

interface AuthState {
  token: string | null;
  email: string | null;
  name: string | null;
  picture: string | null;
}

interface AuthContextValue extends AuthState {
  login: (token: string, profile: { email: string; name?: string; picture?: string }) => void;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY = "adia_admin_auth";

function loadStored(): AuthState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { token: null, email: null, name: null, picture: null };
    return JSON.parse(raw) as AuthState;
  } catch {
    return { token: null, email: null, name: null, picture: null };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(loadStored);

  const login = useCallback(
    (token: string, profile: { email: string; name?: string; picture?: string }) => {
      const next = {
        token,
        email: profile.email,
        name: profile.name ?? null,
        picture: profile.picture ?? null,
      };
      setState(next);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    },
    []
  );

  const logout = useCallback(() => {
    setState({ token: null, email: null, name: null, picture: null });
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      login,
      logout,
      isAuthenticated: !!state.token,
    }),
    [state, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
