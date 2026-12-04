import type { Metadata } from "next";
import { ConfirmRegistration } from "@/features/auth/components/confirm-registration";

export const metadata: Metadata = {
  title: "Confirm email | Spice Route",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page() {
  return <ConfirmRegistration />;
}
