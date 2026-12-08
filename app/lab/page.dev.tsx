// /lab: the material lab, development only. The file's `.dev.tsx` name
// makes it a page only under `next dev` (next.config.ts pageExtensions),
// so it is never built for production.
import { experience, profile, about, projects } from "../data/portfolio";
import MaterialLab from "../components/universe/lab/MaterialLab";

export const metadata = { title: "Material lab", robots: { index: false } };

export default function Lab() {
  const education = experience.find((e) => e.kind === "education");
  return (
    <MaterialLab
      text={{
        name: profile.name,
        line: education ? `Computer Science · ${education.organization}` : "",
        about: about.map((a) => a.heading),
        projects: projects.map((p) => p.title),
      }}
    />
  );
}
