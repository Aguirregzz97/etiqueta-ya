import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/configurador",
        destination: "/etiquetas-digitales",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
