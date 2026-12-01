import { LegalPage } from "@/features/marketing/components/legal-page";

export default function Page() {
  return (
    <LegalPage title="Privacy information">
      <p>
        Spice Route collects account details to operate the workspace and guest ratings, comments
        and optional contact details when submitted through a live QR form. Authorized restaurant
        staff can view feedback for their workspace.
      </p>
      <p>
        AI summaries use redacted feedback comments; avoid entering sensitive personal information
        in comments. Payment demonstrations use SSLCOMMERZ sandbox.
      </p>
      <p>
        This is a preview release. The operator must publish a reviewed privacy policy, retention
        schedule and support contact before commercial launch.
      </p>
    </LegalPage>
  );
}
