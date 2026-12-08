import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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

export default nextConfig;
