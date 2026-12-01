import type { TicketLine } from "../order-model";

export function TicketLineDetails({ line }: { line: TicketLine }) {
  return (
    <>
      {!!line.modifiers?.length && (
        <small className="ticket-line-detail">
          {line.modifiers.map((choice) => choice.name).join(" · ")}
        </small>
      )}
      {line.line_note && <small className="ticket-line-detail">Note: {line.line_note}</small>}
      {line.voided_at && <small className="ticket-line-detail">Voided</small>}
    </>
  );
}
