"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { pageSections, type SectionId } from "../../sections/registry";
import { focusPanel, panelOf } from "./jump";
import MapString from "./MapString";
import { arcTable, boardAngle, boardLayout, bounds, branch as limbTo, camera, fanLayout, fitScale, mapFits, pathD, pointAt, ringAngle, ringLayout, stringLayer, zoomPath, type Box, type Piece, type Pt, type Rect } from "./mapMath";
import { GLIDE_MS, glideEase, glideMs, glideOn, landing, nearestPlace, placeAt, scrollYForStop, stopAt, stopOffsets, trackFits } from "./trackMath";

// The horizontal journey (city-track.css): the six stations side by side,
// one long sheet you travel along. The page still scrolls down, as any page does
// (wheel, trackpad, keys, the scrollbar, touch); a tall runway holds a
// full-screen stage that stays put (sticky) while the track of stations in
// it moves left by exactly as much as the page has scrolled. Nothing here
// takes over a scroll: every wheel and pointer listener is passive, and
// none prevents anything.
//
// <html data-track="on"> turns it on, set before the first paint by the
// head script (lib/track.ts) when scripts run and the screen is at least
// TRACK_MIN; without it the page reads top to bottom as stacked sections
// (and the head script falls back to that if this never runs). This sets
// the runway's height from the track's width (--travel: how far the
// track moves) and measures again whenever a stop or the stage changes
// size, keeping you at the same place. Where the browser has
// scroll-driven animations the move is CSS (the runway's view timeline);
// elsewhere its scroll listener writes the track's transform each frame.
//
// The places: one per panel shown (each stop's, the project open, Skills'), where
// that panel stands in the middle of the screen (trackMath.ts). They are
// the page's snap targets (a zero-size .snap-mark in the runway at each:
// city-track.css snaps near one on a wide screen, onto one on the narrow
// layout), the keys' steps (ArrowLeft/Right, PageUp/PageDown, Space), and
// the section you're at (the "trackplace" event, as the nearest place
// changes: the metro map and the Sections menu read it).
//
// It also carries what a sideways page needs: an anchor (on load, a link,
// Back/Forward) to its panel, focus moved into a stop off the screen
// brings it on, and a sideways swipe or wheel (which no page scroll would
// answer) travels too, coming to rest on a place. Every jump, however far,
// glides along the city to its place (an eased glide, longer for a longer
// way but never past 1.6 s: trackMath.ts, glideMs), and gives way at once
// to your own scroll; with reduced motion (still view) every one cuts. A
// jump (a link, a key) takes focus to the panel it lands on.
//
// The mind map (laptops and desktops: <html data-map>, set with
// data-track="on" by the head script, and here as the screen changes;
// map.css): the same runway and the same scroll, but the track is a board.
// Home sits at its centre, the other stations on a ring around it
// (mapMath.ts: ringLayout), and one string (MapString.tsx) runs through
// every panel in order. How far you have scrolled is how far along the
// string you are: each frame the board moves so that point is the middle
// of the screen. It opens zoomed out on the whole board and eases in to
// Home; the "Whole map" key (and Esc, a card, a scroll to come back)
// zooms out and in again. No scroll timeline drives it: its arrivals are
// none, the panel you rest at lifts (data-here).

let marks: number[] | null = null;
// Each stop's scroll position (the page's, not the runway's), while the
// journey is on: the metro map reads these as its sections' places
export const trackMarks = () => marks;

/** The "trackplace" event's detail, the place you're at (ProgressLine reads its section) */
export type TrackPlace = { section: SectionId; title: string; n?: number; of?: number };
let place: TrackPlace | null = null;
// The last one announced, for a listener that comes after it
export const trackPlace = () => place;

// The mind map's spacing: between the ring's stations, between a project's branch cards
const RING_GAP = 720;
// (the projects hang small off Projects, and read at their own size when the camera goes out to one)
const TWIG_SCALE = 0.5;
const FAN_GAP = 40;
// (the whole board: the cards crowded round your name, overlapping, so it
// reads large; kept clear round a pin and a note, in screen px, for the
// cards' tilts; a note's corner, of its card, as large as one may grow; a
// card of words' margin, of its size, the one part of it that may go under;
// the projects leaning out round Projects this many degrees apart; the
// pins, in screen px; a string's sag, of its length)
const BOARD_PAD = 10;
const PIN_KEEP = 18;
const NOTE_W = 0.3;
const NOTE_H = 0.35;
const WORD_MARGIN = 0.06;
const BOARD_SPREAD = 46;
const PIN_R = 6.5;
const HUB_R = 10;
const PIN_IN = 16;
const BOARD_SAG = 0.025;
// (close up: a pin's and the hub's radius, its centre this far into its card's top, in board px)
const PIN_CLOSE = 10;
const HUB_CLOSE = 14;
const PIN_TOP = 14;
// (a pin's picture, public/board/pin-*.webp: its side, in head radii, and
// its head's centre, of its side; the colours by turn, the hub's apart)
const PIN_IMG = { size: 3.2, x: 0.5, y: 0.5 };
// (its shadow's picture, cast to the right: its side, in head radii, the
// head's centre across it; how dark it falls; and how long, the nearest
// the light and the farthest)
const PIN_SHADE = { size: 8, x: 0.3, dark: 0.42, near: 0.35, far: 1.25 };
const PIN_COLOURS = ["red", "blue", "yellow", "green"];
// (and Home, your name, drawn larger there, round its centre: map.css)
const HOME_GROW = 3;
// (a card growing into its full self, or shrinking into its face: city.css --t-morph)
const MORPH_MS = 460;
// (a camera move's length per screen of its way: mapMath's zoomPath S, d3's
// 1000·ρ/√2 ms a unit eased down so the board's long ways stay within the glides' cap)
const ZOOM_MS = 520;
// (how far a rope between two sections bows)
const ROPE_SAG = 0.1;
// (room above a project's card for the bar and the way back)
const BACK_ROOM = 150;
const FAN_SPREAD = 24;
const SETTLE_MS = 150; // still this long, the journey has stopped
// Where the arrows are someone else's: a field, a dialog, a menu
const SKIP = "input, textarea, select, [contenteditable], dialog, [popover]";
// ...and Space, which presses these
const PRESS = "button, summary, [role=button]";

type Place = { x: number; panel: HTMLElement; stop: number; at: TrackPlace };

export default function CityTrack({ children }: { children: ReactNode }) {
  const runway = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const run = runway.current;
    const stage = run?.firstElementChild as HTMLElement | null;
    const track = stage?.querySelector<HTMLElement>(".track");
    const snaps = run?.querySelector<HTMLElement>(".track-snaps");
    if (!run || !stage || !track || !snaps) return;
    const html = document.documentElement;
    const stops = [...track.querySelectorAll<HTMLElement>(":scope > .station")];
    const panels = [...track.querySelectorAll<HTMLElement>(".panel")];
    // (a project put away behind the index, ProjectReveal.tsx, has no place)
    const shown = (p: HTMLElement) => p.getClientRects().length > 0;
    const cssDriven = CSS.supports("animation-timeline: view()");
    const narrow = matchMedia("(max-aspect-ratio: 1 / 1)");
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const fine = matchMedia("(hover: hover) and (pointer: fine)");
    const svg = stage.querySelector<SVGSVGElement>(".map-string");
    const zoomKey = stage.querySelector<HTMLButtonElement>(".map-zoom");
    let offsets = [0];
    let places: Place[] = [];
    let top = 0;
    let vw = 0;
    let travel = 0;
    let raf = 0;
    let aim = -1; // the place a key's step is heading for
    let aimTimer = 0;
    // A jump under way (where to, along the track; its frame; the scroll it
    // last wrote)
    let pending = -1;
    let glideRaf = 0;
    let wrote = -1;

    const on = () => html.dataset.track === "on";
    const map = () => on() && html.hasAttribute("data-map");
    const wide = () => html.hasAttribute("data-overview");
    // The map's string (a polyline, its arc lengths), the camera that shows
    // the whole board, and a camera other than the string's while one is
    // shown (the whole board, the opening, a zoom under way)
    let poly: Pt[] = [];
    let table: number[] = [];
    let whole = { p: { x: 0, y: 0 }, k: 1 };
    // (the whole board's cards, your name first: its strings' data-card)
    let boardCards: HTMLElement[] = [];
    let view: { p: Pt; k: number } | null = null;
    let zoomRaf = 0;
    let opening = false;
    // Each card's box in both looks (measureMap): close up, its top-left
    // on the board and its size as drawn; on the whole board, the matrix
    // that sets it there (its turn, its scale), its own size and scale.
    // So the camera can be said in either look, and the board change
    // looks while nothing moves (snap) and the camera alone moves
    const looks = new Map<HTMLElement, [Rect, DOMMatrix, number, number, number]>();
    const toWhole = (v: { p: Pt; k: number }, card?: HTMLElement) => {
      const q = card && looks.get(card);
      if (!q) return v;
      const [r, mx, W, H, t] = q;
      return { p: mx.transformPoint({ x: ((v.p.x - r.x) / r.w) * W, y: ((v.p.y - r.y) / r.h) * H }), k: (v.k * r.w) / (W * t) };
    };
    // The board changes looks at once, nothing on it easing (map.css:
    // data-snap), for a frame or two
    const snap = (change: () => void) => {
      html.setAttribute("data-snap", "");
      change();
      requestAnimationFrame(() => requestAnimationFrame(() => html.removeAttribute("data-snap")));
    };
    // A card between its two forms (its board face, its full self): its
    // box measured before the board changes looks and after, then drawn
    // from the one to the other (transform only, from its own origin) as
    // what it holds fades in, so it grows into its full self coming in
    // and shrinks into its face going out, before the camera goes (a card
    // changing shape under a moving camera, or its insides fading, each
    // its own moving layer, dropped frames). Its insides fade in coming
    // in. None in still view
    const morph = (card: HTMLElement | undefined, change: () => void, fade?: boolean) => {
      const a = card?.getBoundingClientRect();
      change();
      if (!card || !a || still() || calm.matches) return;
      const b = card.getBoundingClientRect();
      const k = b.width / (card.offsetWidth || 1);
      if (!b.width || !b.height) return;
      const [ox, oy] = getComputedStyle(card).transformOrigin.split(" ").map(parseFloat);
      const [fx, fy] = [ox / (card.offsetWidth || 1), oy / (card.offsetHeight || 1)];
      const dx = (a.left + fx * a.width - b.left - fx * b.width) / k;
      const dy = (a.top + fy * a.height - b.top - fy * b.height) / k;
      // (coming in, easing out to rest; going out, gathering speed into the flight)
      // (in and out of rest, as the camera is: sine in and out, so its
      // speed is nil where it hands on to the camera or takes over from it)
      const how = { duration: fade ? MORPH_MS : MORPH_MS * 0.7, easing: "cubic-bezier(0.37, 0, 0.63, 1)" };
      const go = card.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${a.width / b.width}, ${a.height / b.height})` }, { transform: "none" }], how);
      if (fade) for (const c of card.children) c.animate([{ opacity: 0 }, { opacity: 1 }], how);
      return go;
    };
    // The card at your place on the string
    const herePanel = () => places[nearestPlace(along(), xs())]?.panel;
    // The projects' branches: each card's box on the board, and the one shown
    const branchy = (p: Element) => p.matches("article.project");
    const branchBox = new Map<HTMLElement, { x: number; y: number; w: number; h: number }>();
    // Where the camera looks to read a project: its card at its own size,
    // in the middle, or one taller than the room hung from just under the
    // way back (map.css: .map-back), its foot clear of the metro map
    const reading = (card: HTMLElement) => {
      const r = branchBox.get(card)!;
      const k = 1 / TWIG_SCALE;
      const vh = stage.clientHeight;
      const room = vh - BACK_ROOM - 120;
      const y = r.h * k <= room ? r.y + r.h / 2 : r.y + (vh / 2 - BACK_ROOM) / k;
      return { p: { x: r.x + r.w / 2, y }, k };
    };
    let branch: HTMLElement | null = null;
    // The ropes between sections: each end's point, station and panel
    // (a branch from the name is one too, with its ink: a way home and out)
    type Rope = { a: Pt; sa: number; pa: HTMLElement; b: Pt; sb: number; pb: HTMLElement; bend: number; ink?: number };
    let ropes: Rope[] = [];
    const still = () => html.dataset.still === "on";
    const along = () => Math.min(Math.max(scrollY - top, 0), travel);
    const xs = () => places.map((p) => p.x);
    const stopGlide = () => {
      cancelAnimationFrame(glideRaf);
      glideRaf = 0;
      pending = -1;
      wrote = -1;
    };
    // A move along the track to x: a cut (still view, reduced motion), or
    // a glide, however far: one eased move a frame at a time (glideMs,
    // glideEase), the snapping let go meanwhile (data-free; it comes back
    // at settle, the glide resting exactly on its place). Your own scroll (a wheel, a finger, the scrollbar, a key) moves
    // the page from where the glide left it: the glide gives way at once.
    // A second call for the same place while
    // one is under way (a link's focus, its hash) is the same jump.
    const glide = (x: number, instant = still()) => {
      const to = Math.min(Math.max(x, 0), travel);
      const from = along();
      if (glideRaf && Math.abs(pending - to) < 1) return;
      if (Math.abs(to - from) < 1) return;
      // (sent on while under way: it carries straight on, never stopping to start again)
      const ease = glideRaf ? glideOn : glideEase;
      stopGlide();
      if (instant || calm.matches || document.hidden) return scrollTo({ top: top + to, behavior: "instant" });
      pending = to;
      html.setAttribute("data-free", "");
      const t0 = performance.now();
      const ms = glideMs(to - from, vw);
      const step = (t: number) => {
        glideRaf = 0;
        if (wrote >= 0 && Math.abs(scrollY - wrote) > 2) return stopGlide();
        const k = ease((t - t0) / ms);
        scrollTo({ top: top + from + (to - from) * k, behavior: "instant" });
        wrote = scrollY;
        if (k < 1) glideRaf = requestAnimationFrame(step);
        else stopGlide();
      };
      glideRaf = requestAnimationFrame(step);
    };
    // Where to stop to show `el` (its panel: panelOf): with that panel in
    // the middle of the screen, as it stands at its stop's start (a stop's
    // one panel) or in its own screen of a row (Projects), never before
    // the stop's start (a phone's sheets are the screen's width) (where it
    // is laid out, --at, not where it is drawn: one still on its way in is
    // shifted by its arrival)
    const xFor = (el: Element, i: number) => {
      const p = panelOf(el);
      if (map()) return (places.find((q) => q.panel === p) ?? places.find((q) => q.stop === i))?.x ?? 0;
      const x = parseFloat(p.style.getPropertyValue("--at"));
      return Number.isNaN(x) ? offsets[i] : Math.max(offsets[i], x - (vw - Math.min(p.offsetWidth, vw)) / 2);
    };
    const stopOf = (el: Element) => stops.findIndex((s) => s.contains(el));

    // The stop an address names (#projects), or the panel in it (#skills,
    // a project), there; from a link, focus goes with it
    const toHash = (hash: string, instant?: boolean, focus = false) => {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)) || "home");
      const i = el ? stopOf(el) : -1;
      if (!el || i < 0) return;
      const card = map() ? el.closest<HTMLElement>("article.project") : null;
      if (card) {
        toBranch(card);
        if (focus) focusPanel(el);
        return;
      }
      leave();
      glide(xFor(el, i), instant);
      if (focus) focusPanel(el);
    };

    // What each panel says while it overflows: a region in the Tab order
    // (named by its heading), so the keys can scroll it; at rest, it only
    // takes focus from a jump (tabIndex -1). What it had is put back.
    const had = new Map(panels.map((p) => [p, ["tabindex", "role", "aria-labelledby"].map((a) => p.getAttribute(a))] as const));
    const mark = (p: HTMLElement, scrolls: boolean) => {
      const [tab, role, label] = had.get(p)!;
      p.setAttribute("tabindex", scrolls ? "0" : (tab ?? "-1"));
      const region = scrolls && p.localName === "div";
      const head = p.querySelector("h1[id], h2[id], h3[id]");
      for (const [a, own, v] of [["role", role, "region"], ["aria-labelledby", label, head?.id]] as const) {
        if (region && !own && v) p.setAttribute(a, v);
        else if (own) p.setAttribute(a, own);
        else p.removeAttribute(a);
      }
    };

    // A panel scrolls inside only if it has more than it shows, and only
    // once the journey has stopped at its place (data-open). While the
    // city moves, no panel sliding under the pointer or the finger can
    // catch the scroll; over one between places, or one that fits, it
    // always moves the city. At its end an open panel hands the scroll on
    // (city-track.css: it chains), so the journey goes on. One well off
    // the screen starts again from its top.
    let settleTimer = 0;
    const settle = () => {
      const x = along();
      for (const { x: px, panel: p } of places) {
        const scrolls = p.scrollHeight > p.clientHeight + 1;
        mark(p, scrolls);
        const here = Math.abs(x - px) <= 2 && !wide();
        p.toggleAttribute("data-open", scrolls && here);
        p.toggleAttribute("data-here", here && map());
        const r = p.getBoundingClientRect();
        if (r.right < -vw || r.left > 2 * vw) p.scrollTop = 0;
      }
      if (now >= 0 && !opening) stamp(now);
      if (map()) noteRopes();
      if (branch && !zoomRaf) {
        mark(branch, branch.scrollHeight > branch.clientHeight + 1);
        branch.toggleAttribute("data-open", branch.scrollHeight > branch.clientHeight + 1);
      }
    };
    // The place you're at, for the bar's label: announced as it changes
    let now = -1;
    // On the mind map the address follows you: the place you're at (its
    // section, or #skills), written over the current entry (no new history,
    // no jump); Home is the bare page
    const stamp = (k: number) => {
      if (!map() || branch || !places[k]) return;
      const id = places[k].panel.id || stops[places[k].stop].id;
      const url = id === "home" ? location.pathname + location.search : `#${id}`;
      if (`#${id}` !== location.hash && !(id === "home" && !location.hash)) history.replaceState(history.state, "", url);
    };
    const announce = () => {
      if (!places.length) return;
      const k = nearestPlace(along(), xs());
      if (k === now) return;
      now = k;
      place = places[k].at;
      dispatchEvent(new CustomEvent("trackplace", { detail: place }));
      if (!glideRaf && !opening) stamp(k);
    };
    // The map's camera: the point on the string you've scrolled to, at reading size
    const cam = () => view ?? { p: pointAt(poly, table, along()), k: 1 };
    const frame = () => {
      raf = 0;
      announce();
      if (map()) {
        if (!poly.length) return;
        const c = cam();
        track.style.transform = camera(c.p, c.k, vw, stage.clientHeight);
        return;
      }
      if (cssDriven) return;
      track.style.transform = `translateX(${-along()}px)`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(frame);
      if (!settleTimer) for (const p of panels) p.removeAttribute("data-open");
      clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        settleTimer = 0;
        // (a glide that paused a moment is still under way)
        if (glideRaf) return;
        pending = -1;
        if (free < 0) html.removeAttribute("data-free");
        settle();
      }, SETTLE_MS);
    };

    // A zoom from the camera now to `to` (null: back to the string, at
    // reading size): eased, the scale on a log scale; a cut in still view
    // along van Wijk and Nuij's path (mapMath: zoomPath), eased in and out
    // (glideEase), as long as the way is (ZOOM_MS: per screen of it, within
    // the glides' 0.6 to 1.6 s)
    const zoomTo = (to: { p: Pt; k: number } | null, ms?: number, then?: () => void) => {
      cancelAnimationFrame(zoomRaf);
      zoomRaf = 0;
      const from = cam();
      const path = zoomPath(from, to ?? { p: pointAt(poly, table, along()), k: 1 }, vw);
      ms ??= Math.round(Math.min(GLIDE_MS.max, Math.max(GLIDE_MS.min + 100, path.S * ZOOM_MS)));
      const done = () => {
        zoomRaf = 0;
        opening = false;
        view = to;
        then?.();
        frame();
        settle();
      };
      if (still() || calm.matches || document.hidden || ms <= 0) return done();
      const t0 = performance.now();
      const step = (t: number) => {
        const u = glideEase((t - t0) / ms);
        view = path.at(u);
        frame();
        if (u < 1) zoomRaf = requestAnimationFrame(step);
        else done();
      };
      zoomRaf = requestAnimationFrame(step);
    };
    // The whole board (the key, aria-pressed) or back to the string
    // Out: the board takes its whole look at once, the camera put where
    // it shows the card you're at as it was (at its size, its middle where
    // it was), then the camera alone goes out. In: the camera alone goes
    // in, to that card as the whole board shows it, and there the board
    // takes its close look at once. So nothing on the board moves while
    // the camera does (it was every station, card and note easing under a
    // moving camera that dropped the frames)
    const intoClose = (to: { p: Pt; k: number } | null, card: HTMLElement | undefined, then?: () => void) => {
      turns++;
      entering = true;
      const goal = to ?? { p: pointAt(poly, table, along()), k: 1 };
      zoomTo(toWhole(goal, card), undefined, () =>
        morph(card, () => {
          entering = false;
          snap(() => html.removeAttribute("data-overview"));
          view = to;
          then?.();
          frame();
        }, true),
      );
    };
    let turns = 0;
    // (a zoom in under way: the board still wears its whole look until it
    // lands, so the key asked for the whole board again turns it back)
    let entering = false;
    const overview = (open: boolean) => {
      if (map() && open && entering && wide()) {
        entering = false;
        turns++;
        zoomKey?.setAttribute("aria-pressed", "true");
        return zoomTo(whole);
      }
      if (!map() || open === wide()) return;
      turns++;
      zoomKey?.setAttribute("aria-pressed", String(open));
      if (!open) return intoClose(null, herePanel());
      const card = branch ?? herePanel();
      const from = cam();
      cancelAnimationFrame(zoomRaf);
      zoomRaf = 0;
      const shrink = morph(card, () => {
        snap(() => html.setAttribute("data-overview", ""));
        for (const p of panels) p.removeAttribute("data-open");
        view = toWhole(from, card);
        frame();
      });
      const mine = ++turns;
      if (!shrink) return zoomTo(whole);
      shrink.finished.then(() => mine === turns && wide() && zoomTo(whole), () => {});
    };
    // A project's branch, off the string: the camera goes out to its card
    // (the string's place stays at Projects, so a scroll goes on from there)
    const toBranch = (card: HTMLElement) => {
      const q = branchBox.get(card);
      if (!map() || !q) return;
      const fromWhole = wide();
      zoomKey?.setAttribute("aria-pressed", "false");
      const index = places.find((p) => p.stop === stopOf(card));
      if (index) glide(index.x, true);
      const go = () => {
        branch = card;
        html.setAttribute("data-branch", "");
        if (location.hash !== `#${card.id}`) history.replaceState(history.state, "", `#${card.id}`);
      };
      if (location.hash !== `#${card.id}`) history.replaceState(history.state, "", `#${card.id}`);
      if (fromWhole) return intoClose(reading(card), card, go);
      go();
      zoomTo(reading(card));
    };
    const leave = () => {
      if (!branch) return;
      branch.removeAttribute("data-open");
      branch = null;
      html.removeAttribute("data-branch");
      zoomTo(null);
    };
    // A rope clicked: the camera travels along it to its far end (the end
    // farther from where you are), quick at first and slowing as it
    // arrives (ease out), then the page is set at that end's place. From
    // the whole board it zooms in on the way.
    // Which end a way takes you to from p (true: its a end). A way with
    // Home at one end: Home, unless you're there already (or on the whole
    // board, where it goes out to the section); any other, its far end.
    const toA = (r: Rope, p: Pt) => {
      const d = (q: Pt) => Math.hypot(p.x - q.x, p.y - q.y);
      const homeA = r.sa === 0 && !wide() && d(r.a) > 2;
      const homeB = r.sb === 0 && !wide() && d(r.b) > 2;
      return homeA || (!homeB && d(r.a) > d(r.b));
    };
    // Each way's faint note, where it would take you from here
    const noteRopes = () => {
      if (!svg || !ropes.length) return;
      const p = cam().p;
      ropes.forEach((r, i) => {
        const a = toA(r, p);
        const to = a ? r.sa : r.sb;
        const words = to === 0 ? "To Home" : `To ${pageSections[to].title}`;
        for (const note of svg.querySelectorAll(`[data-rope="${i}"] .rope-note`)) note.textContent = words;
      });
    };
    const travelRope = (i: number) => {
      const r = ropes[i];
      if (!map() || !r) return;
      const from = cam();
      const far = toA(r, from.p);
      const line = limbTo(r.a, r.b, r.bend);
      if (far) line.reverse();
      const panel = far ? r.pa : r.pb;
      const goal = places.find((q) => q.panel === panel);
      if (!goal) return;
      if (branch) {
        branch.removeAttribute("data-open");
        branch = null;
        html.removeAttribute("data-branch");
      }
      html.removeAttribute("data-overview");
      zoomKey?.setAttribute("aria-pressed", "false");
      cancelAnimationFrame(zoomRaf);
      opening = false;
      const end = () => {
        zoomRaf = 0;
        view = null;
        glide(goal.x, true);
        frame();
        settle();
        focusPanel(panel);
      };
      const path = [from.p, ...line];
      const lengths = arcTable(path);
      const length = lengths[lengths.length - 1] ?? 0;
      if (still() || calm.matches || document.hidden) return end();
      const ms = Math.min(1600, Math.max(700, length / 2));
      const t0 = performance.now();
      const step = (t: number) => {
        const u = Math.min(1, (t - t0) / ms);
        const e = glideEase(u);
        view = { p: pointAt(path, lengths, length * e), k: from.k * (1 / from.k) ** e };
        frame();
        if (u < 1) zoomRaf = requestAnimationFrame(step);
        else end();
      };
      zoomRaf = requestAnimationFrame(step);
    };
    // The opening cut short (a wheel, a key, a press): straight to Home
    const interrupt = () => {
      if (!opening) return;
      cancelAnimationFrame(zoomRaf);
      zoomRaf = 0;
      opening = false;
      view = null;
      frame();
    };

    // The map's board, measured: the stations on the ring, the string
    // through every panel shown, the places along it (their arc lengths)
    const placeOf = (p: HTMLElement, stop: number, rows: Map<number, HTMLElement[]>): TrackPlace => {
      const s = pageSections[stop];
      const sub = s.subsections?.find((u) => u.href === `/#${p.id}`);
      const at: TrackPlace = { section: s.id, title: sub?.title ?? s.title };
      if (p.matches("article")) {
        const row = rows.get(stop) ?? [...stops[stop].querySelectorAll<HTMLElement>("article.panel")].filter(shown);
        rows.set(stop, row);
        // (its name as read: the heading less its number, hidden from assistive technology)
        const name = [...(p.querySelector("h3")?.childNodes ?? [])].filter((c) => !(c instanceof Element && c.getAttribute("aria-hidden") === "true"));
        Object.assign(at, { title: name.map((c) => c.textContent).join("").trim() || s.title, n: row.indexOf(p) + 1, of: row.length });
      }
      return at;
    };
    // The sizes last seen of what the ResizeObserver watches, per look
    // (close up, the whole board): the board's faces change every card's
    // size as it zooms out and back, and both looks are measured at once
    // (measureMap), so a change of look alone measures nothing again
    let watched: HTMLElement[] = [];
    // (a px or two either way is the rounding of a scaled board, not a change)
    const seen = [new WeakMap<Element, number[]>(), new WeakMap<Element, number[]>()];
    const sizeOf = (e: Element) => (e instanceof HTMLElement ? [e.offsetWidth, e.offsetHeight] : [0, 0]);
    const moved = (a: number[] | undefined, b: number[]) => !a || Math.abs(a[0] - b[0]) > 2 || Math.abs(a[1] - b[1]) > 2;
    const remember = (open: boolean) => {
      for (const e of watched) seen[+open].set(e, sizeOf(e));
    };
    const measureMap = () => {
      const x = along();
      const was = places.findIndex((p) => Math.abs(p.x - x) <= 2);
      vw = stage.clientWidth;
      const vh = stage.clientHeight;
      // (every project shows on the map: ProjectReveal.tsx leaves them be)
      for (const c of panels.filter(branchy)) c.hidden = false;
      // Read with the whole board's looks on or off (its cards are their
      // board faces there, other sizes), the moves between the two held
      // still meanwhile (map.css: data-measuring)
      const as = <T,>(open: boolean, read: () => T): T => {
        const was = wide();
        html.setAttribute("data-measuring", "");
        html.toggleAttribute("data-overview", open);
        const out = read();
        remember(open);
        html.toggleAttribute("data-overview", was);
        void track.offsetWidth;
        html.removeAttribute("data-measuring");
        return out;
      };
      const size = (e: HTMLElement) => ({ w: e.offsetWidth, h: e.offsetHeight });
      // A card's box in its station (offsets: no transform counts)
      const inStop = (p: HTMLElement) => {
        let x = 0;
        let y = 0;
        let e: HTMLElement | null = p;
        for (; e && !stops.includes(e); e = e.offsetParent as HTMLElement | null) {
          x += e.offsetLeft;
          y += e.offsetTop;
        }
        return { x, y, ...size(p), k: e ? stops.indexOf(e) : 0 };
      };
      // The projects, each a branch of its own fanned out beyond Projects
      // (map.css lays them on the board, out of the row); the ring counts
      // Projects and its fan as one, so nothing lands on them
      const cards = panels.filter(branchy);
      const pi = cards.length ? stopOf(cards[0]) : -1;
      const m = stops.length - 1;
      const twig = (b: Box) => ({ w: b.w * TWIG_SCALE, h: b.h * TWIG_SCALE });
      // The stations round the name and the projects off Projects: each
      // station's top-left, each project's rect
      const cluster = (boxes: Box[], twigs: Box[], gap: number, twigGap: number, spread: number) => {
        const fan = pi > 0 ? fanLayout(twigs, ringAngle(pi, m), boxes[pi], twigGap, spread) : [];
        const own = pi > 0 ? { x: -boxes[pi].w / 2, y: -boxes[pi].h / 2, ...boxes[pi] } : null;
        const u = own && bounds([own, ...fan.map((q, j) => ({ ...q, ...twigs[j] }))], 0);
        const at = ringLayout(
          boxes.map((b, k) => (u && k === pi ? u : b)),
          gap,
        ).map((q, k) => (own && u && k === pi ? { x: q.x + own.x - u.x, y: q.y + own.y - u.y } : q));
        return { at, twigs: fan.map((q, j) => ({ x: at[pi].x - own!.x + q.x, y: at[pi].y - own!.y + q.y, ...twigs[j] })) };
      };
      // Close up: far apart to read
      const close = as(false, () => {
        const showing = panels.filter((p) => shown(p) && !branchy(p));
        return { boxes: stops.map(size), twigs: cards.map((c) => twig(size(c))), showing, rel: showing.map(inStop) };
      });
      // (the projects are off the string: a "See more" reaches each)
      const { showing } = close;
      const { at, twigs: cardRects } = cluster(close.boxes, close.twigs, RING_GAP, FAN_GAP, FAN_SPREAD);
      branchBox.clear();
      cards.forEach((c, j) => {
        const r = cardRects[j];
        c.style.setProperty("--px", `${r.x - at[pi].x}px`);
        c.style.setProperty("--py", `${r.y - at[pi].y}px`);
        branchBox.set(c, r);
      });
      // A panel's centre on the board
      const pts = close.rel.map((r) => ({ x: r.x + r.w / 2 + at[r.k].x, y: r.y + r.h / 2 + at[r.k].y }));
      // The way a scroll goes: out from the name along each section's
      // branch to its card (Projects: on to Skills beside it, and back),
      // and back along the branch to the name for the next; ending at the last
      const home = pts[0];
      const route: Pt[] = [home];
      const at0 = new Map<HTMLElement, number>([[showing[0], 0]]);
      const limbs: { stop: number; poly: Pt[] }[] = [];
      // A rope from each section's last card to the next one's first (its
      // ends and their stations, so the whole board's drawing can move them)
      ropes = [];
      let last: { q: Pt; stop: number; p: HTMLElement } | null = null;
      for (let k = 1; k < stops.length; k++) {
        const mine = showing.map((p, j) => [p, pts[j]] as const).filter(([p]) => stopOf(p) === k);
        if (!mine.length) continue;
        limbs.push({ stop: k, poly: limbTo(home, mine[0][1]) });
        // The way a scroll goes: out from the name along the first
        // section's branch, then along each rope straight to the next
        const way = last ? limbTo(last.q, mine[0][1], ROPE_SAG) : limbs[limbs.length - 1].poly;
        if (last) ropes.push({ a: last.q, sa: last.stop, pa: last.p, b: mine[0][1], sb: k, pb: mine[0][0], bend: ROPE_SAG });
        route.push(...way.slice(1));
        at0.set(mine[0][0], route.length - 1);
        for (const [p, q] of mine.slice(1)) {
          route.push(q);
          at0.set(p, route.length - 1);
        }
        last = { q: mine[mine.length - 1][1], stop: k, p: mine[mine.length - 1][0] };
      }
      // ...and the circle closed: from the last section (Contact) back to
      // the name (off the scroll's way: a click on it travels it)
      if (last && last.stop > 1) ropes.push({ a: last.q, sa: last.stop, pa: last.p, b: home, sb: 0, pb: showing[0], bend: ROPE_SAG });
      // The branches from the name, each a way between Home and its section
      // (none to the last: the closing rope is its one string to the name)
      limbs.forEach(({ stop }, j) => {
        if (last && last.stop > 1 && stop === last.stop) return;
        const k = showing.findIndex((p) => stopOf(p) === stop);
        ropes.push({ a: home, sa: 0, pa: showing[0], b: pts[k], sb: stop, pb: showing[k], bend: 0.12, ink: j % 3 });
      });
      poly = route;
      table = arcTable(poly);
      travel = table[table.length - 1] ?? 0;
      run.style.setProperty("--travel", `${travel}px`);
      top = run.getBoundingClientRect().top + scrollY;
      const rows = new Map<number, HTMLElement[]>();
      places = showing.map((p) => {
        const stop = stopOf(p);
        return { x: table[at0.get(p) ?? 0] ?? 0, panel: p, stop, at: placeOf(p, stop, rows) };
      });
      offsets = stops.map((_, k) => places.find((q) => q.stop === k)?.x ?? 0).concat(travel);
      marks = stops.map((_, k) => top + offsets[k]);
      // The drawing close up: each branch and rope a red string, as on the
      // whole board, under the cards; a twig off Projects to each project;
      // a pin in each card's top, your name's the hub
      const b = bounds([...stops.map((_, k) => ({ ...at[k], ...close.boxes[k] })), ...cardRects], 80);
      // (close up, the board under it all: map.css's ground, --close-*)
      {
        const g = bounds([...stops.map((_, k) => ({ ...at[k], ...close.boxes[k] })), ...cardRects], 900);
        for (const [v, n] of [["x", g.x], ["y", g.y], ["w", g.w], ["h", g.h]] as const) track.style.setProperty(`--close-${v}`, `${Math.round(n)}px`);
      }
      const ns = "http://www.w3.org/2000/svg";
      const el = (tag: string, a: Record<string, string | number>, kids: Element[] = []) => {
        const e = document.createElementNS(ns, tag);
        for (const n in a) e.setAttribute(n, `${a[n]}`);
        e.append(...kids);
        return e;
      };
      // A string: its shadow, cast down and to the right (the paper's light
      // is from the upper left), the same few px on screen at any scale
      // (wk, the scale it is read at: map.css sizes the line by it), and it
      // reads as thread: its red over a darker core, the twist of its
      // plies, a glint along its lit side (map.css)
      // (the lamp is the viewer's, so a string's shadow lies under it, a
      // little soft round it: the string runs out from the light)
      const shades = (d: string) => [el("path", { class: "board-shade board-shade-soft", d }), el("path", { class: "board-shade", d })];
      const thread = (d: string) => [el("path", { class: "board-line", d }), el("path", { class: "board-twist", d }), el("path", { class: "board-glint", d })];
      const strand = (d: string) => [...shades(d), ...thread(d)];
      // A pushpin: a photograph of a real one (public/board/pin-*.webp,
      // rendered lit from the front, as the board is: the lamp is the
      // viewer's), one of four colours, the hub's its own; its head centred
      // at (x, y), radius r (PIN_IMG). Its shadow (pin-shadow.webp) falls
      // away from the middle of the light, along v (from the light's
      // middle, 1 at the board's edge), the longer the farther out.
      // Under more contrast and forced colours a plain disc stands in for
      // it (map.css: .pin-head, .pin-hub)
      const pinAt = (x: number, y: number, r: number, j: number, v: Pt) => {
        const s = r * PIN_IMG.size;
        const t = r * PIN_SHADE.size;
        const far = Math.min(1, Math.hypot(v.x, v.y));
        const turn = (Math.atan2(v.y, v.x) * 180) / Math.PI;
        const long = PIN_SHADE.near + (PIN_SHADE.far - PIN_SHADE.near) * far;
        return el("g", { class: "board-pin" }, [
          el("image", { class: "pin-shade", href: "/board/pin-shadow.webp", x: -t * PIN_SHADE.x, y: -t / 2, width: t, height: t, opacity: PIN_SHADE.dark, transform: `translate(${x} ${y}) rotate(${turn.toFixed(1)}) scale(${long.toFixed(3)} 1)` }),
          el("image", { class: "pin-img", href: `/board/pin-${j ? PIN_COLOURS[j % 4] : "hub"}.webp`, x: x - s * PIN_IMG.x, y: y - s * PIN_IMG.y, width: s, height: s }),
          el("circle", { class: j ? "pin-head" : "pin-hub", cx: x, cy: y, r, ...(j % 4 && { style: `--pin: var(--board-pin-${(j % 4) + 1})` }) }),
        ]);
      };
      for (const layer of [svg, stage.querySelector<SVGSVGElement>(".map-pins")]) {
        if (!layer) continue;
        Object.assign(layer.style, { left: `${b.x}px`, top: `${b.y}px` });
        layer.setAttribute("width", `${b.w}`);
        layer.setAttribute("height", `${b.h}`);
        layer.setAttribute("viewBox", `${Math.round(b.x)} ${Math.round(b.y)} ${Math.round(b.w)} ${Math.round(b.h)}`);
      }
      if (svg) {
        // A way (a rope between sections, a branch from the name): a
        // string with a wide, unseen band along it to point at, and its note
        const shapes = ropes.map((r, i) => {
          const line = limbTo(r.a, r.b, r.bend);
          // Its note: a few faint words on the paper above its middle,
          // along it and always upright (noteRopes fills them in)
          const m = Math.floor(line.length / 2);
          const [p0, p1] = [line[m], line[Math.min(m + 1, line.length - 1)]];
          const len = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
          let nx = -(p1.y - p0.y) / len;
          let ny = (p1.x - p0.x) / len;
          if (ny > 0) [nx, ny] = [-nx, -ny];
          let turn = (Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI;
          if (turn > 90) turn -= 180;
          if (turn < -90) turn += 180;
          const d = pathD(line);
          return el("g", { class: "rope-link", "data-rope": i }, [
            el("path", { class: "rope-hit", d }),
            ...strand(d),
            el("text", { class: "rope-note", "text-anchor": "middle", transform: `translate(${Math.round(p0.x + nx * 26)} ${Math.round(p0.y + ny * 26)}) rotate(${turn.toFixed(1)})` }),
          ]);
        });
        // (the twigs read at the projects' own size: the camera at twice)
        const index = showing.find((p) => stopOf(p) === pi);
        if (index) {
          const from = pts[showing.indexOf(index)];
          const k = 1 / TWIG_SCALE;
          shapes.push(el("g", { style: `--wk: ${k}` }, [...branchBox.values()].flatMap((r) => strand(pathD(limbTo(from, { x: r.x + r.w / 2, y: r.y + r.h / 2 }, 0.08))))));
        }
        svg.querySelector('[data-string="branches"]')?.replaceChildren(...shapes);
      }
      stage.querySelector('.map-pins [data-string="pins"]')?.replaceChildren(
        // (close up the light's middle is the middle of the card you're at:
        // a pin at its top casts its shadow up, short)
        ...close.rel.map((r, j) => pinAt(r.x + r.w / 2 + at[r.k].x, r.y + at[r.k].y + PIN_TOP, j ? PIN_CLOSE : HUB_CLOSE, j, { x: 0, y: -0.2 })),
        ...[...branchBox.values()].map((r, j) => pinAt(r.x + r.w / 2, r.y + PIN_TOP * TWIG_SCALE, PIN_CLOSE * TWIG_SCALE, showing.length + j, { x: 0, y: -0.2 })),
      );

      // The whole board, a detective's: your name the big piece in the
      // middle of the board and of the screen (between the bar and the
      // metro map), and every other card pinned on round it, crowded,
      // each tucked under the ones nearer the middle with its pin and its
      // note showing (boardLayout). Read as they are there (board faces:
      // data-overview on), at the scale they'll be shown at (--wk: the
      // notes and pins are sized by it), so it is read again until the
      // two agree.
      const L = 24;
      const T = parseFloat(getComputedStyle(html).getPropertyValue("--bar-h") || "64") + 16;
      const B = Math.max(T + 160, (document.querySelector(".progress-line")?.getBoundingClientRect().top || vh - 90) - 16);
      const all = [...showing, ...cards];
      // (a part of a card by its offsets, as inStop)
      const within = (e: HTMLElement, root: HTMLElement) => {
        let x = 0;
        let y = 0;
        for (let o: HTMLElement | null = e; o && o !== root; o = o.offsetParent as HTMLElement | null) {
          x += o.offsetLeft;
          y += o.offsetTop;
        }
        return { x, y, ...size(e) };
      };
      const board = (k0: number) => {
        track.style.setProperty("--wk", `${k0}`);
        const r = as(true, () => ({
          boxes: stops.map(size),
          cards: all.map((p) => {
            const cs = getComputedStyle(p);
            const [ox, oy] = cs.transformOrigin.split(" ").map(parseFloat);
            const note = [...p.querySelectorAll<HTMLElement>(".map-gist")].find((g) => g.closest(".panel") === p);
            // (and its titles: a print's or a polaroid's, written under it)
            const titles = [...p.querySelectorAll<HTMLElement>(".board-face .board-hand")].map((t) => within(t, p));
            return { ...inStop(p), ox, oy, tilt: parseFloat(cs.getPropertyValue("--tilt")) || 0, note: note && within(note, p), titles, words: !branchy(p) && !p.querySelector(".board-face img") };
          }),
        }));
        const aspect = (vw - 2 * L) / (B - T);
        // What nothing may cover on a card (its own px, from its
        // top-left): its pin, its titles, and its note (as it stands, and the corner
        // it's stuck over, as large as a note may grow), each with a
        // margin for the cards' tilts
        const pad = BOARD_PAD / k0;
        const keep = (c: (typeof r.cards)[number], s: number): Rect[] => {
          const out: Rect[] = [{ x: c.w * s / 2 - PIN_KEEP / k0, y: -pad, w: (2 * PIN_KEEP) / k0, h: (PIN_IN + PIN_KEEP) / k0 }];
          const g = c.note;
          if (g) {
            const right = g.x + g.w / 2 > c.w / 2;
            const nw = c.w * NOTE_W;
            const nh = c.h * NOTE_H;
            const x0 = Math.min(g.x, right ? c.w - nw : 0);
            const y0 = Math.min(g.y, c.h - nh);
            const x1 = Math.max(g.x + g.w, right ? c.w : nw);
            const y1 = Math.max(g.y + g.h, c.h);
            out.push({ x: (x0 - pad) * s, y: (y0 - pad) * s, w: (x1 - x0 + 2 * pad) * s, h: (y1 - y0 + 2 * pad) * s });
          }
          // its titles, with room for a polaroid's own turn and shift
          for (const t of c.titles) {
            const e = pad + t.h / 2;
            out.push({ x: (t.x - e) * s, y: (t.y - e) * s, w: (t.w + 2 * e) * s, h: (t.h + 2 * e) * s });
          }
          // (a card of words, kept whole but for its margin: only a picture goes under another)
          if (c.words) {
            const e = Math.min(c.w, c.h) * WORD_MARGIN;
            out.push({ x: e * s, y: e * s, w: (c.w - 2 * e) * s, h: (c.h - 2 * e) * s });
          }
          return out;
        };
        // Home, grown round its station's centre (on the board's origin)
        const hc = r.cards[0];
        const [W, H] = [r.boxes[0].w, r.boxes[0].h];
        const homeRect = { x: (hc.x - W / 2) * HOME_GROW, y: (hc.y - H / 2) * HOME_GROW, w: hc.w * HOME_GROW, h: hc.h * HOME_GROW };
        // The pieces round it: each section's card(s) (Projects: its index
        // and Skills, one piece) and each project at half size. Pinned
        // the largest first, the small filling in; the cards of words over
        // the pictures, the smaller over the larger, and the projects just
        // under their index (a station is one layer: CityTrack's --sz)
        const pieces: (Piece & { k: number; off: Pt })[] = [];
        for (let k = 1; k < stops.length; k++) {
          const mine = r.cards.filter((c, j) => j < showing.length && c.k === k);
          if (!mine.length) continue;
          const u = bounds(mine, 0);
          pieces.push({ w: u.w, h: u.h, k, off: u, z: -u.w * u.h - (mine.every((c) => c.words) ? 0 : 1e15), prefer: boardAngle(k, m), keep: mine.flatMap((c) => keep(c, 1).map((q) => ({ ...q, x: q.x + c.x - u.x, y: q.y + c.y - u.y }))) });
        }
        const zp = pieces.find((u) => u.k === pi)?.z ?? 0;
        r.cards.slice(showing.length).forEach((c, j) => {
          const t = twig(c);
          pieces.push({ ...t, k: -1 - j, off: { x: 0, y: 0 }, z: zp - 1 - j, prefer: boardAngle(pi, m) + (j - (cards.length - 1) / 2) * BOARD_SPREAD, keep: keep(c, TWIG_SCALE) });
        });
        pieces.sort((a, b) => b.w * b.h - a.w * a.h);
        const at1 = boardLayout(homeRect, pieces, aspect);
        // (each station's layer: your name's the top; every other z, so a
        // layer of string goes between each two: map.css's --lz)
        const zs = stops.map((_, k) => pieces.find((u) => u.k === k)?.z ?? -Infinity);
        // (every other one: a layer of string between each two, map.css: --lz)
        const sz = zs.map((z, k) => 2 * (k ? 1 + zs.filter((y, j) => j && y < z).length : stops.length));
        const tl: Pt[] = stops.map((_, k) => (k ? at[k] : { x: -W / 2, y: -H / 2 }));
        const twigs: Rect[] = [];
        pieces.forEach((u, j) => {
          if (u.k > 0) tl[u.k] = { x: at1[j].x - u.off.x, y: at1[j].y - u.off.y };
          else twigs[-1 - u.k] = { ...at1[j], w: u.w, h: u.h };
        });
        // Each card's place as drawn (its turn round its origin, its scale;
        // Home's station grown round its centre), its pin, its note
        const placed = r.cards.map((c, j) => {
          const t = twigs[j - showing.length];
          const s = t ? TWIG_SCALE : c.k === 0 ? HOME_GROW : 1;
          const at = t ? { x: t.x - c.ox * (1 - s), y: t.y - c.oy * (1 - s) } : { x: tl[c.k].x + c.x, y: tl[c.k].y + c.y };
          let mx = new DOMMatrix();
          if (s === HOME_GROW) mx = mx.scale(s);
          mx = mx.translate(at.x + c.ox, at.y + c.oy).rotate(c.tilt);
          if (t) mx = mx.scale(s);
          mx = mx.translate(-c.ox, -c.oy);
          const g = c.note;
          const corners = [0, 1, 2, 3].flatMap((n) => [mx.transformPoint({ x: (n & 1) * c.w, y: (n >> 1) * c.h }), ...(g ? [mx.transformPoint({ x: g.x + (n & 1) * g.w, y: g.y + (n >> 1) * g.h })] : [])]);
          return { c, at, mx, corners, pin: mx.transformPoint({ x: c.w / 2, y: PIN_IN / k0 / s }) };
        });
        const box = bounds(placed.flatMap((q) => q.corners.map(({ x, y }) => ({ x, y, w: 0, h: 0 }))), 0);
        // The camera on your name's centre, as close as lets the farthest
        // card on each side in
        const c = { x: homeRect.x + homeRect.w / 2, y: homeRect.y + homeRect.h / 2 };
        const rx = Math.max(c.x - box.x, box.x + box.w - c.x);
        const ry = Math.max(c.y - box.y, box.y + box.h - c.y);
        const k = fitScale({ x: 0, y: 0, w: 2 * rx, h: 2 * ry }, vw - 2 * L, B - T);
        return { tl, placed, box, k, c, p: { x: c.x, y: c.y + (vh - T - B) / (2 * k) }, sz };
      };
      // (the faces' sizes are their own, not the scale's: read once at a
      // guess, once at the scale that gives, the camera's and --wk the same)
      let lay = board(parseFloat(track.style.getPropertyValue("--wk")) || 0.15);
      lay = board(lay.k);
      const wk = lay.k;
      track.style.setProperty("--wk", `${wk}`);
      stops.forEach((s, k) => {
        s.style.setProperty("--bx", `${at[k].x}px`);
        s.style.setProperty("--by", `${at[k].y}px`);
        s.style.setProperty("--wx", `${lay.tl[k].x - at[k].x}px`);
        s.style.setProperty("--wy", `${lay.tl[k].y - at[k].y}px`);
        s.style.setProperty("--sz", `${lay.sz[k]}`);
      });
      const { box } = lay;
      for (const [v, n] of [["x", box.x], ["y", box.y], ["w", box.w], ["h", box.h]] as const) track.style.setProperty(`--board-${v}`, `${Math.round(n)}px`);
      const pin = new Map(lay.placed.map((q, j) => [all[j], q] as const));
      boardCards = all;
      looks.clear();
      all.forEach((el, j) => {
        const { mx, c } = lay.placed[j];
        const r = close.rel[j];
        looks.set(el, [r ? { ...r, x: r.x + at[r.k].x, y: r.y + at[r.k].y } : branchBox.get(el)!, mx, c.w, c.h, j ? (r ? 1 : TWIG_SCALE) : HOME_GROW]);
      });
      // The lamp is the viewer's, its pool round your name: each card's way
      // out from it (--lx, --ly: 1 at the board's edge; --ld, how far,
      // squared) casts its shadow that way, the longer and the dimmer the
      // farther out (board.css); the pins' shadows the same
      const R = Math.max(box.x + box.w - lay.c.x, lay.c.x - box.x, box.y + box.h - lay.c.y, lay.c.y - box.y) || 1;
      const outward = (p: Pt) => ({ x: (p.x - lay.c.x) / R, y: (p.y - lay.c.y) / R });
      lay.placed.forEach((q, j) => {
        const v = j ? outward(q.mx.transformPoint({ x: q.c.w / 2, y: q.c.h / 2 })) : { x: 0, y: 0 };
        all[j].style.setProperty("--lx", v.x.toFixed(3));
        all[j].style.setProperty("--ly", v.y.toFixed(3));
        all[j].style.setProperty("--ld", Math.min(1, v.x * v.x + v.y * v.y).toFixed(3));
      });
      track.style.setProperty("--hx", `${(((lay.c.x - box.x) / box.w) * 100).toFixed(1)}%`);
      track.style.setProperty("--hy", `${(((lay.c.y - box.y) / box.h) * 100).toFixed(1)}%`);
      cards.forEach((c, j) => {
        const q = lay.placed[showing.length + j];
        c.style.setProperty("--wz", `${-1 - j}`);
        c.style.setProperty("--wpx", `${q.at.x - lay.tl[pi].x}px`);
        c.style.setProperty("--wpy", `${q.at.y - lay.tl[pi].y}px`);
      });
      const sheet = stage.querySelector<SVGSVGElement>(".map-board:not(.board-layer)");
      const layers = [...stage.querySelectorAll<SVGSVGElement>(".board-layer")];
      if (sheet) {
        const pad = 80 / wk;
        const v = bounds([box], pad);
        for (const s of [sheet, ...layers]) {
          Object.assign(s.style, { left: `${v.x}px`, top: `${v.y}px` });
          s.setAttribute("width", `${v.w}`);
          s.setAttribute("height", `${v.h}`);
          s.setAttribute("viewBox", `${v.x} ${v.y} ${v.w} ${v.h}`);
        }
        // The strings: one from your name's pin, the hub, out to every
        // other card's, each a way to its card (a click goes to it), taut,
        // a slight sag (gravity's: down the board) at its middle
        const r0 = (n: number) => Math.round(n);
        const hub = lay.placed[0];
        const ways = all.slice(1).map((z, j) => {
          const [p, q] = [hub.pin, pin.get(z)!.pin];
          const d = `M ${r0(p.x)} ${r0(p.y)} Q ${r0((p.x + q.x) / 2)} ${r0((p.y + q.y) / 2 + Math.hypot(q.x - p.x, q.y - p.y) * BOARD_SAG)} ${r0(q.x)} ${r0(q.y)}`;
          return { d, i: j + 1, layer: stringLayer(lay.sz[stopOf(z)] / 2, stops.length - 1, j, q.x - p.x, q.y - p.y) };
        });
        // Each in its layer, just over its own card's station or higher
        // (stringLayer): over the cards under it, under the ones above,
        // all under your name; its shadow under every string of the layer
        layers.forEach((s, n) => {
          s.style.setProperty("--lz", `${2 * (n + 1) + 1}`);
          const mine = ways.filter((w) => w.layer === n + 1);
          s.querySelector("[data-string]")?.replaceChildren(
            ...mine.flatMap((w) => shades(w.d)),
            ...mine.map((w) => el("g", { class: "rope-link", "data-card": w.i }, [el("path", { class: "rope-hit", d: w.d }), ...thread(w.d)])),
          );
        });
        // On top: the strings' few px round the hub, out from under its
        // pin over your name's card, and every pin
        const hr = (HUB_R * 2.4) / wk;
        sheet.querySelector("#board-hub-ring")?.replaceChildren(el("circle", { cx: r0(hub.pin.x), cy: r0(hub.pin.y), r: r0(hr) }));
        sheet.querySelector("[data-string]")?.replaceChildren(
          el("g", { "clip-path": "url(#board-hub-ring)" }, ways.flatMap((w) => thread(w.d))),
          ...lay.placed.map((q, j) => pinAt(q.pin.x, q.pin.y, (j ? PIN_R : HUB_R) / wk, j, outward(q.pin))),
        );
      }
      whole = { p: lay.p, k: lay.k };
      return was;
    };

    // A snap target at each place
    const markSnaps = () => {
      while (snaps.children.length < places.length) snaps.append(Object.assign(document.createElement("div"), { className: "snap-mark" }));
      while (snaps.children.length > places.length) snaps.lastElementChild!.remove();
      places.forEach((p, k) => {
        const m = snaps.children[k] as HTMLElement;
        m.dataset.for = p.panel.id || stops[p.stop].id;
        m.style.top = `${p.x}px`;
      });
    };

    let first = true;
    const measure = () => {
      // The journey needs room; a fallback (the head script gave up) stays
      const fits = trackFits(innerWidth, innerHeight, parseFloat(getComputedStyle(html).fontSize));
      if (html.dataset.track !== "fallback") {
        if (fits) html.dataset.track = "on";
        else delete html.dataset.track;
      }
      const mapped = on() && mapFits(innerWidth, innerHeight, parseFloat(getComputedStyle(html).fontSize), fine.matches);
      if (mapped !== html.hasAttribute("data-map")) {
        html.toggleAttribute("data-map", mapped);
        if (!mapped) {
          html.removeAttribute("data-overview");
          zoomKey?.setAttribute("aria-pressed", "false");
          // (and a zoom waiting on a card's shrink never goes)
          entering = false;
          turns++;
          cancelAnimationFrame(zoomRaf);
          view = null;
          opening = false;
          poly = [];
          for (const s of stops) for (const v of ["--bx", "--by", "--wx", "--wy"]) s.style.removeProperty(v);
          track.style.removeProperty("transform");
          for (const p of panels) p.removeAttribute("data-here");
          for (const p of panels) for (const v of ["--px", "--py"]) p.style.removeProperty(v);
          branch = null;
          html.removeAttribute("data-branch");
          // (off the map, the projects wait behind the index again)
          for (const p of panels.filter(branchy)) p.hidden = true;
          places = [];
        }
      }
      if (!on()) {
        marks = null;
        places = [];
        snaps.replaceChildren();
        run.style.removeProperty("--travel");
        return dispatchEvent(new Event("trackmeasure"));
      }
      if (map()) {
        const was = measureMap();
        markSnaps();
        html.setAttribute("data-track-ready", "");
        dispatchEvent(new Event("trackmeasure"));
        if (first) {
          first = false;
          if (location.hash.length > 1) toHash(location.hash, true);
          else if (!still() && !calm.matches) {
            // The opening: the whole board, then in to Home
            opening = true;
            view = whole;
            setTimeout(() => opening && zoomTo(null), 350);
          }
        } else if (was >= 0 && places[was]) glide(places[was].x, true);
        now = -1;
        frame();
        settle();
        return;
      }
      // Where you were, in the old measure: at a place (kept), or which
      // stop and how far in
      const x = along();
      const was = places.findIndex((p) => Math.abs(p.x - x) <= 2);
      const i = stopAt(x, offsets);
      const f = offsets.length > 2 ? (x - offsets[i]) / (offsets[i + 1] - offsets[i] || 1) : 0;
      const before = offsets;
      vw = stage.clientWidth;
      offsets = stopOffsets(stops.map((s) => s.getBoundingClientRect().width));
      travel = Math.max(0, offsets[offsets.length - 1] - vw);
      run.style.setProperty("--travel", `${travel}px`);
      top = run.getBoundingClientRect().top + scrollY;
      marks = stops.map((_, k) => top + scrollYForStop(k, offsets, vw));
      // Each panel's place along the track (--at), where its arrival is
      // drawn on the runway's timeline (city-track.css, "Arrivals")
      const showing = panels.filter(shown);
      for (const p of showing) {
        let x = 0;
        for (let e: HTMLElement | null = p; e && e !== track; e = e.offsetParent as HTMLElement | null) x += e.offsetLeft;
        p.style.setProperty("--at", `${x}px`);
      }
      // The places, from the panels' --at, and a snap target at each
      const rows = new Map<number, HTMLElement[]>();
      places = showing.map((p) => {
        const stop = stopOf(p);
        return { x: Math.min(Math.max(xFor(p, stop), 0), travel), panel: p, stop, at: placeOf(p, stop, rows) };
      });
      markSnaps();
      html.setAttribute("data-track-ready", "");
      dispatchEvent(new Event("trackmeasure"));
      if (first) {
        first = false;
        // Opened on an anchor: straight there
        if (location.hash.length > 1) toHash(location.hash, true);
      } else if (was >= 0 && places[was]) {
        // At a place: the same place, at once
        glide(places[was].x, true);
      } else if (before.length > 2 && before.some((o, k) => Math.abs(o - offsets[k]) > 0.5)) {
        // The stops changed size (a resize, a turn): the same place in the same stop
        glide(offsets[i] + f * (offsets[i + 1] - offsets[i]), true);
      }
      now = -1;
      frame();
      settle();
    };

    // The keys, one place a step: ArrowLeft/ArrowRight, and PageUp/
    // PageDown and Space (Shift+Space back), which first scroll a long
    // panel that holds the focus, to its end; focus goes with the step
    const onKey = (e: KeyboardEvent) => {
      interrupt();
      if (e.key === "Escape" && wide()) return overview(false);
      if (e.key === "Escape" && branch) return leave();
      if (!on() || e.altKey || e.ctrlKey || e.metaKey || !places.length) return;
      const arrow = e.key === "ArrowLeft" || e.key === "ArrowRight";
      const page = e.key === "PageDown" || e.key === "PageUp" || e.key === " ";
      if (!(arrow || page) || (e.shiftKey && e.key !== " ")) return;
      const t = e.target as Element;
      if (t.closest?.(SKIP) || (e.key === " " && t.closest?.(PRESS))) return;
      if (wide()) overview(false);
      leave();
      const dir = e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && !e.shiftKey) ? 1 : -1;
      if (page) {
        const box = t.closest?.(".panel") as HTMLElement | null;
        if (box && box.scrollHeight > box.clientHeight + 1 && (dir > 0 ? box.scrollTop + box.clientHeight < box.scrollHeight - 1 : box.scrollTop > 0)) {
          // An open one scrolls (the browser's own); one still on its way there waits
          if (box.hasAttribute("data-open")) return;
          if (aim >= 0 && places[aim]?.panel === box) return e.preventDefault();
        }
        e.preventDefault();
      }
      const x = along();
      const at = aim >= 0 ? aim : placeAt(x, xs());
      const back = aim >= 0 || x <= places[at].x + 1 ? at - 1 : at;
      const next = Math.min(Math.max(dir > 0 ? at + 1 : back, 0), places.length - 1);
      aim = next;
      clearTimeout(aimTimer);
      aimTimer = window.setTimeout(() => (aim = -1), 900);
      glide(places[next].x, still());
      focusPanel(places[next].panel);
    };

    // A link to a place on this page (the menu, the hero, the line, a
    // panel's "Next"): its panel, and focus with it. The link itself still
    // navigates (the address, the history); this only moves the city,
    // after it.
    const onClick = (e: MouseEvent) => {
      if (!on() || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const t = e.target as Element;
      if (t.closest?.(".map-zoom")) return overview(entering || !wide());
      const rope = t.closest?.("[data-rope]");
      if (rope) return travelRope(Number(rope.getAttribute("data-rope")));
      const a = t.closest?.("a[href]") as HTMLAnchorElement | null;
      // On the whole board, a card (not a link or a key in it), or the
      // string to it, zooms in to it
      if (wide()) {
        const pinned = t.closest?.("[data-card]");
        const card = (pinned ? boardCards[Number(pinned.getAttribute("data-card"))] : t.closest?.(".track .panel")) as HTMLElement | null;
        const q = card && places.find((p) => p.panel === card);
        if (!a) {
          // (a project, off the scroll: out to its own card, at its own size)
          if (card && branchy(card) && (pinned || !t.closest?.("button, summary, label, input"))) return toBranch(card);
          if (q && (pinned || !t.closest?.("button, summary, label, input"))) {
            glide(q.x, true);
            overview(false);
          }
          return;
        }
        overview(false);
      }
      if (!a || (a.target && a.target !== "_self")) return;
      const url = new URL(a.href);
      if (url.origin !== location.origin || url.pathname !== location.pathname || url.hash.length < 2) return;
      // On the mind map a section's place on the page isn't where it sits on
      // the board, so the browser's own move to the anchor would fight the
      // glide (and land short): the link's address is written here, a new
      // entry as a link's is, and only the glide moves you
      if (map()) {
        e.preventDefault();
        if (url.hash !== location.hash) history.pushState(history.state, "", url.hash);
        return toHash(url.hash, undefined, true);
      }
      requestAnimationFrame(() => toHash(url.hash, undefined, true));
    };
    // (a frame later: after the browser's own move to the anchor, which
    // the glide's first frame then overrides)
    const onHash = () => on() && requestAnimationFrame(() => toHash(location.hash || "#home"));

    // Focus moved into a stop that isn't on the screen (Tab, a jump)
    const onFocus = (e: FocusEvent) => {
      const el = e.target as Element;
      if (!on() || wide() || !(el instanceof HTMLElement) || !track.contains(el)) return;
      const card = map() ? el.closest<HTMLElement>("article.project") : null;
      if (card) return card !== branch && toBranch(card);
      const r = el.getBoundingClientRect();
      const i = stopOf(el);
      if (i >= 0 && (r.left < 0 || r.right > vw || (map() && (r.top < 0 || r.bottom > stage.clientHeight)))) glide(xFor(el, i), still());
    };

    // Sideways input, which the page's own scroll (down) would never
    // answer: a finger moving sideways on the stage (up and down are the
    // browser's, touch-action: pan-y, and so is pinch zoom), and a
    // trackpad's sideways swipe or a tilt wheel (only where it is mostly
    // sideways, and not over something that scrolls sideways itself; with
    // overscroll-behavior-x: none on the page, so a swipe never goes Back).
    // It travels the city as far as it went, the snapping let go meanwhile
    // (data-free), and when it is let go it comes to rest on a place
    // (landing): on the narrow layout the next one the way it went; on a
    // wide screen the nearest, if near. No fling: it never goes on past.
    let free = -1; // where the sideways move started, while it goes on
    let wheelTimer = 0;
    const loose = () => {
      if (free >= 0) return;
      free = along();
      html.setAttribute("data-free", "");
    };
    const land = () => {
      if (free < 0) return;
      const from = free;
      free = -1;
      // (the snapping comes back once it has landed, at settle: back at
      // once, it would pull the glide to the nearest place)
      const k = landing(from, along(), xs(), narrow.matches, vw * 0.3);
      if (k !== null) glide(places[k].x, still());
      if (k === null || Math.abs(places[k].x - along()) < 1) html.removeAttribute("data-free");
    };
    const sideways = (t: EventTarget | null) => {
      for (let el = t instanceof Element ? t : null; el && el !== track; el = el.parentElement)
        if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
      return false;
    };
    const onWheel = (e: WheelEvent) => {
      if (!on() || e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || sideways(e.target)) return;
      loose();
      scrollBy({ top: e.deltaX * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vw : 1), behavior: "instant" });
      clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(land, SETTLE_MS);
    };
    let drag: { id: number; x: number } | null = null;
    const down = (e: PointerEvent) => {
      if (on() && e.pointerType === "touch" && e.isPrimary) drag = { id: e.pointerId, x: e.clientX };
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      drag.x = e.clientX;
      if (!dx) return;
      loose();
      scrollBy({ top: -dx, behavior: "instant" });
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      land();
    };

    // The page opens on Home, never where the browser last left it (the
    // head script's, lib/track.ts, for a page arrived at in the app too);
    // put back on leaving, for the page after it
    history.scrollRestoration = "manual";
    // A stop that grows (its content), and a panel's words growing (fonts,
    // pictures, a fold opened): whether it scrolls inside is asked again;
    // not for a change of look alone (seen)
    watched = [stage, ...stops, ...track.querySelectorAll<HTMLElement>(".panel > *")];
    const remeasure = () => {
      measure();
      remember(wide());
    };
    remeasure();
    const sizes = new ResizeObserver((entries) => {
      const look = seen[+wide()];
      if (entries.some((e) => moved(look.get(e.target), sizeOf(e.target)))) remeasure();
    });
    for (const el of watched) sizes.observe(el);
    // Every listener, let go at once on unmount
    const off = new AbortController();
    const signal = off.signal;
    // The whole board is written in the hand (--font-hand), a face the
    // page fetches only once something shows it: fetched now, on the map,
    // and the board measured again in it, so zooming out finds it measured
    const hand = `400 16px ${getComputedStyle(html).getPropertyValue("--font-hand").trim()}`;
    if (map() && !document.fonts.check(hand)) document.fonts.load(hand).then(() => !signal.aborted && map() && remeasure(), () => {});
    const passive = { passive: true, signal };
    addEventListener("scroll", onScroll, passive);
    addEventListener("wheel", onWheel, passive);
    // Your own hand on the page (a wheel, a finger, the scrollbar) ends a
    // glide at once, even before its first frame has moved anything
    const takeOver = () => glideRaf && stopGlide();
    addEventListener("wheel", takeOver, passive);
    addEventListener("pointerdown", takeOver, passive);
    // The map: the opening gives way to a wheel or a press, and a wheel on
    // the whole board goes back in to the string, where you are
    addEventListener(
      "wheel",
      (e) => {
        interrupt();
        if (e.ctrlKey) return;
        if (wide()) overview(false);
        if (branch && !branch.contains(e.target as Node)) leave();
      },
      passive,
    );
    addEventListener("pointerdown", interrupt, passive);
    addEventListener("keydown", onKey, { signal });
    addEventListener("hashchange", onHash, { signal });
    // A project shown or put away (ProjectReveal.tsx): measured again at
    // once, so a glide to it that follows goes to its place
    addEventListener("trackchange", measure, { signal });
    addEventListener("popstate", onHash, { signal });
    document.addEventListener("click", onClick, { signal });
    document.addEventListener("focusin", onFocus, { signal });
    stage.addEventListener("pointerdown", down, passive);
    stage.addEventListener("pointermove", move, passive);
    stage.addEventListener("pointerup", up, passive);
    stage.addEventListener("pointercancel", up, passive);

    return () => {
      off.abort();
      sizes.disconnect();
      cancelAnimationFrame(raf);
      cancelAnimationFrame(glideRaf);
      cancelAnimationFrame(zoomRaf);
      for (const t of [aimTimer, settleTimer, wheelTimer]) clearTimeout(t);
      for (const s of stops) for (const v of ["--bx", "--by"]) s.style.removeProperty(v);
      track.style.removeProperty("transform");
      for (const p of panels) {
        const [tab, role, label] = had.get(p)!;
        for (const [a, v] of [["tabindex", tab], ["role", role], ["aria-labelledby", label]] as const) {
          if (v === null) p.removeAttribute(a);
          else p.setAttribute(a, v);
        }
      }
      snaps.replaceChildren();
      history.scrollRestoration = "auto";
      marks = null;
      place = null;
      // Gone from the page (another route): the page there reads as any
      // page does (a fallback, the head script's for the visit, stays)
      if (on()) delete html.dataset.track;
      for (const a of ["data-track-ready", "data-free", "data-map", "data-overview", "data-branch"]) html.removeAttribute(a);
    };
  }, []);

  return (
    <div ref={runway} className="track-runway">
      <div className="track-stage">
        <div className="track">
          <MapString />
          {children}
        </div>
        {/* On the mind map, from a project's branch back to all of them (map.css: only there) */}
        <a href="#projects" data-close="" className="glass map-back">
          <span aria-hidden="true">&larr;&nbsp;</span>All projects
        </a>
        {/* The mind map's zoom (map.css: only there) */}
        <button type="button" className="glass glass-icon map-zoom" aria-pressed="false" aria-label="Whole map">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="2.5" />
            <path d="M12 9.5V4M12 14.5V20M9.5 12H4M14.5 12H20" />
            <circle cx="12" cy="4" r="1.2" />
            <circle cx="12" cy="20" r="1.2" />
            <circle cx="4" cy="12" r="1.2" />
            <circle cx="20" cy="12" r="1.2" />
          </svg>
        </button>
      </div>
      {/* The snap targets, one at each place (measure fills it) */}
      <div className="track-snaps" aria-hidden="true" />
    </div>
  );
}
