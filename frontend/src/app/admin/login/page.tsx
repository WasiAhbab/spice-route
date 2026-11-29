import type { Metadata } from "next";
import { AdminLogin } from "@/features/admin/components/admin-login";

export const metadata: Metadata = {
  title: "Administrator sign-in | Spice Route",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <AdminLogin />;
}
