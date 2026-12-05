import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { io, Socket } from "socket.io-client";
import {
  api,
  post,
  get,
  patch,
  setToken,
  refreshToken,
  onLogout,
  getToken,
} from "./api";

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  theme?: string;
  demo?: boolean;
  phone?: string;
}
interface AuthState {
  user: User | null;
  permissions: string[];
  profile: any;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  can: (resource: string, action: string) => boolean;
  setTheme: (t: "light" | "dark") => void;
  theme: "light" | "dark";
  socket: Socket | null;
  reloadMe: () => Promise<void>;
}
const Ctx = createContext<AuthState>(null as any);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [permissions, setPerms] = useState<string[]>([]);
  const [profile, setProfile] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [theme, setThemeState] = useState<"light" | "dark">(() =>
    (localStorage.getItem("ums-theme") as any) === "dark" ? "dark" : "light",
  );
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem("ums-theme", theme);
    } catch {
      /* private mode */
    }
  }, [theme]);
  const connectSocket = useCallback(() => {
    setSocket((s) => {
      s?.disconnect();
      return io({
        auth: { token: getToken() },
        transports: ["websocket", "polling"],
      });
    });
  }, []);
  const applySession = useCallback(
    async (d: any) => {
      setUser(d.user);
      setPerms(d.permissions || []);
      if (d.user.theme === "dark" || d.user.theme === "light")
        setThemeState(d.user.theme);
      const me = await get("/auth/me").catch(() => null);
      setProfile(me?.profile || {});
      connectSocket();
    },
    [connectSocket],
  );
  const clear = useCallback(() => {
    setToken(null);
    setUser(null);
    setPerms([]);
    setProfile({});
    setSocket((s) => {
      s?.disconnect();
      return null;
    });
  }, []);
  useEffect(() => {
    onLogout(clear);
    (async () => {
      const t = await refreshToken();
      if (t) {
        try {
          const me = await get("/auth/me");
          setUser(me.user);
          setPerms(me.permissions);
          setProfile(me.profile);
          if (me.user.theme) setThemeState(me.user.theme);
          connectSocket();
        } catch {
          clear();
        }
      }
      setLoading(false);
    })();
  }, []); // eslint-disable-line
  const login = async (email: string, password: string) => {
    const d = await post("/auth/login", { email, password });
    setToken(d.accessToken);
    await applySession(d);
  };
  const logout = async () => {
    try {
      await post("/auth/logout");
    } catch {
      /* ignore */
    }
    clear();
  };
  const can = (resource: string, action: string) =>
    permissions.includes(`${resource}:${action}`) ||
    permissions.includes(`*:${action}`);
  const setTheme = (t: "light" | "dark") => {
    setThemeState(t);
    if (user) patch("/auth/me", { theme: t }).catch(() => undefined);
  };
  const reloadMe = async () => {
    const me = await get("/auth/me");
    setUser(me.user);
    setProfile(me.profile);
  };
  return (
    <Ctx.Provider
      value={{
        user,
        permissions,
        profile,
        loading,
        login,
        logout,
        can,
        setTheme,
        theme,
        socket,
        reloadMe,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
