import type { NextConfig } from "next";

// `npm run build` writes a plain static site to ./out, so it can be hosted anywhere.
// Set ASSET_PREFIX=. to make it work from a sub-folder.
const config: NextConfig = {
  output: "export",
  assetPrefix: process.env.ASSET_PREFIX || undefined,
  devIndicators: false,
};
export default config;
