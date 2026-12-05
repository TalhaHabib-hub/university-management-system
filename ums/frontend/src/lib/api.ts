import axios, { AxiosError } from "axios";
export const api = axios.create({ baseURL: "/api", withCredentials: true });
let accessToken: string | null = null;
let onAuthLost: (() => void) | null = null;
export const setToken = (t: string | null) => {
  accessToken = t;
};
export const getToken = () => accessToken;
export const onLogout = (fn: () => void) => {
  onAuthLost = fn;
};
api.interceptors.request.use((c) => {
  if (accessToken) c.headers.Authorization = `Bearer ${accessToken}`;
  return c;
});
let refreshing: Promise<string | null> | null = null;
export async function refreshToken(): Promise<string | null> {
  refreshing =
    refreshing ||
    axios
      .post("/api/auth/refresh", {}, { withCredentials: true })
      .then((r) => {
        accessToken = r.data.data.accessToken;
        return accessToken;
      })
      .catch(() => null)
      .finally(() => {
        refreshing = null;
      });
  return refreshing;
}
api.interceptors.response.use(
  (r) => r,
  async (err: AxiosError<any>) => {
    const cfg: any = err.config;
    if (
      err.response?.status === 401 &&
      cfg &&
      !cfg._retry &&
      !String(cfg.url).includes("/auth/")
    ) {
      cfg._retry = true;
      const t = await refreshToken();
      if (t) {
        cfg.headers.Authorization = `Bearer ${t}`;
        return api(cfg);
      }
      onAuthLost?.();
    }
    return Promise.reject(err);
  },
);
export const errMsg = (e: any): string => {
  const d = e?.response?.data;
  if (!d) return e?.message || "Network error";
  const det =
    Array.isArray(d.details) && d.details[0]?.message
      ? ` (${d.details
          .map((x: any) => (x.path ? `${x.path}: ${x.message}` : x.message))
          .slice(0, 3)
          .join("; ")})`
      : "";
  return (d.message || "Request failed") + det;
};
export interface Page<T> {
  rows: T[];
  meta: { page: number; limit: number; total: number; pages: number };
}
export async function list<T = any>(
  path: string,
  params: Record<string, any> = {},
): Promise<Page<T>> {
  const r = await api.get(path, {
    params: Object.fromEntries(
      Object.entries(params).filter(
        ([, v]) => v !== "" && v !== undefined && v !== null,
      ),
    ),
  });
  return {
    rows: r.data.data,
    meta: r.data.meta || {
      page: 1,
      limit: r.data.data.length,
      total: r.data.data.length,
      pages: 1,
    },
  };
}
export const get = async <T = any>(path: string, params?: any): Promise<T> =>
  (await api.get(path, { params })).data.data;
export const post = async <T = any>(path: string, body?: any): Promise<T> =>
  (await api.post(path, body)).data.data;
export const patch = async <T = any>(path: string, body?: any): Promise<T> =>
  (await api.patch(path, body)).data.data;
export const del = async <T = any>(path: string): Promise<T> =>
  (await api.delete(path)).data.data;
export async function download(path: string, filename: string, params?: any) {
  const r = await api.get(path, { params, responseType: "blob" });
  const url = URL.createObjectURL(r.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
export async function upload(file: File, extra: Record<string, string> = {}) {
  const fd = new FormData();
  fd.append("file", file);
  Object.entries(extra).forEach(([k, v]) => fd.append(k, v));
  return (await api.post("/files", fd)).data.data;
}
