import { money, type TableCheck } from "../order-model";

export function TableCheckSummary({ check }: { check: TableCheck }) {
  return (
    <div className="shared-check">
      <div className="shared-check-heading">
        <strong>{check.restaurant}</strong>
        <span>
          {check.branch} · Table {check.label}
        </span>
      </div>
      {check.items.length ? (
        <ul>
          {check.items.map((line, index) => (
            <li key={index}>
              <span>
                {line.quantity} × {line.name}
                {!!line.modifiers?.length && (
                  <small>{line.modifiers.map((choice) => choice.name).join(" · ")}</small>
                )}
              </span>
              <strong>{money(line.quantity * line.price)}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p>Items will appear here after the first order.</p>
      )}
      <div className="shared-check-total">
        <span>Check total</span>
        <strong>{money(check.total)}</strong>
      </div>
    </div>
  );
}
