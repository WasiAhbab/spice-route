import { useRef, useState } from "react";
import {
  Image,
  ImagePlus,
  Link2,
  ListChecks,
  LoaderCircle,
  PackageCheck,
  PackageMinus,
  PencilLine,
  SlidersHorizontal,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { money } from "../order-model";
import type { CatalogItem } from "./catalog-dialogs";
import { MenuPhoto } from "./menu-photo";
import { StockBadge } from "./stock-badge";

function ItemAction({
  label,
  item,
  icon: Icon,
  effect,
  onClick,
  busy = false,
}: {
  label: string;
  item: string;
  icon: LucideIcon;
  effect: "edit" | "settings" | "add" | "remove";
  onClick: () => void;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      className="secondary catalog-tool"
      aria-label={`${label} · ${item}`}
      data-effect={effect}
      onClick={onClick}
      disabled={busy}
    >
      {busy ? (
        <LoaderCircle className="spin" size={17} aria-hidden="true" />
      ) : (
        <Icon size={17} aria-hidden="true" />
      )}
      <span className="catalog-tool-label" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}

export function CatalogItemRow({
  item,
  branchReady,
  edit,
  choices,
  photo,
  suggestions,
  settings,
  stock,
  remove,
  fail,
}: {
  item: CatalogItem;
  branchReady: boolean;
  edit: () => void;
  choices: () => void;
  photo: () => void;
  suggestions: () => void;
  settings: () => void;
  stock: (available: boolean) => Promise<void>;
  remove: () => void;
  fail: (error: unknown) => void;
}) {
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const forItem = { item: item.name };

  async function toggleStock() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await stock(!item.available);
    } catch (error) {
      fail(error);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <article className="catalog-row">
      <div className="catalog-item-details">
        <MenuPhoto version={item.photo_version} size="thumbnail" placeholder />
        <div>
          <h4>{item.name}</h4>
          {item.description && <p>{item.description}</p>}
        </div>
      </div>
      <div className="catalog-item-price">
        <strong>{money(item.price)}</strong>
        {branchReady && <StockBadge available={item.available} />}
        {item.price !== item.base_price && <small>Branch price</small>}
      </div>
      <div className="catalog-actions" role="group" aria-label={`Actions for ${item.name}`}>
        <ItemAction {...forItem} icon={PencilLine} label="Edit item" effect="edit" onClick={edit} />
        <ItemAction
          {...forItem}
          icon={ListChecks}
          label="Choices & allergens"
          effect="settings"
          onClick={choices}
        />
        <ItemAction
          {...forItem}
          icon={item.photo_version ? Image : ImagePlus}
          label={item.photo_version ? "Edit photo" : "Add photo"}
          effect={item.photo_version ? "edit" : "add"}
          onClick={photo}
        />
        <ItemAction
          {...forItem}
          icon={Link2}
          label="Suggest with this item"
          effect="settings"
          onClick={suggestions}
        />
        {branchReady && (
          <>
            <ItemAction
              {...forItem}
              icon={SlidersHorizontal}
              label="Branch settings"
              effect="settings"
              onClick={settings}
              busy={busy}
            />
            <ItemAction
              {...forItem}
              icon={item.available ? PackageMinus : PackageCheck}
              label={item.available ? "Mark out of stock" : "Mark in stock"}
              effect={item.available ? "remove" : "add"}
              onClick={() => void toggleStock()}
              busy={busy}
            />
          </>
        )}
        <ItemAction
          {...forItem}
          icon={Trash2}
          label="Remove item"
          effect="remove"
          onClick={remove}
        />
      </div>
    </article>
  );
}
