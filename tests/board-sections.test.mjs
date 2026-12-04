// What each card shows on the mind map's whole board
// (components/city2d/sections/BoardFace.tsx, app/board-sections.css): a
// piece of its section from the data, hidden from assistive technology
// and shown only on the whole board, sized from the screen and never from
// the board's own scale (which is fitted to the cards).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const faces = read("app/components/city2d/sections/BoardFace.tsx");
const css = read("app/board-sections.css");

test("every face is a server piece of its section, from the data, hidden from assistive technology", () => {
  assert.ok(!faces.includes('"use client"'));
  assert.match(faces, /from "\.\.\/\.\.\/\.\.\/data\/portfolio"/);
  assert.match(faces, /className=\{`board-face board-\$\{kind\}`\} aria-hidden="true"/);
  for (const [file, face] of [
    ["Hero", "HomeFace"],
    ["About", "AboutFace"],
    ["Projects", "IndexFace"],
    ["Projects", "ProjectFace"],
    ["Projects", "SkillsFace"],
    ["Experience", "ExperienceFace"],
    ["Interests", "InterestsFace"],
    ["Contact", "ContactFace"],
  ]) {
    assert.match(faces, new RegExp(`export function ${face}\\(`));
    assert.match(read(`app/components/city2d/sections/${file}.tsx`), new RegExp(`<${face}[ />]`), `${file} shows ${face}`);
  }
  // (no words of its own beyond the links' labels; pictures decorative)
  assert.doesNotMatch(faces, /alt="[^"]/);
});

test("one marker ring per face", () => {
  const bodies = faces.split(/export function /).slice(1);
  for (const body of bodies) assert.equal((body.match(/board-mark/g) ?? []).length, 1, body.slice(0, 20));
});

test("shown only on the whole board, the card's own words kept for assistive technology, sized from the screen", () => {
  assert.match(css, /^\.board-face \{\s*display: none;\s*\}/m);
  assert.match(css, /:root\[data-map\]\[data-overview\] \.track \.board-face \{[^}]*display: grid;/);
  const hide = css.match(/\.panel > :not\(\.board-face, \.map-gist, \.decor\) \{[^}]*\}/)?.[0] ?? "";
  assert.match(hide, /clip-path: inset\(50%\)/);
  assert.doesNotMatch(hide, /display: none|visibility/, "still read by assistive technology");
  assert.doesNotMatch(css, /--u:[^;]*--wk/, "never from the board's scale: it would grow the cards it shrinks");
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(/i, "colours from the tokens");
});

test("pictures first: every project a print of its cover, the index a contact sheet, every interest a polaroid", () => {
  const body = (name) => faces.split(`export function ${name}(`)[1].split("export function ")[0];
  for (const face of ["ProjectFace", "IndexFace", "InterestsFace"]) assert.match(body(face), /<Image\s/, `${face} shows pictures`);
  assert.match(body("IndexFace"), /projects\.map\(/, "every project's cover on the index");
  assert.doesNotMatch(faces, /\.slice\(0, \d\)/, "no interest or project left out");
});
