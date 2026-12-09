import { SiteAnalytics } from "@/components/site/site-analytics";
import { SITE_DESCRIPTION } from "@/lib/site";
import { siteUrl } from "@/lib/site-url";
import type { Metadata } from "next";
import { Archivo, Geist_Mono } from "next/font/google";
import NextTopLoader from "nextjs-toploader";
import { CartProvider } from "@/components/cart/cart-provider";
import { AuthNotice } from "@/components/site/auth-notice";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

// One family for the whole site: body text at normal width, headings wider
// (the wdth axis), like the type on product packaging.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "EtiquetaYa · Etiquetas personalizadas en Monterrey",
    template: "%s · EtiquetaYa",
  },
  description: SITE_DESCRIPTION,
  openGraph: { type: "website", locale: "es_MX", siteName: "EtiquetaYa" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es-MX"
      className={`${archivo.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <NextTopLoader
          color="var(--primary)"
          showSpinner={false}
          height={3}
          shadow={false}
        />
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <CartProvider>
            <SiteHeader />
            <AuthNotice />
            <div className="flex flex-1 flex-col">{children}</div>
            <SiteFooter />
          </CartProvider>
        </ThemeProvider>
        <SiteAnalytics />
      </body>
    </html>
  );
}
