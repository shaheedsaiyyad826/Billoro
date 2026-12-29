import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "BILLORA — Smart Business. Simple Billing.",
  description: "Manage customers, products, orders, invoices and business accounts."
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
