import type { NextConfig } from "next";
import { profile } from "./app/data/portfolio";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
    // Turbopack's on-disk cache has twice served a stale globals.css here:
    // once in `next dev` after scripted edits, and once in a Vercel build
    // (new HTML shipped with the previous deploy's stylesheet). Builds
    // take about 20 s without it; a wrong stylesheet in production costs
    // more.
    turbopackFileSystemCacheForDev: false,
    turbopackFileSystemCacheForBuild: false,
  },
  // The material lab (app/lab/page.dev.tsx) is a page only in development:
  // production builds never see it
  pageExtensions: process.env.NODE_ENV === "production" ? ["tsx", "ts", "jsx", "js"] : ["dev.tsx", "tsx", "ts", "jsx", "js"],
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Photos ask for 75; the 3D view's screenshots for 90 (app/page.tsx)
    qualities: [75, 90],
    formats: ["image/avif", "image/webp"],
    // Optimized copies are kept a month rather than 4 hours: the sources
    // (screenshots, the painting) change only with a deploy, which starts
    // a fresh cache anyway
    minimumCacheTTL: 2_678_400,
  },
  // One page: the universe (app/page.tsx), since 7 December 2026. Every
  // older address (the paper site's sections, the 3D city's, the
  // prototype's /universe) goes to it. Temporary, so the addresses stay free.
  async redirects() {
    return [
      ...["/about", "/projects", "/experience", "/interests", "/contact", "/map", "/universe", "/city"].map((source) => ({
        source,
        destination: "/",
        permanent: false,
      })),
      { source: "/city/:path*", destination: "/", permanent: false },
      // Short links to say aloud or print (richardlan.com/resume), read
      // from the profile so they follow it.
      { source: "/resume", destination: profile.resumeUrl, permanent: false },
      { source: "/github", destination: profile.githubUrl, permanent: false },
      { source: "/linkedin", destination: profile.linkedinUrl, permanent: false },
    ];
  },
  // public/ files are served with max-age=0, so every visit asked again
  // for the music (2.7 MB, on demand) and the screenshots. Their names
  // aren't content-hashed, so a day's cache plus a week of serving the
  // old copy while checking, not "immutable". ":path+" (at least one
  // segment), so /projects itself stays a redirect.
  async headers() {
    const cached = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];
    return [
      { source: "/audio/:path+", headers: cached },
      { source: "/projects/:path+", headers: cached },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
