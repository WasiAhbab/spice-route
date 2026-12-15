"use client";

import { Fragment } from "react";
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
      <Fragment key={branch}>
        <TableFloor
          canShowQr={session?.role === "MANAGER"}
          branch={branch}
          location={<ScopeSelector />}
        />
        {branch && <ServiceControls branch={branch} />}
      </Fragment>
    </div>
  );
}
