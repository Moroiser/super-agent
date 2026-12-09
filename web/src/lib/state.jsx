import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
} from "react";
import { api, readSession, SESSION_KEY, COMPAT_SESSION_KEYS } from "./api";
const Context = createContext(null);
export function Provider({ children }) {
  const [session, setSession] = useState(readSession),
    [auth, setAuth] = useState(false),
    [toast, setToast] = useState(""),
    [compose, setCompose] = useState(null);
  function save(value) {
    if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value));
    else {
      localStorage.removeItem(SESSION_KEY);
      for (const prior of COMPAT_SESSION_KEYS) localStorage.removeItem(prior);
    }
    setSession(value);
  }
  useEffect(() => {
    if (!session?.token) return;
    let cancelled = false;
    api("/api/verify")
      .then((r) => {
        if (!cancelled)
          setSession((s) =>
            s ? { ...s, ...r.user, isAdmin: r.isAdmin } : null,
          );
      })
      .catch((e) => {
        if (e.status === 401) save(null);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.token]);
  useEffect(() => {
    if (!session?.token) return;
    const beat = () => {
      if (document.visibilityState === "visible")
        api("/api/presence/heartbeat", {
          method: "POST",
          body: { path: location.pathname + location.hash },
        }).catch(() => {});
    };
    beat();
    const t = setInterval(beat, 60000);
    return () => clearInterval(t);
  }, [session?.token]);
  useEffect(() => {
    const listener = (e) => {
      if (e.key === SESSION_KEY || COMPAT_SESSION_KEYS.includes(e.key)) {
        setSession(readSession());
        setCompose(null);
      }
    };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(t);
  }, [toast]);
  const requireUser = (fn) => {
    if (session?.token) fn?.();
    else setAuth(true);
  };
  return (
    <Context.Provider
      value={{
        session,
        save,
        auth,
        setAuth,
        toast,
        notify: setToast,
        requireUser,
        compose,
        setCompose,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useApp = () => useContext(Context);
// keepPrevious：同一接口只换了查询参数时（例如目录筛选），保留上一批数据并把
// 请求过程标成 updating，而不是先把内容清空再显示整块 loading。默认关闭，
// 需要它的页面显式打开，其余页面的加载语义不变。
export function useResource(path, version = 0, { keepPrevious = false } = {}) {
  const { session } = useApp(),
    identity = session?.id || 0,
    previous = useRef("");
  const [state, set] = useState({
    data: null,
    loading: true,
    updating: false,
    error: "",
  });
  useEffect(() => {
    if (!path) {
      set({ data: null, loading: false, updating: false, error: "" });
      previous.current = "";
      return;
    }
    const key = identity + ":" + path,
      same = previous.current === key,
      // 同一路径前缀视为同一份数据：只换查询参数时沿用旧内容，避免闪烁。
      reuse = same || (keepPrevious && previous.current.split("?")[0] === key.split("?")[0]),
      c = new AbortController();
    previous.current = key;
    set((s) => ({
      data: reuse ? s.data : null,
      loading: !reuse || !s.data,
      updating: reuse && !!s.data && !same,
      error: "",
    }));
    api(path, { signal: c.signal })
      .then((r) => {
        if (!c.signal.aborted)
          set({ data: r.data ?? r, loading: false, updating: false, error: "" });
      })
      .catch((e) => {
        if (!c.signal.aborted)
          set((s) => ({
            data: reuse ? s.data : null,
            loading: false,
            updating: false,
            error: e.message,
          }));
      });
    return () => c.abort();
  }, [path, version, identity, keepPrevious]);
  return state;
}
