import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { CartProvider } from "@/components/cart/cart-provider";
import { ThemeLab } from "@/components/dev/theme-lab";
import { AuthNotice } from "@/components/site/auth-notice";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "EtiquetaYa",
  description:
    "Etiquetas personalizadas impresas y cortadas en Monterrey. Sube tu diseño, elige material y acabado.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es-MX"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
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
            {/* Palette switcher for `pnpm dev` and Vercel preview deploys (so the
              owner can compare themes from a link); never on production. */}
            {process.env.NODE_ENV === "development" ||
            process.env.VERCEL_ENV === "preview" ? (
              <ThemeLab />
            ) : null}
          </CartProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
