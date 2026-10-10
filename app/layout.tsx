import type { Metadata } from "next";
import { Noto_Sans, Noto_Sans_Arabic } from "next/font/google";
import { t } from "@/lib/i18n";
import { getRequestLocale, isRtl } from "@/lib/locale";
import "./globals.css";

const notoSans = Noto_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-latin"
});

const notoSansArabic = Noto_Sans_Arabic({
  subsets: ["arabic"],
  display: "swap",
  variable: "--font-arabic"
});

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
    <html className={`${notoSans.variable} ${notoSansArabic.variable}`} dir={isRtl(locale) ? "rtl" : "ltr"} lang={locale}>
      <body>
        <a className="skip" href="#content">{t(locale, "nav.skip")}</a>
        <div id="content">{children}</div>
      </body>
    </html>
  );
}
