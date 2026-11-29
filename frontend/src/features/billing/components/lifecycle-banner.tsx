"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useWorkspace, useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { formatSubscriptionDate, type Subscription } from "../types";

export function LifecycleBanner() {
  const { session } = useWorkspace();
  const { data, retry } = useWorkspaceQuery<Subscription>(
    session?.role === "OWNER" ? "/manage/subscription" : null,
  );
  useEffect(() => {
    const timer = setInterval(retry, 60_000);
    return () => clearInterval(timer);
  }, [retry]);
  if (
    !data ||
    (data.lifecycle !== "GRACE" &&
      data.lifecycle !== "EXPIRED" &&
      !(data.lifecycle === "ACTIVE" && data.daysRemaining <= 3))
  )
    return null;
  return (
    <div className="lifecycle-warning" role="status">
      <div>
        <strong>
          {data.lifecycle === "GRACE"
            ? "Your subscription is overdue"
            : data.lifecycle === "EXPIRED"
              ? "Free plan limits are now in effect"
              : "Your subscription expires soon"}
        </strong>
        <p>
          {data.lifecycle === "GRACE"
            ? `Renew by ${formatSubscriptionDate(data.graceEndsAt)} to avoid quota locks.`
            : data.lifecycle === "EXPIRED"
              ? "Excess resources remain safely locked. Renew or download your data."
              : `Renew before ${formatSubscriptionDate(data.expiresAt)}.`}
        </p>
      </div>
      <Link className="marketing-button" href="/dashboard/billing">
        Billing & backup
      </Link>
    </div>
  );
}
