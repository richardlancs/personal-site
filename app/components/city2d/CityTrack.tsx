"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { pageSections, type SectionId } from "../../sections/registry";
import { focusPanel, panelOf } from "./jump";
import MapString from "./MapString";
import { arcTable, boardAngle, bounds, packLayout, branch as limbTo, camera, fanLayout, fitScale, mapFits, pathD, ply, pointAt, ringAngle, ringLayout, type Box, type Pt } from "./mapMath";
import { glideEase, glideMs, glideOn, landing, nearestPlace, placeAt, scrollYForStop, stopAt, stopOffsets, trackFits } from "./trackMath";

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
// (the whole board: the cards packed close, so it reads large: this far
// apart on the screen, clear of each other's notes; the projects leaning
// out round Projects this many degrees apart; the pins, in screen px; a
// string's sag, of its length)
const BOARD_GAP = 8;
const BOARD_SPREAD = 46;
const PIN_R = 6.5;
const HUB_R = 10;
const PIN_IN = 16;
const BOARD_SAG = 0.025;
// (and Home, your name, drawn larger there, round its centre: map.css)
const HOME_GROW = 1.7;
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
    let view: { p: Pt; k: number } | null = null;
    let zoomRaf = 0;
    let opening = false;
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
    const zoomTo = (to: { p: Pt; k: number } | null, ms = 560) => {
      cancelAnimationFrame(zoomRaf);
      zoomRaf = 0;
      const from = cam();
      const end = () => to ?? { p: pointAt(poly, table, along()), k: 1 };
      const done = () => {
        zoomRaf = 0;
        opening = false;
        view = to;
        frame();
        settle();
      };
      if (still() || calm.matches || document.hidden || ms <= 0) return done();
      const t0 = performance.now();
      const step = (t: number) => {
        const u = glideEase((t - t0) / ms);
        const e = end();
        view = { p: { x: from.p.x + (e.p.x - from.p.x) * u, y: from.p.y + (e.p.y - from.p.y) * u }, k: from.k * (e.k / from.k) ** u };
        frame();
        if (u < 1) zoomRaf = requestAnimationFrame(step);
        else done();
      };
      zoomRaf = requestAnimationFrame(step);
    };
    // The whole board (the key, aria-pressed) or back to the string
    const overview = (open: boolean) => {
      if (!map() || open === wide()) return;
      html.toggleAttribute("data-overview", open);
      zoomKey?.setAttribute("aria-pressed", String(open));
      if (open) for (const p of panels) p.removeAttribute("data-open");
      zoomTo(open ? whole : null);
    };
    // A project's branch, off the string: the camera goes out to its card
    // (the string's place stays at Projects, so a scroll goes on from there)
    const toBranch = (card: HTMLElement) => {
      const q = branchBox.get(card);
      if (!map() || !q) return;
      html.removeAttribute("data-overview");
      zoomKey?.setAttribute("aria-pressed", "false");
      const index = places.find((p) => p.stop === stopOf(card));
      if (index) glide(index.x, true);
      branch = card;
      html.setAttribute("data-branch", "");
      if (location.hash !== `#${card.id}`) history.replaceState(history.state, "", `#${card.id}`);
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
        const e = glideOn(u);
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
      // The drawing close up: each branch and rope a yarn in its own colour; a twig off Projects to each project
      const b = bounds([...stops.map((_, k) => ({ ...at[k], ...close.boxes[k] })), ...cardRects], 80);
      const ns = "http://www.w3.org/2000/svg";
      if (svg) {
        Object.assign(svg.style, { left: `${b.x}px`, top: `${b.y}px` });
        svg.setAttribute("width", `${b.w}`);
        svg.setAttribute("height", `${b.h}`);
        svg.setAttribute("viewBox", `0 0 ${Math.round(b.w)} ${Math.round(b.h)}`);
        const o = { x: b.x, y: b.y };
        const shapes: Element[] = [];
        // A yarn, in one of the basket's colours (map.css: --yarn-1..8),
        // drawn in layers (below)
        const yarn = (into: Element, line: Pt[], w: number, hue: number) => {
          const g = document.createElementNS(ns, "g");
          g.setAttribute("class", "yarn");
          g.setAttribute("style", `--yarn:var(--yarn-${(hue % 8) + 1})`);
          const turn = w * 1.35;
          // One layer: a class (its colour, map.css), its width (of the
          // yarn's), how it winds (amp, turns, phase, of the yarn), how far
          // toward the light, its opacity, and a shift (the cast shadow's)
          const layer = (cls: string, wide: number, amp = 0, turns = 1, phase = 0, lift = 0, alpha = 1, dx = 0, dy = 0) => {
            const el = document.createElementNS(ns, "path");
            el.setAttribute("d", pathD(amp || lift ? ply(line, w * amp, turn * turns, phase, w * lift) : line, { x: o.x - dx, y: o.y - dy }));
            el.setAttribute("class", cls);
            el.setAttribute("stroke-width", `${w * wide}`);
            el.setAttribute("opacity", `${alpha}`);
            g.append(el);
          };
          // Lying on the paper, lit from the upper left as the paper is:
          // its shadow cast down and to the right, soft (five widening,
          // fainter bands) and darkest where it touches; then a cylinder,
          // dark at its edges and underside, lit along its top
          for (let k = 5; k > 0; k--) layer("yarn-cast", 0.7 + k * 0.38, 0, 1, 0, 0, 0.15 - k * 0.023, k * 1.4, k * 2.1);
          layer("yarn-edge", 1);
          layer("yarn-body", 0.8, 0, 1, 0, 0.06);
          layer("yarn-edge", 0.32, 0, 1, 0, -0.3, 0.55);
          layer("yarn-lit", 0.3, 0, 1, 0, 0.22, 0.5);
          // three strands wound round it: between them a groove in the
          // dark; on each, its rounded top lit, and a glint on the lit side
          for (const phase of [0, 2.09, 4.19]) {
            layer("yarn-edge", 0.1, 0.44, 1, phase);
            layer("yarn-lit", 0.16, 0.3, 1, phase + 0.75, 0.1, 0.7);
            layer("yarn-glint", 0.06, 0.26, 1, phase + 0.95, 0.2, 0.75);
          }
          // and loose fibres off it, catching the light
          for (let k = 0; k < 4; k++) layer("yarn-fuzz", 0.05, 0.56 + k * 0.05, 2.2 + k * 1.4, k * 1.7, 0, 0.55 - k * 0.06);
          into.append(g);
        };
        // A way (a rope between sections, a branch from the name): a yarn,
        // with a wide, unseen band along it to point at, and its note
        const rope = (line: Pt[], i: number, hue: number, w: number) => {
          const link = document.createElementNS(ns, "g");
          link.setAttribute("class", "rope-link");
          link.setAttribute("data-rope", `${i}`);
          const hit = document.createElementNS(ns, "path");
          hit.setAttribute("d", pathD(line, o));
          hit.setAttribute("class", "rope-hit");
          link.append(hit);
          yarn(link, line, w, hue);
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
          const lift = w + 18;
          const note = document.createElementNS(ns, "text");
          note.setAttribute("class", "rope-note");
          note.setAttribute("text-anchor", "middle");
          note.setAttribute("transform", `translate(${Math.round(p0.x - o.x + nx * lift)} ${Math.round(p0.y - o.y + ny * lift)}) rotate(${turn.toFixed(1)})`);
          link.append(note);
          shapes.push(link);
        };
        // (each way its own colour round the basket; a branch a thicker yarn than a rope)
        ropes.forEach((r, i) => rope(limbTo(r.a, r.b, r.bend), i, i, r.ink === undefined ? 18 : 24));
        const index = showing.find((p) => stopOf(p) === pi);
        if (index) {
          const from = pts[showing.indexOf(index)];
          let h = ropes.length;
          for (const r of branchBox.values()) {
            const g = document.createElementNS(ns, "g");
            yarn(g, limbTo(from, { x: r.x + r.w / 2, y: r.y + r.h / 2 }, 0.08), 9, h++);
            shapes.push(...g.children);
          }
        }
        svg.querySelector('[data-string="branches"]')?.replaceChildren(...shapes);
      }

      // The whole board: the cards pinned up close in a loose cluster, as
      // they are there (board faces: CityTrack reads them with
      // data-overview on), filling the screen between the bar and the metro
      // map. Their faces are sized by the board's scale (--wk) and the scale
      // by their sizes, so it is read again until the two agree.
      const L = 24;
      const T = parseFloat(getComputedStyle(html).getPropertyValue("--bar-h") || "64") + 16;
      const B = Math.max(T + 160, (document.querySelector(".progress-line")?.getBoundingClientRect().top || vh - 90) - 16);
      const board = (k0: number) => {
        // (a station's box takes in what spills from its card, Projects' its own: its projects are apart)
        const r = as(true, () => ({ boxes: stops.map((e, k) => (k === pi ? size(e) : { w: Math.max(e.offsetWidth, e.scrollWidth), h: Math.max(e.offsetHeight, e.scrollHeight) })), cards: [...showing, ...cards].map((p) => {
          const cs = getComputedStyle(p);
          const [ox, oy] = cs.transformOrigin.split(" ").map(parseFloat);
          return { ...inStop(p), ox, oy, tilt: parseFloat(cs.getPropertyValue("--tilt")) || 0 };
        }) }));
        const gap = BOARD_GAP / k0;
        const aspect = (vw - 2 * L) / (B - T);
        // Packed close (packLayout): the stations round the name, Home
        // grown; the projects round Projects, each on its twig, before the
        // stations after it take the room
        const n = cards.length;
        const tw = r.cards.slice(showing.length).map(twig);
        const order = [...r.boxes.slice(0, pi + 1).map((b, k) => (k ? b : { w: b.w * HOME_GROW, h: b.h * HOME_GROW })), ...tw, ...r.boxes.slice(pi + 1)];
        const packed = packLayout(
          order,
          order.map((_, j) => (j > pi && j <= pi + n ? pi : 0)),
          order.map((_, j) => (j <= pi ? boardAngle(j, m) : j <= pi + n ? boardAngle(pi, m) + (j - pi - (n + 1) / 2) * BOARD_SPREAD : boardAngle(j - n, m))),
          gap,
          aspect,
        );
        const at0 = [{ x: -r.boxes[0].w / 2, y: -r.boxes[0].h / 2 }, ...packed.slice(1, pi + 1), ...packed.slice(pi + n + 1)];
        const twigs0 = tw.map((b, j) => ({ ...packed[pi + 1 + j], ...b }));
        // Laid out drawn apart from the name, across by fx and down by fy
        // (each by its centre: never in, so nothing comes to overlap
        // more), and each card's place as drawn (its turn round its
        // origin, its scale; Home's station grown round its centre), its pin
        const lay = (fx = 1, fy = 1) => {
          const out = (q: Pt, b: Box) => ({ x: q.x + (q.x + b.w / 2) * (fx - 1), y: q.y + (q.y + b.h / 2) * (fy - 1) });
          const tl = at0.map((q, k) => (k ? out(q, r.boxes[k]) : q));
          const twigs = twigs0.map((q) => out(q, q));
          const placed = r.cards.map((c, j) => {
            const t = twigs[j - showing.length];
            const s = t ? TWIG_SCALE : c.k === 0 ? HOME_GROW : 1;
            const at = t ? { x: t.x - c.ox * (1 - s), y: t.y - c.oy * (1 - s) } : { x: tl[c.k].x + c.x, y: tl[c.k].y + c.y };
            let mx = new DOMMatrix();
            if (s === HOME_GROW) mx = mx.scale(s);
            mx = mx.translate(at.x + c.ox, at.y + c.oy).rotate(c.tilt);
            if (t) mx = mx.scale(s);
            mx = mx.translate(-c.ox, -c.oy);
            const corners = [0, 1, 2, 3].map((n) => mx.transformPoint({ x: (n & 1) * c.w, y: (n >> 1) * c.h }));
            return { c, at, mx, corners, pin: mx.transformPoint({ x: c.w / 2, y: PIN_IN / k0 / s }) };
          });
          const box = bounds(placed.flatMap((q) => q.corners.map(({ x, y }) => ({ x, y, w: 0, h: 0 }))), 0);
          return { tl, placed, box };
        };
        // ...as far apart as it takes to fill the screen's shape
        let out = lay();
        const f = aspect / (out.box.w / out.box.h);
        if (f > 0 && f < 9) out = lay(Math.max(f, 1), Math.max(1 / f, 1));
        const { box } = out;
        const k = fitScale(box, vw - 2 * L, B - T);
        return { ...out, k, p: { x: box.x + box.w / 2, y: box.y + box.h / 2 + (vh - T - B) / (2 * k) } };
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
      });
      const { box } = lay;
      for (const [v, n] of [["x", box.x], ["y", box.y], ["w", box.w], ["h", box.h]] as const) track.style.setProperty(`--board-${v}`, `${Math.round(n)}px`);
      const pin = new Map(lay.placed.map((q, j) => [[...showing, ...cards][j], q] as const));
      cards.forEach((c, j) => {
        const q = lay.placed[showing.length + j];
        c.style.setProperty("--wpx", `${q.at.x - lay.tl[pi].x}px`);
        c.style.setProperty("--wpy", `${q.at.y - lay.tl[pi].y}px`);
      });
      const sheet = stage.querySelector<SVGSVGElement>(".map-board");
      if (sheet) {
        const pad = 80 / wk;
        const v = bounds([box], pad);
        Object.assign(sheet.style, { left: `${v.x}px`, top: `${v.y}px` });
        sheet.setAttribute("width", `${v.w}`);
        sheet.setAttribute("height", `${v.h}`);
        sheet.setAttribute("viewBox", `${v.x} ${v.y} ${v.w} ${v.h}`);
        const el = (tag: string, a: Record<string, string | number>, kids: Element[] = []) => {
          const e = document.createElementNS(ns, tag);
          for (const n in a) e.setAttribute(n, `${a[n]}`);
          e.append(...kids);
          return e;
        };
        const card = (fill?: string) => lay.placed.map((q) => el("rect", { width: q.c.w, height: q.c.h, transform: `${q.mx}`, ...(fill && { fill }) }));
        sheet.querySelector("clipPath")?.replaceChildren(...card());
        sheet.querySelector("mask")?.replaceChildren(el("rect", { x: v.x, y: v.y, width: v.w, height: v.h, fill: "white" }), ...card("black"));
        // The strings, pin to pin: each way (clickable, as close up), the
        // Projects index on to Skills, and a twig of it out to each project
        const index = showing.find((p) => stopOf(p) === pi);
        const ways: [HTMLElement, HTMLElement, number?][] = ropes.map((r, i) => [r.pa, r.pb, i]);
        showing.forEach((p, j) => j && stopOf(p) === stopOf(showing[j - 1]) && ways.push([showing[j - 1], p]));
        if (index) for (const c of cards) ways.push([index, c]);
        const r0 = (n: number) => Math.round(n);
        // taut, a slight sag (gravity's: down the board) at its middle
        const d = ways.map(([a, z]) => {
          const [p, q] = [pin.get(a)!.pin, pin.get(z)!.pin];
          return `M ${r0(p.x)} ${r0(p.y)} Q ${r0((p.x + q.x) / 2)} ${r0((p.y + q.y) / 2 + Math.hypot(q.x - p.x, q.y - p.y) * BOARD_SAG)} ${r0(q.x)} ${r0(q.y)}`;
        });
        // Its shadow: close under it on a card, farther on the paper
        const shade = (attr: string, url: string, dx: number) =>
          el("g", { class: "board-shade", [attr]: `url(#${url})` }, [el("g", { transform: `translate(${dx / wk} ${(dx * 1.6) / wk})` }, d.map((x) => el("path", { d: x })))]);
        const head = (q: (typeof lay.placed)[number], j: number) => {
          const hub = !j;
          const r = (hub ? HUB_R : PIN_R) / wk;
          const { x, y } = q.pin;
          return el("g", { class: "board-pin" }, [
            el("circle", { class: "pin-cast", cx: x + r * 0.45, cy: y + r * 0.7, r: r * 0.95 }),
            el("circle", { class: hub ? "pin-hub" : "pin-head", cx: x, cy: y, r }),
          ]);
        };
        sheet.querySelector("[data-string]")?.replaceChildren(
          shade("clip-path", "board-on-cards", 3),
          shade("mask", "board-off-cards", 1.6),
          ...ways.map(([, z, i], j) => {
            const line = el("path", { class: "board-line", d: d[j] });
            // (a few tied: wound once round the pin they end at)
            const tie = j % 3 === 1 ? [el("circle", { class: "board-tie", cx: pin.get(z)!.pin.x, cy: pin.get(z)!.pin.y, r: (z === showing[0] ? HUB_R : PIN_R) * 1.35 / wk })] : [];
            return i === undefined ? el("g", {}, [line, ...tie]) : el("g", { class: "rope-link", "data-rope": i }, [el("path", { class: "rope-hit", d: d[j] }), line, ...tie]);
          }),
          ...lay.placed.map(head),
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
            setTimeout(() => opening && zoomTo(null, 1400), 350);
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
      if (t.closest?.(".map-zoom")) return overview(!wide());
      const rope = t.closest?.("[data-rope]");
      if (rope) return travelRope(Number(rope.getAttribute("data-rope")));
      const a = t.closest?.("a[href]") as HTMLAnchorElement | null;
      // On the whole board, a card (not a link or a key in it) zooms in to it
      if (wide()) {
        const card = t.closest?.(".track .panel") as HTMLElement | null;
        const q = card && places.find((p) => p.panel === card);
        if (!a) {
          // (a project, off the scroll: out to its own card, at its own size)
          if (card && branchy(card) && !t.closest?.("button, summary, label, input")) return toBranch(card);
          if (q && !t.closest?.("button, summary, label, input")) {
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
    measure();
    const sizes = new ResizeObserver(() => measure());
    sizes.observe(stage);
    // A stop that grows (its content), and a panel's words growing (fonts,
    // pictures, a fold opened): whether it scrolls inside is asked again
    for (const el of [...stops, ...track.querySelectorAll(".panel > *")]) sizes.observe(el);
    // Every listener, let go at once on unmount
    const off = new AbortController();
    const signal = off.signal;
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
