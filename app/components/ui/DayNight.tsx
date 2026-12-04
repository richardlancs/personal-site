"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { REDUCED_MOTION } from "../../lib/still";

// The lamp's cord on the bar (city.css, "The lamp's cord"). A thin cord
// comes down from the top of the screen through the bar, beside Sections,
// and ends in a brass bead hanging just under the bar. Pull the bead down
// and let go, and the spotlight switches: on, the page dims but for one
// circle of light on a card; off, the page as it was. The first time it
// comes on it shines on the main card (Home's: the name), then each time
// on a card chosen at random among those on the screen. A short pull
// springs back and changes nothing; a click, a tap, Enter or Space give
// the cord one tug of its own and switch it. It is a real toggle button
// ("Spotlight", pressed while on), in the bar's tab order. (The night
// paper it used to turn went on 4 December 2026: "get rid of the dark
// mode, instead make the tug light switch shine a spotlight".)
//
// The pull is the cord moving down as a whole (translate only), with some
// give: the further it goes, the harder it pulls. Let go and it springs
// back on --ease-spring. The light grows out of the bead and glides from
// card to card over --t-morph; in still view and with reduced motion it
// is simply there, and the cord never tugs itself (a drag still follows
// the finger: that is the visitor's motion). While on, the circle keeps
// to its card as the page scrolls or the journey moves.

// How far the cord gives (px) and how far it must go to switch the light
const GIVE = 56;
const TURN_AT = 22;
// Less than this is a click, not a pull
const SLOP = 4;

const isStill = () => document.documentElement.getAttribute("data-still") === "on" || matchMedia(REDUCED_MOTION).matches;

// A motion token from city.css, in milliseconds
function token(name: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return parseFloat(value) * (value.endsWith("ms") ? 1 : 1000) || 0;
}

// The main card: Home's, with the name
const main = () => document.querySelector<HTMLElement>("#home .panel") ?? document.getElementById("home");

// The cards on the screen now, at least a third of each in view
function onScreen(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(".panel")].filter((card) => {
    const r = card.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
    const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    return w > 0 && h > 0 && (w * h) / (r.width * r.height) > 1 / 3;
  });
}

export default function DayNight() {
  const [on, setOn] = useState(false);
  const key = useRef<HTMLButtonElement>(null);
  const bead = useRef<HTMLSpanElement>(null);
  const light = useRef<HTMLDivElement | null>(null);
  const target = useRef<HTMLElement | null>(null);
  const shone = useRef(false);
  const drag = useRef<{ id: number; y: number; pull: number; moved: boolean } | null>(null);
  // A pull already did (or didn't) switch the light: the click after it is spent
  const spent = useRef(false);

  // The circle on its card, as the card is on the screen now
  const aim = () => {
    const el = light.current;
    const card = target.current;
    if (!el || !card) return;
    const r = card.getBoundingClientRect();
    el.style.setProperty("--sx", `${r.left + r.width / 2}px`);
    el.style.setProperty("--sy", `${r.top + r.height / 2}px`);
    el.style.setProperty("--sr", `${Math.min(Math.hypot(r.width, r.height) / 2 + 24, Math.max(innerWidth, innerHeight))}px`);
  };

  // While on, keep up with the page (scroll, the journey, a resize)
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    const follow = () => {
      if (!light.current?.hasAttribute("data-glide")) aim();
      raf = requestAnimationFrame(follow);
    };
    raf = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(raf);
  }, [on]);

  useEffect(() => () => light.current?.remove(), []);

  const switchLight = () => {
    if (!light.current) {
      light.current = Object.assign(document.createElement("div"), { className: "spotlight" });
      light.current.setAttribute("aria-hidden", "true");
      document.body.append(light.current);
    }
    const el = light.current;
    if (el.hasAttribute("data-on")) {
      el.removeAttribute("data-on");
      setOn(false);
      return;
    }
    // The first time, the main card; after, one at random of those in view
    // (not the last one lit, where there's a choice)
    let card = main();
    if (shone.current) {
      const cards = onScreen();
      const others = cards.filter((c) => c !== target.current);
      const pool = others.length ? others : cards;
      if (pool.length) card = pool[Math.floor(Math.random() * pool.length)];
    }
    shone.current = true;
    target.current = card;
    // Out of the bead, then to the card
    const b = bead.current?.getBoundingClientRect();
    const still = isStill();
    if (!still && b) {
      el.removeAttribute("data-glide");
      el.style.setProperty("--sx", `${b.left + b.width / 2}px`);
      el.style.setProperty("--sy", `${b.top + b.height / 2}px`);
      el.style.setProperty("--sr", "0px");
      void el.offsetWidth;
      el.setAttribute("data-glide", "");
      window.setTimeout(() => el.removeAttribute("data-glide"), token("--t-morph"));
    }
    aim();
    el.setAttribute("data-on", "");
    setOn(true);
  };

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
      if (!cancelled && now.pull >= TURN_AT) switchLight();
    }
    // Back up, with a little bounce (the transition in city.css)
    setPull(0);
  };

  const onClick = () => {
    if (spent.current) {
      spent.current = false;
      return;
    }
    // A click, a tap or a key: the cord tugs itself, then the light switches
    const button = key.current;
    if (button && !isStill()) {
      button.removeAttribute("data-tug");
      void button.offsetWidth;
      button.setAttribute("data-tug", "");
    }
    switchLight();
  };

  return (
    <button
      ref={key}
      type="button"
      className="day-night"
      aria-label="Spotlight"
      aria-pressed={on}
      title={on ? "Pull to switch the spotlight off" : "Pull for a spotlight"}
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
