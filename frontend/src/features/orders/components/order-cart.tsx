import { ArrowRight, ShoppingBag } from "lucide-react";
import type { MenuOrder } from "../hooks/use-menu-order";
import { money } from "../order-model";
import { CategoryArt } from "./menu-categories";
import { MenuPhoto } from "./menu-photo";

export function OrderCart({
  order,
  review,
  staff,
}: {
  order: MenuOrder;
  review: () => void;
  staff: boolean;
}) {
  if (!order.count && !order.pending) return null;

  return (
    <section className="order-cart motion-cart" aria-label="Your order" data-staff={staff}>
      <div className="order-cart-inner">
        <div className="order-cart-content">
          <div className="cart-summary" aria-live="polite" aria-atomic="true">
            <span className="cart-summary-icon">
              <ShoppingBag size={20} aria-hidden="true" />
            </span>
            <div className="cart-summary-copy">
              <strong>Your order</strong>
              <small>
                {order.count} {order.count === 1 ? "item" : "items"}
              </small>
            </div>
            <strong key={order.total} className="cart-summary-total motion-tally">
              {money(order.total)}
            </strong>
          </div>
          {order.lines.length > 0 && (
            <ul className="cart-preview" aria-label="Items in your order" tabIndex={0}>
              {order.lines.map((line) => (
                <li className="cart-preview-item" key={line.key}>
                  <MenuPhoto
                    version={line.item.photo_version}
                    size="thumbnail"
                    fallback={<CategoryArt name={`${line.item.name} ${line.item.category}`} />}
                  />
                  <span className="cart-preview-copy">
                    <strong>{line.item.name}</strong>
                    <small>
                      {line.quantity} × {money(line.unitPrice)}
                    </small>
                    {line.options.length > 0 && (
                      <small>{line.options.map((option) => option.name).join(" · ")}</small>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="button" onClick={review}>
          {order.pending ? "Check submission" : "Review order"}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
