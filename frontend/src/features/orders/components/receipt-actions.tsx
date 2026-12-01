import Link from "next/link";
import { ArrowLeft, MessageSquare, Printer } from "lucide-react";

export function ReceiptActions({
  token,
  tableMenu,
  status,
}: {
  token: string;
  tableMenu: string;
  status: string;
}) {
  const canReview = status === "READY" || status === "SERVED";
  const cancelled = status === "CANCELLED";
  const feedback = `/feedback/order/${token}`;

  return (
    <>
      <nav className="receipt-action-row" aria-label="Order slip actions">
        {tableMenu && (
          <Link className="route-button-link" href={tableMenu}>
            <ArrowLeft size={17} aria-hidden="true" /> Back to table menu
          </Link>
        )}
        <button type="button" className="secondary" onClick={() => window.print()}>
          <Printer size={17} aria-hidden="true" /> Print slip
        </button>
      </nav>
      {!cancelled && (
        <section className="receipt-feedback" data-open={canReview} aria-label="Order feedback">
          <div className="receipt-feedback-code">
            <img
              src={`/api/spice/public/feedback/order/${token}/qr`}
              width={88}
              height={88}
              alt="Scan to leave feedback for this order"
            />
          </div>
          <div className="receipt-feedback-copy">
            <strong>Feedback for this order</strong>
            <p>
              {canReview
                ? "Scan the code or leave feedback here."
                : "Feedback opens when your order is ready."}
            </p>
            {canReview && (
              <Link className="route-button-link" href={feedback}>
                <MessageSquare size={16} aria-hidden="true" /> Leave feedback
              </Link>
            )}
          </div>
        </section>
      )}
    </>
  );
}
