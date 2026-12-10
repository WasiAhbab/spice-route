import "@/styles/workspace-base.css";
import "@/styles/globals.css";
import "@/styles/management.css";
import "@/styles/guest-fields.css";
import "@/styles/directory-details.css";
import "@/styles/feedback-validation.css";
import "@/styles/brand.css";
import "@/styles/brand-visuals.css";
import "@/styles/motion.css";
import "@/styles/workspace-extras.css";
import "@/features/billing/styles/subscription.css";
import "@/features/billing/styles/payment-results.css";
import { PublicTutorialHelp } from "@/features/tutorial/components/public-tutorial-help";
import { ToastProvider } from "@/components/ui/toast";
import type { Metadata } from "next";
import localFont from "next/font/local";

const interfaceFont = localFont({
  src: "./fonts/dm-sans.woff2",
  weight: "400 700",
  variable: "--font-interface",
  display: "swap",
});

const displayFont = localFont({
  src: "./fonts/fraunces.woff2",
  weight: "400 700",
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Spice Route | Restaurant workspace",
  description:
    "Manage QR menus, kitchen tickets, table service, and guest feedback with Spice Route.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${interfaceFont.variable} ${displayFont.variable}`}>
      <body>
        <ToastProvider>
          {children}
          <PublicTutorialHelp />
        </ToastProvider>
      </body>
    </html>
  );
}
