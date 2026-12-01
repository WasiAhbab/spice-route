import { LegalPage } from "@/features/marketing/components/legal-page";

export default function Page() {
  return (
    <LegalPage title="Preview release terms">
      <p>
        This release demonstrates restaurant feedback management and sandbox subscriptions. No real
        payment is processed. Do not submit card information outside the sandbox checkout or enter
        sensitive information in sample feedback.
      </p>
      <p>
        Use only workspaces you are authorized to manage. The operator must publish reviewed
        commercial terms, cancellation and refund policies before accepting live payments.
      </p>
    </LegalPage>
  );
}
