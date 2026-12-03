"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  type ReactNode,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { request, ApiError, type Session } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import type { Overview, Row } from "../types";
import { parseTransaction } from "@/features/billing/checkout";
import { parsePlan, planPath } from "@/features/billing/plan-catalog";

function loginDestination() {
  const url = new URL(window.location.href);
  const transaction =
    url.pathname === "/dashboard/billing"
      ? parseTransaction(url.searchParams.get("transaction"))
      : undefined;
  if (transaction) return "/login?transaction=" + transaction;
  const selected =
    url.pathname === "/dashboard/billing" ? parsePlan(url.searchParams.get("plan")) : undefined;
  return planPath("/login", selected);
}

const empty: Overview = { restaurants: [], branches: [] };
function useWorkspaceState() {
  const router = useRouter();
  const toast = useToast();
  const [session, setSession] = useState<Session | null>(null);
  const [overview, setOverview] = useState<Overview>(empty);
  const [restaurant, setRestaurant] = useState("");
  const [branch, setBranch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  // This cache lives only inside an authenticated workspace layout. It is discarded on sign-out.
  const cache = useRef(new Map<string, unknown>());
  const pendingReads = useRef(new Map<string, Promise<unknown>>());
  const read = useCallback(function readWorkspaceResource<T>(path: string, fresh = false) {
    const pending = pendingReads.current.get(path);
    if (pending && !fresh) return pending as Promise<T>;

    const result = request<T>(path).finally(() => {
      if (pendingReads.current.get(path) === result) pendingReads.current.delete(path);
    });
    pendingReads.current.set(path, result);
    return result;
  }, []);
  const notifyRef = useRef(toast);
  notifyRef.current = toast;
  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) {
        router.replace(loginDestination());
        return;
      }
      notifyRef.current(e instanceof Error ? e.message : "Unexpected request failure", "error");
    },
    [router],
  );
  useEffect(() => {
    let active = true;
    read<Session>("/auth/me")
      .then((s) => {
        if (!active) return;
        if (s.role === "ADMIN") {
          router.replace("/admin");
          return;
        }
        setSession(s);
      })
      .catch((e) => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 401) router.replace(loginDestination());
        else setError(e instanceof Error ? e.message : "Could not open workspace");
      });
    return () => {
      active = false;
    };
  }, [read, router]);
  const load = useCallback(
    async (fresh = false) => {
      if (!session) return;
      const data = await read<Overview>("/manage", fresh);
      setOverview(data);
      setRestaurant((old) =>
        data.restaurants.some((r) => r.id === old) ? old : data.restaurants[0]?.id || "",
      );
      setReady(true);
    },
    [read, session],
  );
  useEffect(() => {
    load().catch((e) => {
      setError(e instanceof Error ? e.message : "Could not load workspace");
      fail(e);
    });
  }, [load, fail]);
  useEffect(() => {
    const available = overview.branches.filter((b) => b.restaurant_id === restaurant);
    setBranch((old) => (available.some((b) => b.id === old) ? old : available[0]?.id || ""));
  }, [overview, restaurant]);
  function chooseRestaurant(id: string) {
    setRestaurant(id);
    setBranch(overview.branches.find((b) => b.restaurant_id === id)?.id || "");
  }
  function chooseBranch(id: string) {
    const b = overview.branches.find((x) => x.id === id);
    if (b?.restaurant_id) setRestaurant(b.restaurant_id);
    setBranch(id);
  }
  function invalidate() {
    cache.current.clear();
    pendingReads.current.clear();
    setRevision((n) => n + 1);
  }
  async function refresh() {
    await load(true);
    invalidate();
    notifyRef.current("Workspace updated");
  }
  async function action(work: () => Promise<unknown>) {
    setBusy(true);
    try {
      await work();
      notifyRef.current("Operation completed successfully");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  const add =
    (path: string, extra: object = {}) =>
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      const data = Object.fromEntries(new FormData(form));
      await action(async () => {
        await request("/manage/" + path, undefined, "POST", { ...data, ...extra });
        form.reset();
        await load(true);
        invalidate();
      });
    };
  async function signOut() {
    try {
      await request("/auth/logout", undefined, "POST");
    } catch (e) {
      fail(e);
      return;
    }
    cache.current.clear();
    pendingReads.current.clear();
    setSession(null);
    router.replace("/login");
  }
  return {
    session,
    setSession,
    overview,
    restaurant,
    branch,
    chooseRestaurant,
    chooseBranch,
    busy,
    error,
    ready,
    revision,
    cache,
    read,
    fail,
    refresh,
    action,
    add,
    invalidate,
    signOut,
    toast,
  };
}
const Workspace = createContext<ReturnType<typeof useWorkspaceState> | null>(null);
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const value = useWorkspaceState();
  return <Workspace.Provider value={value}>{children}</Workspace.Provider>;
}
export function useWorkspace() {
  const value = useContext(Workspace);
  if (!value) throw new Error("Workspace provider missing");
  return value;
}

export function useWorkspaceQuery<T>(path: string | null, keepDataWhileRefreshing = false) {
  const { cache, revision, fail, read } = useWorkspace();
  const [state, setState] = useState<{
    key: string | null;
    data: T | undefined;
    loading: boolean;
    error: string;
  }>(() => ({
    key: path,
    data: path ? (cache.current.get(path) as T | undefined) : undefined,
    loading: !!path,
    error: "",
  }));
  const [retry, setRetry] = useState(0);
  const lastRetry = useRef(0);
  const refreshQuery = useCallback(() => setRetry((n) => n + 1), []);
  useEffect(() => {
    if (!path) {
      setState({ key: null, data: undefined, loading: false, error: "" });
      return;
    }
    let active = true;
    setState((previous) => ({
      key: path,
      data:
        keepDataWhileRefreshing && previous.key === path
          ? (previous.data ?? (cache.current.get(path) as T | undefined))
          : (cache.current.get(path) as T | undefined),
      loading: true,
      error: "",
    }));
    const fresh = lastRetry.current !== retry;
    lastRetry.current = retry;
    read<T>(path, fresh)
      .then((data) => {
        if (!active) return;
        cache.current.delete(path);
        cache.current.set(path, data);
        if (cache.current.size > 40) {
          const oldest = cache.current.keys().next().value;
          if (oldest) cache.current.delete(oldest);
        }
        setState({ key: path, data, loading: false, error: "" });
      })
      .catch((e) => {
        if (!active) return;
        setState((s) => ({
          ...s,
          loading: false,
          error: e instanceof Error ? e.message : "Unable to load data",
        }));
        fail(e);
      });
    return () => {
      active = false;
    };
  }, [path, revision, retry, cache, fail, read, keepDataWhileRefreshing]);
  return {
    data:
      state.key === path
        ? state.data
        : path
          ? (cache.current.get(path) as T | undefined)
          : undefined,
    loading: state.key !== path || state.loading,
    error: state.key === path ? state.error : "",
    retry: refreshQuery,
  };
}
