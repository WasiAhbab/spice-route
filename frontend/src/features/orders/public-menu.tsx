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
  const [code, setCode] = useState("");
  const codeKey = `spice:visit-code:${token}`;
  const path = `/public/menu/${token}`;
  const service = useLiveResource<{ qr_orders_paused: boolean; qr_pause_message: string }>(
    path + "/service",
    {
      interval: 8_000,
      topic: "table-ordering",
    },
  );
  useEffect(() => {
    try {
      setCode(sessionStorage.getItem(codeKey) ?? "");
    } catch {
      /* Storage may be unavailable. */
    }
  }, [codeKey]);

  function rememberCode(value: string) {
    setCode(value);
    try {
      if (value.length === 6) sessionStorage.setItem(codeKey, value);
      else sessionStorage.removeItem(codeKey);
    } catch {
      /* The active page can still use the code. */
    }
  }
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
          {service.data?.qr_orders_paused && (
            <p className="order-panel" role="status">
              {service.data.qr_pause_message ||
                "QR ordering is paused. Please ask your waiter to order."}
            </p>
          )}
          <GuestTableCheck token={token} code={code} setCode={rememberCode} />
          <MenuBrowser order={order} />
        </div>
      </div>
      <OrderReview
        order={order}
        orderingPaused={service.data?.qr_orders_paused}
        visitCode={code}
        rememberCode={rememberCode}
        onPlaced={(result) => {
          try {
            sessionStorage.setItem(`spice:order-menu:${result.public_token}`, token);
          } catch {
            /* Guests can return to the menu using the printed QR. */
          }
          router.push(`/order/${result.public_token}`);
        }}
      />
    </main>
  );
}
