import type { NextConfig } from "next";
import { ACADEMY_META_PIXEL_DEFAULT } from "./src/lib/academy/meta-id";

/**
 * Marketing pages stay a static export.
 * Academy route handlers are named `route.academy.ts` and are compiled only
 * when ACADEMY_SERVER=1, which also serves the app from a Node server.
 * A normal `next build` does not include those handlers and still writes `out/`.
 *
 * When ACADEMY_SERVER=1, assetPrefix is /academy (not basePath) and the build
 * is a standalone Node server. The browser loads JS, CSS, fonts, images and
 * flight data under /academy. A normal build stays a static export.
 * The Cloudflare Worker must forward /academy* unchanged.
 */
const academyServer = process.env.ACADEMY_SERVER === "1";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_ACADEMY_META_PIXEL_ID:
      process.env.ACADEMY_META_PIXEL_ID ||
      process.env.NEXT_PUBLIC_ACADEMY_META_PIXEL_ID ||
      process.env.META_PIXEL_ID ||
      ACADEMY_META_PIXEL_DEFAULT,
  },
  ...(academyServer
    ? { assetPrefix: "/academy", output: "standalone" as const, serverExternalPackages: ["pg"] }
    : { output: "export" as const }),
  images: {
    unoptimized: !academyServer,
    remotePatterns: [
      { protocol: "https", hostname: "**.r2.dev", pathname: "/covers/**" },
    ],
  },
  pageExtensions: academyServer
    ? ["tsx", "ts", "jsx", "js", "academy.tsx", "academy.ts"]
    : ["tsx", "ts", "jsx", "js"],
};

export default nextConfig;
