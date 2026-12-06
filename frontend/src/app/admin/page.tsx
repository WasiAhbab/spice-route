import type { Metadata } from "next";
import { AdminWorkspace } from "@/features/admin/components/admin-workspace";

export const metadata: Metadata = {
  title: "Platform administration | Spice Route",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <AdminWorkspace />;
}
