import { CircleCheck, CircleMinus } from "lucide-react";
import "../styles/stock-badge.css";

export function StockBadge({ available }: { available: boolean }) {
  const Icon = available ? CircleCheck : CircleMinus;
  return (
    <span className="menu-stock-badge" data-stock={available}>
      <Icon size={13} aria-hidden="true" />
      {available ? "In stock" : "Out of stock"}
    </span>
  );
}
