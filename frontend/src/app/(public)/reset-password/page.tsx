import type { Metadata } from "next";
import { ResetPassword } from "@/features/auth/components/password-recovery";

export const metadata: Metadata = {
  title: "Reset password | Spice Route",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ResetPassword />;
}
