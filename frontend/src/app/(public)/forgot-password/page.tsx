import type { Metadata } from "next";
import { ForgotPassword } from "@/features/auth/components/password-recovery";

export const metadata: Metadata = {
  title: "Forgot password | Spice Route",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ForgotPassword />;
}
