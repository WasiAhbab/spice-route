import { WorkspaceProvider } from "@/features/dashboard/hooks/workspace-context";
import { DashboardShell } from "@/features/dashboard/components/dashboard-shell";
import type { ReactNode } from "react";
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <WorkspaceProvider>
      <DashboardShell>{children}</DashboardShell>
    </WorkspaceProvider>
  );
}
