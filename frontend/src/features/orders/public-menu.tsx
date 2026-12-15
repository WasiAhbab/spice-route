"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { MapPin, UtensilsCrossed } from "lucide-react";
import { useLiveResource } from "@/hooks/use-live-resource";
import { request } from "@/lib/api";
import { useMenuOrder } from "./hooks/use-menu-order";
import { MenuBrowser } from "./components/menu-browser";
import { PageCoach } from "@/features/tutorial/components/page-coach";
import { OrderReview } from "./components/order-review";
import { saveGuestReceipt } from "./guest-receipts";
import { GuestTableCheck } from "./components/guest-table-check";
import { tableName } from "./order-model";
import "./order.css";
import "./styles/service-flow.css";
import "./styles/menu-browse.css";

type TableInfo = { restaurant: string; branch: string; label: string };

export function PublicMenu() {
  const { token } = useParams<{ token: string }>();
  return <TableMenu key={token} token={token} />;
}

function TableMenu({ token }: { token: string }) {
  const router = useRouter();
  const [table, setTable] = useState<TableInfo>();
  const path = `/public/menu/${token}`;
  const service = useLiveResource<{
    qr_orders_paused: boolean;
    qr_pause_message: string;
    order_key: string | null;
  }>(path + "/service", {
    interval: 8_000,
    topic: "table-ordering",
  });
  const visitKey = service.data?.order_key;
  const unavailable = service.data?.qr_orders_paused
    ? service.data.qr_pause_message || "Guest ordering is paused. Please ask your waiter to order."
    : service.error
      ? "We couldn’t check this table. Reconnect and try again."
      : !service.data
        ? "Checking your table…"
        : !visitKey
          ? "You can browse now. Ask your waiter to open this table before you order."
          : "";

  const order = useMenuOrder({
    menu: path + "?includeOutOfStock=true",
    submit: `/public/orders/table/${token}`,
    suggestions: path + "/suggestions",
    event: path + "/recommendation-event",
    draftKey: `spice:guest-draft:${token}`,
  });

  useEffect(() => {
    let active = true;
    request<TableInfo>(`/public/feedback/${token}`)
      .then((info) => {
        if (active) setTable(info);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <main className="order-page guest-order-layout">
      <div className="guest-menu-scroll">
        <div className="order-wrap">
          <header className="menu-hero spice-banner" data-motion="enter">
            <span className="menu-hero-icon">
              <UtensilsCrossed size={24} aria-hidden="true" />
            </span>
            <div>
              <p className="menu-hero-label">Table menu</p>
              <h1>{table?.restaurant ?? "Browse the menu"}</h1>
              {table && (
                <p className="menu-location">
                  <MapPin size={16} aria-hidden="true" />
                  {table.branch} · {tableName(table.label)}
                </p>
              )}
            </div>
          </header>
          <div className="menu-page-guide">
            <PageCoach role="GUEST" inline autoOpen={false} />
          </div>
          {unavailable && (
            <div className="order-panel" role="status">
              {unavailable}{" "}
              {(service.error || (service.data && !visitKey)) && (
                <button className="secondary" type="button" onClick={service.refresh}>
                  Check again
                </button>
              )}
            </div>
          )}
          {visitKey && <GuestTableCheck key={visitKey} token={token} visitKey={visitKey} />}
          <MenuBrowser order={order} />
        </div>
      </div>
      <OrderReview
        order={order}
        unavailable={unavailable}
        visitKey={visitKey ?? undefined}
        tableLabel={table && tableName(table.label)}
        onPlaced={(result) => {
          saveGuestReceipt(token, result.public_token, result.visitKey);
          router.push(`/order/${result.public_token}`);
        }}
      />
    </main>
  );
}
