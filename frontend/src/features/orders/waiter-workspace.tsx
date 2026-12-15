"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChefHat, ClipboardList, ConciergeBell, LogOut, Table2, Utensils } from "lucide-react";
import { ApiError, request, type Session } from "@/lib/api";
import { MenuBrowser } from "./components/menu-browser";
import { QuestInvitation } from "@/features/tutorial/components/quest-invitation";
import { PageCoach } from "@/features/tutorial/components/page-coach";
import { OrderReview } from "./components/order-review";
import { TicketBoard } from "./components/ticket-board";
import { useMenuOrder } from "./hooks/use-menu-order";
import { TableFloor } from "./components/table-floor";
import "./order.css";
import "./styles/service-flow.css";
import "./styles/menu-browse.css";

type Branch = { id: string; name: string; restaurant: string };
type View = "service" | "order" | "kitchen" | "history" | "floor";
const views = [
  { id: "service", label: "Service queue", Icon: ConciergeBell },
  { id: "order", label: "New order", Icon: Utensils },
  { id: "floor", label: "Tables", Icon: Table2 },
  { id: "kitchen", label: "Kitchen", Icon: ChefHat },
  { id: "history", label: "Recent", Icon: ClipboardList },
] as const;

function StaffMenu({
  branch,
  staffId,
  onPlaced,
}: {
  branch: string;
  staffId?: string;
  onPlaced: (token: string) => void;
}) {
  const path = `/orders/branches/${branch}`;
  const [tables, setTables] = useState<{ id: string; label: string }[]>([]);
  const [tableStatus, setTableStatus] = useState<"loading" | "error" | "ready">("loading");
  const [tablesAttempt, setTablesAttempt] = useState(0);

  function retryTables() {
    setTableStatus("loading");
    setTablesAttempt((attempt) => attempt + 1);
  }

  useEffect(() => {
    let active = true;

    request<{ id: string; label: string }[]>(path + "/tables")
      .then((data) => {
        if (active) {
          setTables(data);
          setTableStatus("ready");
        }
      })
      .catch(() => {
        if (active) setTableStatus("error");
      });
    return () => {
      active = false;
    };
  }, [path, tablesAttempt]);
  const order = useMenuOrder({
    menu: path + "/menu",
    submit: path,
    suggestions: path + "/suggestions",
    event: path + "/recommendation-event",
    topic: `orders:${branch}`,
    draftKey: staffId ? `spice:staff-draft:${staffId}:${branch}` : undefined,
  });
  return (
    <>
      <MenuBrowser order={order} />
      <OrderReview
        order={order}
        staff
        tables={tables}
        tableStatus={tableStatus}
        retryTables={retryTables}
        onPlaced={({ order_token }) => onPlaced(order_token)}
      />
    </>
  );
}

export function WaiterWorkspace() {
  const router = useRouter();
  const [workspace, setWorkspace] = useState<{ session: Session; branches: Branch[] }>();
  const [branch, setBranch] = useState("");
  const [view, setView] = useState<View>("service");
  const [openedMenu, setOpenedMenu] = useState(false);
  const [readyCount, setReadyCount] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    async function open() {
      try {
        const session = await request<Session>("/auth/me");
        if (!active) return;
        if (session.role !== "WAITER") return router.replace("/waiter/login");
        const branches = await request<Branch[]>("/orders/my-branches");
        if (!active) return;
        setWorkspace({ session, branches });
        setBranch(branches[0]?.id ?? "");
      } catch (failure) {
        if (!active) return;
        if (failure instanceof ApiError && failure.status === 401) router.replace("/waiter/login");
        else
          setError(failure instanceof Error ? failure.message : "Could not load your workspace.");
      }
    }
    void open();
    return () => {
      active = false;
    };
  }, [router, attempt]);

  async function signOut() {
    try {
      await request("/auth/logout", undefined, "POST");
      router.replace("/waiter/login");
    } catch {
      setError("Sign-out failed. Try again.");
    }
  }

  return (
    <main className="order-page">
      <div className="waiter-shell">
        <header className="menu-hero waiter-hero spice-banner" data-motion="enter">
          <div>
            <p className="menu-hero-label">Spice Route</p>
            <h1>Waiter workspace</h1>
            {workspace && <p className="menu-location">{workspace.session.name}</p>}
          </div>
          {workspace && (
            <div className="tutorial-workspace-actions">
              <PageCoach
                section={view}
                role="WAITER"
                accountId={workspace.session.id}
                setup={{ hasRestaurant: true, hasBranch: workspace.branches.length > 0 }}
              />
              <button
                aria-label="Sign out"
                className="waiter-logout"
                onClick={() => void signOut()}
              >
                <LogOut size={19} />
              </button>
            </div>
          )}
        </header>
        {error && (
          <div className="error" role="alert">
            {error}
            {!workspace && (
              <button
                onClick={() => {
                  setError("");
                  setAttempt((value) => value + 1);
                }}
              >
                Retry
              </button>
            )}
          </div>
        )}
        {!workspace && !error && <p role="status">Opening your workspace…</p>}
        {workspace && (
          <>
            <QuestInvitation accountId={workspace.session.id} role="WAITER" />
            <label className="ticket-branch">
              Branch
              <select
                value={branch}
                onChange={(event) => {
                  setBranch(event.target.value);
                  setNotice("");
                  setReadyCount(0);
                }}
              >
                {!workspace.branches.length && <option value="">No assigned branch</option>}
                {workspace.branches.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.restaurant} · {item.name}
                  </option>
                ))}
              </select>
            </label>
            <nav className="waiter-view-switch" aria-label="Waiter tasks">
              {views.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  data-tutorial={
                    id === "service"
                      ? "waiter-queue"
                      : id === "order"
                        ? "waiter-order"
                        : id === "floor"
                          ? "waiter-visit"
                          : undefined
                  }
                  aria-pressed={view === id}
                  onClick={() => {
                    if (id === "order") setOpenedMenu(true);
                    setView(id);
                  }}
                >
                  <Icon size={17} aria-hidden="true" />
                  {label}
                  {id === "service" && readyCount > 0 && (
                    <span className="waiter-ready-badge" aria-hidden="true">
                      {readyCount} ready
                    </span>
                  )}
                </button>
              ))}
            </nav>
            <span className="motion-sr-status" role="status">
              {readyCount > 0 &&
                `${readyCount} ${readyCount === 1 ? "order" : "orders"} ready to serve.`}
            </span>
            {notice && (
              <p className="waiter-confirmation" role="status">
                {notice}
              </p>
            )}
            {!branch ? (
              <p className="order-panel">Ask your restaurant owner to assign you to a branch.</p>
            ) : (
              <>
                {openedMenu && (
                  <div hidden={view !== "order"}>
                    <StaffMenu
                      key={branch}
                      branch={branch}
                      staffId={workspace.session.id}
                      onPlaced={(token) => {
                        setNotice(
                          `Order ${token} sent to the kitchen. Track it in your service queue.`,
                        );
                        setView("service");
                      }}
                    />
                  </div>
                )}
                {view === "floor" && <TableFloor canShowQr key={branch} branch={branch} />}
                <div hidden={view !== "service"}>
                  <TicketBoard
                    key={branch}
                    branch={branch}
                    waiterId={workspace.session.id}
                    view="service"
                    onReadyCount={setReadyCount}
                  />
                </div>
                {(view === "kitchen" || view === "history") && (
                  <TicketBoard
                    key={`${branch}:${view}`}
                    branch={branch}
                    waiterId={workspace.session.id}
                    view={view}
                  />
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
