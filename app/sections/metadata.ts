import type { Metadata } from "next";
import { section, siteName, type SectionId } from "./registry.ts";

// Each section's one-line summary, its sticky note on the mind map's whole
// board (`note`: a few hand-written words, only restating the summary) and
// its page metadata (title and description), with what makes a page's
// metadata from them. Kept apart
// from the registry (./registry.ts), which every page's first load
// carries to the browser: these are read only on the server.
export const sectionWords: Record<SectionId, { summary: string; note: string; metadata: { title: string; description: string } }> = {
  home: {
    summary: "My name, what I do, and the way to everything else.",
    note: "my name, the way in",
    metadata: {
      title: "Richard Lan | Software Engineering Portfolio",
      description: "Portfolio of Richard Lan, a Computer Science student at the University of Waterloo seeking software engineering internship and co-op roles.",
    },
  },
  about: {
    summary: "Who I am and what I'm working toward.",
    note: "who I am",
    metadata: { title: "About", description: "About Richard Lan, a Computer Science student at the University of Waterloo." },
  },
  projects: {
    summary: "The software I've built, and my tools.",
    note: "what I've built",
    metadata: { title: "Projects", description: "Software projects by Richard Lan, with screenshots, code and live demos." },
  },
  experience: {
    summary: "Where I've worked and studied.",
    note: "work & study",
    metadata: { title: "Background", description: "Richard Lan's experience and education." },
  },
  interests: {
    summary: "What I do away from the keyboard.",
    note: "away from the keyboard",
    metadata: { title: "Interests", description: "What Richard Lan does away from the keyboard." },
  },
  contact: {
    summary: "Email, GitHub, LinkedIn and my résumé.",
    note: "email, links, résumé",
    metadata: { title: "Contact", description: "How to reach Richard Lan: email, GitHub, LinkedIn and résumé." },
  },
};

// The picture on share cards: the painting with my name on it
// (public/share-card.jpg, drawn by scripts/identity/make-identity.mjs).
// Named on every page, because a page's openGraph replaces its parent's
// whole, pictures included.
const shareCard = {
  url: "/share-card.jpg",
  width: 1200,
  height: 630,
  alt: "Richard Lan, CS student at the University of Waterloo: software engineering portfolio, over a painting of an overgrown park in autumn light.",
};

// The page's metadata, from the registry: its title and description, its
// canonical address, and the same for share cards. Only for home: every
// other section is an anchor on the same page, and an anchor ("/#about")
// is never a canonical address.
export const sectionMetadata = (id: "home"): Metadata => {
  const s = section(id);
  const m = sectionWords[id].metadata;
  const title = s.id === "home" ? m.title : `${m.title} | ${siteName}`;
  return {
    title: m.title,
    description: m.description,
    alternates: { canonical: s.href },
    openGraph: { type: "website", siteName, url: s.href, title, description: m.description, images: [shareCard] },
    twitter: { card: "summary_large_image", title, description: m.description, images: [shareCard] },
    ...(s.listed ? {} : { robots: { index: false, follow: false } }),
  };
};
