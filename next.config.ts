import type { NextConfig } from "next";

/**
 * Marketing pages stay a static export.
 * Academy route handlers are named `route.academy.ts` and are compiled only
 * when ACADEMY_SERVER=1, which also serves the app from a Node server.
 * A normal `next build` does not include those handlers and still writes `out/`.
 */
const academyServer = process.env.ACADEMY_SERVER === "1";

const nextConfig: NextConfig = {
  ...(academyServer ? {} : { output: "export" as const }),
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "**.r2.dev", pathname: "/covers/**" },
    ],
  },
  pageExtensions: academyServer
    ? ["tsx", "ts", "jsx", "js", "academy.tsx", "academy.ts"]
    : ["tsx", "ts", "jsx", "js"],
};

export default nextConfig;
