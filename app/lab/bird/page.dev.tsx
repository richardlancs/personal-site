// /lab/bird: the origami bird and its studies (crane, swallow, swan, the chosen hybrid) alone, development only (a `.dev.tsx`
// page: next.config.ts pageExtensions). Its poses, its angles, a silhouette
// and a clay pass, the bloom on or off; driven by hand (drag to orbit) or
// by script (window.__bird), for the screenshots in docs/universe/companion/.
import BirdLab from "../../components/universe/lab/BirdLab";

export const metadata = { title: "Bird lab", robots: { index: false } };

export default function Page() {
  return <BirdLab />;
}
