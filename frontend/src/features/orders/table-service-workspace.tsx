"use client";

import { Fragment } from "react";
import { Table2 } from "lucide-react";
import { WorkspaceIntro } from "@/features/dashboard/components/workspace-intro";
import { useWorkspace } from "@/features/dashboard/hooks/workspace-context";
import { ScopeSelector } from "@/features/dashboard/components/scope-selector";
import { ServiceControls } from "./components/service-controls";
import { TableFloor } from "./components/table-floor";
import "./order.css";
import "./styles/service-flow.css";

export function TableServiceWorkspace() {
  const { branch, session } = useWorkspace();
  return (
    <div className="service-floor service-workspace">
      <WorkspaceIntro
        heading="h1"
        title="Table service"
        description="Manage visits, shared checks, and guest requests."
        icon={Table2}
        tone="garden"
      >
        <ScopeSelector />
      </WorkspaceIntro>
      {branch ? (
        <Fragment key={branch}>
          <TableFloor
            canShowQr={session?.role === "OWNER" || session?.role === "MANAGER"}
            branch={branch}
          />
          <ServiceControls branch={branch} />
        </Fragment>
      ) : (
        <p className="order-panel muted">Choose a branch to view its tables.</p>
      )}
    </div>
  );
}
