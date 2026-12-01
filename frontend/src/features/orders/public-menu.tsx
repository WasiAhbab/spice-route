"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { MapPin, UtensilsCrossed } from "lucide-react";
import { request } from "@/lib/api";
import { useMenuOrder } from "./hooks/use-menu-order";
import { MenuBrowser } from "./components/menu-browser";
import { OrderReview } from "./components/order-review";
import "./order.css";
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
  const order = useMenuOrder({
    menu: path,
    submit: `/public/orders/table/${token}`,
    suggestions: path + "/suggestions",
    event: path + "/recommendation-event",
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
    <main className="order-page">
      <div className="order-wrap">
        <header className="menu-hero" data-motion="enter">
          <span className="menu-hero-icon">
            <UtensilsCrossed size={24} aria-hidden="true" />
          </span>
          <div>
            <p className="menu-hero-label">Table menu</p>
            <h1>{table?.restaurant ?? "Browse the menu"}</h1>
            {table && (
              <p className="menu-location">
                <MapPin size={16} aria-hidden="true" />
                {table.branch} · Table {table.label}
              </p>
            )}
          </div>
        </header>
        <MenuBrowser order={order} />
        <OrderReview
          order={order}
          onPlaced={(result) => router.push(`/order/${result.public_token}`)}
        />
      </div>
    </main>
  );
}
