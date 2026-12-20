// Celestial Awakening: the first scene of the universe (20 December 2026).
// A server component: its markup arrives in the page's HTML and its small
// script right after, so it shows at the first paint, before any of the
// site's JavaScript or three.js. Without scripts it never shows (the page is the plain
// document). The picture is scene.ts, the logic boot.ts, the stages
// stages.ts; the universe reports to it through window.__awaken
// (UniverseShell.tsx, World.create).

import { awakenScript } from "./script";
import { STAGES } from "./stages";
import "./awakening.css";

export default function Awakening({ name }: { name: string }) {
  // its script, by the hash of its contents (app/awaken.js/route.ts)
  const { hash } = awakenScript();
  return (
    <>
      <div id="uv-awaken" className="uv-awaken" data-nosnippet="" suppressHydrationWarning>
        <div className="uv-awaken-veil" />
        <canvas className="uv-awaken-canvas" aria-hidden="true" suppressHydrationWarning />
        <p className="uv-awaken-mark" aria-hidden="true">
          {name}
        </p>
        <p className="uv-awaken-status" aria-hidden="true" suppressHydrationWarning>
          {STAGES[0].label}
        </p>
        <div className="uv-awaken-bar" role="progressbar" aria-label="Loading the universe" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} suppressHydrationWarning />
        <p className="uv-awaken-sr" role="status" suppressHydrationWarning>
          Loading the universe
        </p>
        <div className="uv-awaken-help" role="alert" hidden suppressHydrationWarning>
          <p className="uv-awaken-help-text" suppressHydrationWarning>
          This is taking longer than usual.
        </p>
          <button type="button" data-aw="retry">
            Try again
          </button>
          <button type="button" data-aw="simple">
            Open the simple version
          </button>
        </div>
      </div>
      {/* parser-blocking on purpose and small: it must run before the
          page's own scripts, right after the markup it drives (fetched in
          parallel with the stylesheets, then from the cache for a year) */}
      {/* eslint-disable-next-line @next/next/no-sync-scripts -- it must run before the page's own scripts */}
      <script src={`/awaken.js?v=${hash}`} />
    </>
  );
}
