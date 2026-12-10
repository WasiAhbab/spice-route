import type { ReactNode } from "react";
import { ChevronRight, Info } from "lucide-react";
import { money, type MenuItem } from "../order-model";
import { MenuPhoto } from "./menu-photo";
import { StockBadge } from "./stock-badge";
import { CategoryArt } from "./menu-categories";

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
}: {
  item: MenuItem;
  open: () => void;
  actions: ReactNode;
}) {
  const available = item.available !== false;
  const tags = item.dietary_tags ?? [];
  return (
    <article className="menu-item">
      <div className="menu-item-copy">
        <h3>
          <button
            type="button"
            data-tutorial="guest-menu"
            className="menu-item-open"
            aria-label={`View ${item.name} details`}
            onClick={open}
          >
            <span>{item.name}</span>
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </h3>
        {item.description && <p className="menu-item-excerpt">{item.description}</p>}
        {tags.length > 0 && (
          <div className="menu-tags">
            {tags.slice(0, 2).map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
            {tags.length > 2 && <span>+{tags.length - 2}</span>}
          </div>
        )}
        {item.allergen_note && (
          <span className="menu-allergen-link">
            <Info size={14} aria-hidden="true" /> Allergen info
          </span>
        )}
      </div>
      <div className="menu-item-visual" aria-hidden="true">
        <MenuPhoto
          version={item.photo_version}
          fallback={<CategoryArt name={`${item.name} ${item.category}`} />}
        />
      </div>
      <div className="menu-item-actions">
        <strong className="menu-item-price">{money(item.price)}</strong>
        {available ? actions : <StockBadge available={false} />}
      </div>
    </article>
  );
}
