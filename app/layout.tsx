import type { Metadata } from "next";
import { getRequestLocale, isRtl } from "@/lib/locale";
import "./globals.css";

export const metadata: Metadata = {
  title: "Stock Keeper",
  description: "Family inventory tracking application · تطبيق تتبع مخزون العائلة"
};

export default async function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getRequestLocale();

  return (
    <html dir={isRtl(locale) ? "rtl" : "ltr"} lang={locale}>
      <body>{children}</body>
    </html>
  );
}