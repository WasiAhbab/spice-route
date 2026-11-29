import "@/styles/globals.css";
import "@/styles/week4.css";
import "@/features/billing/styles/subscription.css";
import "@/features/billing/styles/week5.css";
import "@/features/admin/styles/admin-access.css";
import { ToastProvider } from "@/components/ui/toast";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Spice Route | Guest experience",
  description: "Make every guest experience count.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
