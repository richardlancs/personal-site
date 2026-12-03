"use client";

import { useEffect, useRef, useSyncExternalStore, type PointerEvent } from "react";
import { DEFAULT_PAPER, NIGHT_PAPER, PAPER_KEY, currentPaper, type Paper } from "../../lib/paper";
import { REDUCED_MOTION } from "../../lib/still";

// The day/night key: a lamp's pull-cord (city.css, "The day/night cord").
// A thin cord comes down from the top of the screen through the bar, in
// the key's old place beside Sections, and ends in a brass bead hanging
// just under the bar. Pull the bead down and let go, and the paper turns:
// day (cream) to night (charcoal) and back (lib/paper.ts). A short pull
// springs back and changes nothing; a click, a tap, Enter or Space give
// the cord one tug of its own and turn it. It is a real toggle button
// ("Night mode", pressed at night), in the bar's tab order.
//
// The pull is the cord moving down as a whole (translate only), with some
// give: the further it goes, the harder it pulls. Let go and it springs
// back on --ease-spring. The new paper spreads from the bead as a circle
// of light (or of dark) over --t-morph, a view transition; in still view
// and with reduced motion it changes at once and the cord never tugs
// itself (a drag still follows the finger: that is the visitor's motion).
//
// A press applies at once, no reload: data-paper on <html>, saved in
// localStorage for the head script. The browser's theme-color follows the
// paper's own ground.

// How far the cord gives (px) and how far it must go to turn the paper
const GIVE = 56;
const TURN_AT = 22;
// Less than this is a click, not a pull
const SLOP = 4;

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-paper"] });
  return () => observer.disconnect();
}

// The browser's bar colour (theme-color) is the paper's ground
function syncThemeColor() {
  const paper = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim();
  if (!paper) return;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = paper;
}

const isStill = () => document.documentElement.getAttribute("data-still") === "on" || matchMedia(REDUCED_MOTION).matches;

// A motion token from city.css, in milliseconds
function token(name: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return parseFloat(value) * (value.endsWith("ms") ? 1 : 1000) || 0;
}

function choose(paper: Paper, from?: { x: number; y: number }) {
  const html = document.documentElement;
  try {
    localStorage.setItem(PAPER_KEY, paper);
  } catch {
    // Storage blocked: the choice still holds for this visit
  }
  const apply = () => {
    html.setAttribute("data-paper", paper);
    syncThemeColor();
  };
  if (isStill() || typeof document.startViewTransition !== "function") {
    apply();
    return;
  }
  if (!from) {
    document.startViewTransition(apply);
    return;
  }
  // The new paper spreads from the bead: a circle grows over the old one
  html.setAttribute("data-cord-turn", "");
  const turn = document.startViewTransition(apply);
  const reach = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y));
  turn.ready
    .then(() => {
      html.animate(
        { clipPath: [`circle(0px at ${from.x}px ${from.y}px)`, `circle(${reach}px at ${from.x}px ${from.y}px)`] },
        { duration: token("--t-morph"), easing: getComputedStyle(html).getPropertyValue("--ease-in-out").trim() || "ease-in-out", pseudoElement: "::view-transition-new(root)" },
      );
    })
    .catch(() => {});
  turn.finished.finally(() => html.removeAttribute("data-cord-turn"));
}

export default function DayNight() {
  // (on the server the paper isn't known: drawn unpressed until the page
  // is here; the cord looks the same on either paper)
  const paper = useSyncExternalStore<Paper | null>(subscribe, currentPaper, () => null);
  const night = paper === NIGHT_PAPER;
  // The saved paper's theme-color, once the page is here
  useEffect(syncThemeColor, []);

  const key = useRef<HTMLButtonElement>(null);
  const bead = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; y: number; pull: number; moved: boolean } | null>(null);
  // A pull already did (or didn't) turn the paper: the click after it is spent
  const spent = useRef(false);

  const beadCentre = () => {
    const box = bead.current?.getBoundingClientRect();
    return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : undefined;
  };
  const turn = () => choose(currentPaper() === NIGHT_PAPER ? DEFAULT_PAPER : NIGHT_PAPER, beadCentre());

  const setPull = (px: number) => key.current?.style.setProperty("--pull", `${px}px`);

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, y: event.clientY, pull: 0, moved: false };
    spent.current = false;
    event.currentTarget.setAttribute("data-pulling", "");
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const now = drag.current;
    if (!now || now.id !== event.pointerId) return;
    const down = event.clientY - now.y;
    if (Math.abs(down) > SLOP) now.moved = true;
    // The cord gives less the further it goes
    now.pull = down > 0 ? GIVE * (1 - Math.exp(-down / GIVE)) : 0;
    setPull(now.pull);
  };

  const letGo = (event: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const now = drag.current;
    if (!now || now.id !== event.pointerId) return;
    drag.current = null;
    event.currentTarget.removeAttribute("data-pulling");
    if (now.moved) {
      spent.current = true;
      if (!cancelled && now.pull >= TURN_AT) turn();
    }
    // Back up, with a little bounce (the transition in city.css)
    setPull(0);
  };

  const onClick = () => {
    if (spent.current) {
      spent.current = false;
      return;
    }
    // A click, a tap or a key: the cord tugs itself, then the paper turns
    const button = key.current;
    if (button && !isStill()) {
      button.removeAttribute("data-tug");
      void button.offsetWidth;
      button.setAttribute("data-tug", "");
    }
    turn();
  };

  return (
    <button
      ref={key}
      type="button"
      className="day-night"
      aria-label="Night mode"
      aria-pressed={night}
      title={night ? "Pull for day" : "Pull for night"}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => letGo(event)}
      onPointerCancel={(event) => letGo(event, true)}
      onClick={onClick}
      onAnimationEnd={(event) => event.currentTarget.removeAttribute("data-tug")}
    >
      <span className="day-night-cord" aria-hidden="true">
        <span ref={bead} className="day-night-bead" />
      </span>
    </button>
  );
}
