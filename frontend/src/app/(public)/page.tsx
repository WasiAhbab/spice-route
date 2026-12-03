import type { Metadata } from "next";
import LandingPage from "@/features/marketing/components/landing-page";

export const metadata: Metadata = {
  title: "Spice Route | Restaurant QR Menus, Orders and Guest Feedback",
  description:
    "Run table orders, kitchen tickets, guest feedback, and multiple restaurant locations from one workspace. Start free with Spice Route.",
};

export default function Page() {
  return <LandingPage />;
}
