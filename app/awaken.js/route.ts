// The loading screen's script (components/universe/awakening/script.ts),
// built once with the site. Its address carries a hash of its contents
// (Awakening.tsx), so it may be cached for good.

import { awakenScript } from "../components/universe/awakening/script";

export function GET() {
  return new Response(awakenScript().js, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
