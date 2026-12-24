// Signs in to the previewed app and, for each page: takes full-page
// screenshots, flags content cut off at the right edge and console errors, and (--measure)
// reports load time and database round trips.
//   node pages.mjs --routes /,/albums --widths 390,1280 --dark --out .ui-preview
//   node pages.mjs --measure --latency 90      (delay every database call)
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require("playwright"); } catch { return require("@playwright/test"); } })();

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
const has = (name) => process.argv.includes(`--${name}`);
const app = arg("app", "http://localhost:3300"), api = arg("api", "http://127.0.0.1:54321"), out = arg("out", ".ui-preview");
const album = (n) => `/album/00000002-0000-4000-8000-${String(n).padStart(12, "0")}`;
const friend = "/friends/00000001-0000-4000-8000-000000000001";
const every = ["/", "/albums", album(0), album(2), album(11), `${album(0)}/group`, "/friends", friend, "/stats", "/charts", "/diary", "/queue", "/lists", "/artist?name=Mara%20Vance", "/songs", "/favourites", "/activity", "/notifications", "/recap", "/recap/year", "/profile", "/album/new"];
const routes = arg("routes", "") ? arg("routes").split(",").map((r) => r.replace(/^album:(\d+)/, (_, n) => album(n))) : every;
const widths = arg("widths", "390,1280").split(",").map(Number);
const name = (r) => r.replace(/0000000[12]-0000-4000-8000-0*(\d*)/g, (_, n) => n || "0").replace(/[?=%&]+/g, "-").replace(/\//g, "_").replace(/^_/, "") || "home";
mkdirSync(out, { recursive: true });

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const context = await browser.newContext({ reducedMotion: "reduce", deviceScaleFactor: Number(arg("scale", 1)) });
const login = await context.newPage();
await login.goto(`${app}/login`);
await login.locator('input[type="email"]').fill(arg("user", "sam@example.test"));
await login.locator('input[type="password"]').fill("preview");
await login.locator('button[type="submit"]').click();
await login.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 });
await login.close();
// The first-run tour would cover every screenshot.
await context.addInitScript(() => { localStorage.setItem("archive:tourSeen", "true"); });
await fetch(`${api}/__latency?ms=${arg("latency", 0)}`);

let problems = 0;
const pastEdge = `(() => {
  // The body clips sideways overflow, so scrollWidth never grows. Look for
  // content past the right edge that no scrolling box contains.
  const inBox = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (!/visible|clip/.test(getComputedStyle(p).overflowX)) return true; return false; };
  let past = document.documentElement.scrollWidth - innerWidth;
  for (const el of document.querySelectorAll("main *")) { const r = el.getBoundingClientRect(); if (r.width > 1 && r.right - innerWidth > Math.max(1, past) && !inBox(el)) past = Math.round(r.right - innerWidth); }
  return Math.max(0, past);
})()`;
/** Longest chain of calls that each waited for the one before. */
const chain = (calls) => { let depth = 0, end = -1; for (const c of [...calls].sort((a, b) => a.start - b.start)) if (c.start >= end) { depth++; end = c.end; } else end = Math.min(end, c.end); return depth; };

if (has("measure")) {
  const page = await context.newPage();
  console.log("page".padEnd(26), "calls", "in a row", "first byte", "loaded");
  for (const r of routes) {
    await page.goto("about:blank"); await fetch(`${api}/__calls`);
    await page.goto(app + r, { waitUntil: "load" });
    const t = await page.evaluate(() => { const n = performance.getEntriesByType("navigation")[0]; return [n.responseStart, n.domContentLoadedEventEnd]; });
    const calls = await (await fetch(`${api}/__calls`)).json();
    // Links prefetch their pages after load; only count what this page needed.
    const own = calls.filter((c) => c.start <= Date.now() && c.start < (calls[0]?.start ?? 0) + t[1] + 5);
    console.log(name(r).slice(0, 25).padEnd(26), String(own.length).padStart(5), String(chain(own)).padStart(8), `${Math.round(t[0])} ms`.padStart(10), `${Math.round(t[1])} ms`.padStart(8));
    if (has("verbose")) for (const c of own) console.log("    ", String(c.start - own[0].start).padStart(5), c.call, c.query.slice(0, 80));
  }
} else {
  for (const dark of has("dark") ? [false, true] : [false]) for (const width of widths) {
    const page = await context.newPage();
    await page.setViewportSize({ width, height: width < 640 ? 844 : 900 });
    await page.emulateMedia({ colorScheme: dark ? "dark" : "light", reducedMotion: "reduce" });
    await page.addInitScript((t) => localStorage.setItem("bazcario:theme", t), dark ? "dark" : "light");
    const errors = []; page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 160))); page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
    for (const r of routes) {
      errors.length = 0;
      await page.goto(app + r, { waitUntil: "networkidle" }).catch(() => {});
      const wide = await page.evaluate(pastEdge);
      await page.screenshot({ path: `${out}/${name(r)}-${width}${dark ? "-dark" : ""}.png`, fullPage: !has("fold") });
      if (wide || errors.length) { problems++; console.log(`${name(r)} ${width}${dark ? " dark" : ""}:`, wide ? `cut off ${wide}px past the right edge` : "", errors.join(" | ")); }
    }
    await page.close();
  }
  console.log(`Screenshots in ${out}. ${problems ? `${problems} page(s) with problems.` : "Nothing cut off, no console errors."}`);
}
await fetch(`${api}/__latency?ms=0`);
await browser.close();
