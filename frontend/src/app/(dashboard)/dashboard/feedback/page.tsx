import { Suspense } from "react";
import { FeedbackWorkspace } from "@/features/feedback-management/components/feedback-workspace";
export default function Page() {
  return (
    <Suspense fallback={<p>Loading feedback…</p>}>
      <FeedbackWorkspace />
    </Suspense>
  );
}
