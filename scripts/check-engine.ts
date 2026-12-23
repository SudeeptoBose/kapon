import { run } from "../lib/engine";
import { Config, Ground, Quality, SAMPLE } from "../lib/building";
const base: Config = { floors: 6, quality: "typical", ground: "parking", soil: "firm", quake: "fault", pga: 0.2, seed: 1, plan: SAMPLE };
const N = 12;
const t0 = performance.now();
let bad = 0, runs = 0;
const grounds = (process.argv[2] ? [process.argv[2]] : ["parking", "shops", "walled"]) as Ground[];
for (const ground of grounds) {
  console.log(`\n${ground}   collapses of ${N} (most common storey) at peak ground acceleration`);
  for (const quality of ["weak", "typical", "strong"] as Quality[]) {
    let line = quality.padEnd(9), prev = -1;
    for (const pga of [0.05, 0.12, 0.2, 0.3, 0.45, 0.6]) {
      const r = Array.from({ length: N }, (_, i) => run({ ...base, ground, quality, pga, seed: i + 1 }));
      runs += N;
      const c = r.filter((x) => x.collapse);
      const s = c.map((x) => x.collapse!.storey + 1);
      const mode = s.sort((a, b) => s.filter((v) => v === b).length - s.filter((v) => v === a).length)[0];
      const drift = r.map((x) => Math.max(...x.drift)).sort((a, b) => a - b)[N / 2];
      if (r.some((x) => x.drift.some((d) => !Number.isFinite(d)))) bad++;
      if (c.length < prev - 2) { bad++; console.log("not monotonic", ground, quality, pga); }
      prev = c.length;
      line += ` ${pga}g:${c.length}${c.length ? `(L${mode})` : ""} d${(drift * 100).toFixed(2)}% w${(r.reduce((a, x) => a + x.events.filter((e) => e.kind === "wall").length, 0) / N).toFixed(0)}`;
    }
    console.log(line, "T", run({ ...base, ground, quality, pga: 0.05 }).period.toFixed(2));
  }
}
console.log(`\n${runs} runs, ${((performance.now() - t0) / runs).toFixed(0)} ms each`);
process.exit(bad ? 1 : 0);
