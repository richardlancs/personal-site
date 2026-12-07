// Smoke checks against a running build: the one page (the universe,
// since 7 December 2026) answers, the old addresses redirect there, and the
// content a recruiter needs is in the HTML before any script runs (the
// plain document a browser without WebGL or scripts shows).
//
//   npm run build && npx next start -p 3100
//   SMOKE_URL=http://localhost:3100 npm test
//
// Without SMOKE_URL these tests are skipped, so `npm test` stays offline.
import assert from "node:assert/strict";
import { test } from "node:test";
import { profile, projects, experience, interests } from "../app/data/portfolio.ts";
import { siteUrl } from "../app/sections/registry.ts";

const base = process.env.SMOKE_URL?.replace(/\/$/, "");
const skip = base ? false : "set SMOKE_URL to a running build to run the smoke checks";

const cache = new Map();
async function get(path) {
  if (!cache.has(path)) {
    const res = await fetch(base + path, { redirect: "manual" });
    cache.set(path, { status: res.status, type: res.headers.get("content-type") ?? "", location: res.headers.get("location") ?? "", body: await res.text() });
  }
  return cache.get(path);
}
// The HTML escapes apostrophes, ampersands, quotes and angle brackets;
// compare like with like
const html = (text) => text.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

test("the one page answers 200 with the site's title, indexable", { skip }, async () => {
  const { status, body } = await get("/");
  assert.equal(status, 200);
  assert.match(body, /<title>Richard Lan \| Software Engineering Portfolio<\/title>/);
  assert.doesNotMatch(body, /<meta name="robots" content="noindex/);
});

test("every old address redirects to the page, temporarily", { skip }, async () => {
  for (const path of ["/about", "/projects", "/experience", "/interests", "/contact", "/map", "/universe", "/city", "/city/projects", "/city/dev/kit"]) {
    const { status, location } = await get(path);
    assert.equal(status, 307, `${path}: status`);
    assert.equal(new URL(location, base).pathname, "/", `${path} goes to ${location}`);
  }
});

test("the plain page names me and links to GitHub, LinkedIn, the résumé and every email", { skip }, async () => {
  const { body } = await get("/");
  assert.ok(body.includes(html(profile.name)));
  for (const href of [profile.githubUrl, profile.linkedinUrl, profile.resumeUrl]) assert.ok(body.includes(`href="${href}"`), href);
  for (const email of profile.emails) assert.ok(body.includes(`mailto:${email.address}`), email.address);
});

test("every project, role and interest is readable in the HTML without scripts", { skip }, async () => {
  const { body } = await get("/");
  for (const project of projects) assert.ok(body.includes(html(project.title)), `project: ${project.title}`);
  for (const stop of experience) assert.ok(body.includes(html(stop.role)), `role: ${stop.role}`);
  for (const interest of interests) assert.ok(body.includes(html(interest.name)), `interest: ${interest.name}`);
});

test("an unknown address is a 404 with the way back", { skip }, async () => {
  const { status, body } = await get("/a-path-that-isnt-on-the-map");
  assert.equal(status, 404);
  assert.match(body, /href="\/"/);
  assert.match(body, /Back to the start/);
});

test("the section starter isn't served (audit F2)", { skip }, async () => {
  assert.equal((await get("/greenhouse")).status, 404);
});

test("the page has the skip link, one h1 and its main content in the HTML", { skip }, async () => {
  const { body } = await get("/");
  assert.match(body, /<a href="#content" class="skip-link[ "]/, "skip link");
  assert.match(body, /id="content"/, "skip target");
  assert.match(body, /<main/, "<main>");
  assert.equal((body.match(/<h1[\s>]/g) ?? []).length, 1, "one <h1>");
});

test("the résumé is served as a PDF", { skip }, async () => {
  const res = await fetch(base + profile.resumeUrl, { method: "HEAD" });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /^application\/pdf/);
});

test("the page names its canonical address and a share card (audit: metadata)", { skip }, async () => {
  const { body } = await get("/");
  assert.ok(body.includes(`<link rel="canonical" href="${siteUrl}"/>`), "canonical");
  assert.ok(body.includes(`<meta property="og:url" content="${siteUrl}"/>`), "og:url");
  assert.ok(body.includes(`<meta property="og:image" content="${siteUrl}/share-card.jpg"/>`), "og:image");
  assert.ok(body.includes('<meta name="twitter:card" content="summary_large_image"/>'), "twitter:card");
  assert.ok(body.includes(`<meta name="twitter:image" content="${siteUrl}/share-card.jpg"/>`), "twitter:image");
});

test("robots.txt allows crawling and points at the sitemap, which lists the one page", { skip }, async () => {
  const robots = await get("/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(robots.body, /User-Agent: \*\nAllow: \//);
  assert.ok(robots.body.includes(`Sitemap: ${siteUrl}/sitemap.xml`));
  const sitemap = await get("/sitemap.xml");
  assert.equal(sitemap.status, 200);
  const locs = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs, [siteUrl]);
});

test("the icons and the share card are served with the right types", { skip }, async () => {
  for (const [path, type] of [["/favicon.ico", /^image\/(x-icon|vnd\.microsoft\.icon)/], ["/icon.svg", /^image\/svg\+xml/], ["/apple-icon.png", /^image\/png/], ["/share-card.jpg", /^image\/jpeg/]]) {
    const res = await fetch(base + path, { method: "HEAD" });
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get("content-type") ?? "", type, path);
  }
});
