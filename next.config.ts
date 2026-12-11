import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  // Whether invoicing is on here (a yes/no, never the key): the account
  // menu only links "Datos de facturación" where the page exists.
  env: { NEXT_PUBLIC_INVOICING: process.env.FACTURAPI_KEY ? "1" : "" },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  async redirects() {
    return [
      {
        source: "/configurador",
        destination: "/etiquetas-para-productos",
        permanent: true,
      },
      // The labels' old addresses; Next keeps the query (?editar=, ?pedido=).
      {
        source: "/etiquetas-digitales",
        destination: "/etiquetas-para-productos",
        permanent: true,
      },
      {
        source: "/etiquetas-laser",
        destination: "/etiquetas-en-hoja",
        permanent: true,
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: "etiqueta-ya",
  project: "etiqueta-ya",
  // Source maps upload only when SENTRY_AUTH_TOKEN is set (Vercel), so
  // production stack traces are readable; local and CI builds skip it.
  authToken: process.env.SENTRY_AUTH_TOKEN,
  widenClientFileUpload: true,
  // Only print upload logs in CI.
  silent: !process.env.CI,
});
