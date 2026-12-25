import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets another device open the dev server: DEV_ORIGIN=<this machine's address>
  allowedDevOrigins: process.env.DEV_ORIGIN ? [process.env.DEV_ORIGIN] : [],
  // The submitted link should land on the main feature.
  redirects: async () => [{ source: "/", destination: "/staff", permanent: false }],
  outputFileTracingRoot: import.meta.dirname,
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
