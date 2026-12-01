import "@/styles/workspace-base.css";
import "@/styles/globals.css";
import "@/styles/management.css";
import "@/styles/guest-fields.css";
import "@/styles/directory-details.css";
import "@/styles/feedback-validation.css";
import "@/styles/brand.css";
import "@/styles/motion.css";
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
