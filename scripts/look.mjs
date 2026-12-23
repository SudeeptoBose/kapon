// Opens the built site in Chrome, plays a scenario frame by frame and saves screenshots.
// node scripts/look.mjs <name> '<json config>' <times,comma> [width] [height] [view]
import { chromium } from "playwright-core";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const [name, cfg = "{}", times = "0", W = "1440", H = "900", view = "shake", full = ""] = process.argv.slice(2);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
const server = http.createServer((q, r) => {
  const f = path.join("out", decodeURIComponent(q.url.split("?")[0]) === "/" ? "index.html" : decodeURIComponent(q.url.split("?")[0]));
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": types[path.extname(f)] ?? "application/octet-stream" }); r.end(d); });
}).listen(0);
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: +W, height: +H } });
const errors = [];
await page.addInitScript(() => { window.kaponTest = true; });
if (process.env.DRAFT) await page.addInitScript((d) => localStorage.setItem("kapon-mine", d), process.env.DRAFT);
page.on("response", (r) => r.status() >= 400 && console.log(r.status(), r.url()));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForFunction(() => window.kapon?.sim.getState().result, null, { timeout: 30000 });
await page.waitForTimeout(500);
if (process.env.LANG_BN) await page.click(".brand button");
await page.evaluate(([c, v]) => { const s = window.kapon.sim.getState(); if (Object.keys(c).length) s.set(c); window.kapon.sim.getState().show(v); }, [JSON.parse(cfg), view]);
await page.waitForTimeout(300);
await page.evaluate(() => {
  const k = window.kapon, gl = k.state.gl; k.render = gl.render.bind(gl); k.t = 1;
  k.step = (n, dt) => { gl.render = () => {}; for (let i = 0; i < n; i++) k.state.advance((k.t += dt)); gl.render = k.render; };
  k.step(120, 1 / 30);
});
const info = await page.evaluate(() => { const r = window.kapon.sim.getState().result; return { collapse: r.collapse && { t: r.collapse.t, s: r.collapse.storey }, crushed: r.crushed, n: r.crushed.length, land: r.landing && { ...r.landing, walls: r.landing.walls.length }, events: r.events.length, period: r.period }; });
console.log(name, JSON.stringify(info));
if (process.env.SIZES) console.log(await page.evaluate(() => { const c = document.querySelector('.canvas canvas'), k = window.kapon.state; const r = c.getBoundingClientRect(); return JSON.stringify({ r, w: c.width, h: c.height, st: c.style.cssText, size: k.state?.size, get: k.get?.().size, vp: k.gl.getViewport(new (k.camera.position.constructor)()), view: k.camera.view, aspect: k.camera.aspect }); }));
if (view === "rooms" || full) await page.waitForFunction(() => { const o = window.kapon.sim.getState().odds; return o && o.done === o.total; }, null, { timeout: 60000 });
if (!times.split(",").every((t) => t === "0")) await page.evaluate(() => window.kapon.sim.getState().play());
for (const raw of times.split(",")) {
  const t = raw.startsWith("c") ? (info.collapse?.t ?? 10) + +raw.slice(1) : +raw;
  const stat = await page.evaluate((t) => {
    const k = window.kapon, s0 = performance.now(); let n = 0, slow = 0;
    while (k.sim.getState().time < t && k.sim.getState().playing && n < 3000) { const a = performance.now(); k.step(1, 1 / 60); slow = Math.max(slow, performance.now() - a); n++; }
    k.state.advance((k.t += 0.0001));
    return { n, ms: ((performance.now() - s0) / Math.max(1, n)).toFixed(1), slow: slow.toFixed(0) };
  }, t);
  console.log(" t", t.toFixed(1), JSON.stringify(stat));
  // Headless Chrome miscomposites an opaque strip over WebGL, so photograph a copy of the canvas.
  await page.evaluate(() => { const k = window.kapon, c = k.state.gl.domElement; document.getElementById("copy")?.remove(); k.state.advance((k.t += 0.0001)); const i = new Image(); i.id = "copy"; i.src = c.toDataURL("image/jpeg", 0.92); i.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none"; c.parentElement.append(i); return i.decode(); });
  await page.screenshot({ path: `/tmp/look-${name}-${raw}.jpg`, type: "jpeg", quality: 82, fullPage: !!full });
}
if (errors.length) console.log("ERRORS", [...new Set(errors)].slice(0, 6));
await browser.close(); server.close();
