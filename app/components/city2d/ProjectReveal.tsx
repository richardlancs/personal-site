"use client";

import { useEffect } from "react";

// The projects wait behind the index (Projects.tsx): each project's panel
// is in the HTML but hidden, and its "See more" key on the index (a link
// to its anchor) shows it, one at a time. On the journey it takes its
// place in the row after the index, and the page glides there with its
// usual arrival (CityTrack measures again on "trackchange", before its own
// glide to the anchor); on the page read top to bottom it is simply there
// under the index. Its "Back to projects" key goes back to the index, and
// once the page has come to rest there the project is put away again.
// An address naming a project (#marketlab: a shared link, Back/Forward)
// shows it too. Without scripts every project shows (the noscript rule in
// Projects.tsx), and in print (reveal.css).

const REST_MS = 250; // no scroll this long: the glide back has ended

export default function ProjectReveal() {
  useEffect(() => {
    const projects = [...document.querySelectorAll<HTMLElement>("article.project")];
    const keys = [...document.querySelectorAll<HTMLAnchorElement>("a[data-reveal]")];
    const off = new AbortController();
    const signal = off.signal;
    let restTimer = 0;
    let stopRest = () => {};

    const show = (id: string | null) => {
      let changed = false;
      for (const p of projects) {
        // (on the mind map every project is a branch of its own, always shown: CityTrack.tsx)
        const hide = p.id !== id && !document.documentElement.hasAttribute("data-map");
        if (p.hidden !== hide) {
          p.hidden = hide;
          changed = true;
        }
      }
      for (const k of keys) k.setAttribute("aria-expanded", String(k.dataset.reveal === id));
      if (changed) dispatchEvent(new Event("trackchange"));
    };
    const named = (hash: string) => {
      const id = decodeURIComponent(hash.slice(1));
      return projects.some((p) => p.id === id) ? id : null;
    };

    // (put away once the page is at rest: after the glide back, or at once in still view)
    const putAway = () => {
      stopRest();
      const onScroll = () => {
        clearTimeout(restTimer);
        restTimer = window.setTimeout(() => {
          stopRest();
          if (!named(location.hash)) show(null);
        }, REST_MS);
      };
      addEventListener("scroll", onScroll, { passive: true, signal });
      stopRest = () => {
        clearTimeout(restTimer);
        removeEventListener("scroll", onScroll);
        stopRest = () => {};
      };
      onScroll();
    };

    show(named(location.hash));
    // (capture: before CityTrack's own click, which glides to the anchor)
    document.addEventListener(
      "click",
      (e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = (e.target as Element).closest?.("a[href^='#']") as HTMLAnchorElement | null;
        if (!a) return;
        const id = named(a.getAttribute("href")!);
        if (id) {
          stopRest();
          show(id);
        } else if (a.hasAttribute("data-close")) putAway();
      },
      { capture: true, signal },
    );
    addEventListener(
      "hashchange",
      () => {
        const id = named(location.hash);
        if (id) {
          stopRest();
          show(id);
        }
      },
      { signal },
    );
    return () => {
      stopRest();
      off.abort();
    };
  }, []);

  return null;
}
