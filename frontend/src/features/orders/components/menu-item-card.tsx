import type { ReactNode } from "react";
import { ArrowUpRight, Info } from "lucide-react";
import { money, type MenuItem } from "../order-model";
import { MenuPhoto } from "./menu-photo";
import { StockBadge } from "./stock-badge";
import { CategoryArt, categoryName } from "./menu-categories";

export function MenuItemInformation({ item }: { item: MenuItem }) {
  return (
    <>
      {item.description && <p className="menu-item-description">{item.description}</p>}
      {item.dietary_tags?.length ? (
        <div className="menu-tags">
          {item.dietary_tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      ) : null}
      {item.allergen_note && (
        <div className="menu-item-allergens">
          <Info size={16} aria-hidden="true" />
          <div>
            <strong>Allergens</strong>
            <p>{item.allergen_note}</p>
          </div>
        </div>
      )}
    </>
  );
}

export function MenuItemCard({
  item,
  open,
  actions,
  showCategory,
}: {
  item: MenuItem;
  open: () => void;
  actions: ReactNode;
  showCategory: boolean;
}) {
  const available = item.available !== false;
  return (
    <article className="menu-item">
      <h3>
        <button
          type="button"
          data-tutorial="guest-menu"
          className="menu-item-open"
          aria-label={`View ${item.name} details`}
          onClick={open}
        >
          <MenuPhoto version={item.photo_version} fallback={<CategoryArt name={item.category} />} />
          <span className="menu-item-title-row">
            <span>
              {showCategory && (
                <small className="menu-item-category">{categoryName(item.category)}</small>
              )}
              <span className="menu-item-title">{item.name}</span>
            </span>
            <span className="menu-item-detail-icon">
              <ArrowUpRight size={17} aria-hidden="true" />
            </span>
          </span>
        </button>
      </h3>
      <div className="menu-item-copy">
        <MenuItemInformation item={item} />
      </div>
      <div className="menu-item-actions">
        <div className="menu-item-price">
          <strong>{money(item.price)}</strong>
          <StockBadge available={available} />
        </div>
        {available && actions}
      </div>
    </article>
  );
}
