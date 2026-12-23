import type { Result } from "./engine";

/** How many times larger than life the sway is drawn, so small movements can be seen. */
export function exaggerationOf(result: Result) {
  const f = result.frames!;
  const n = result.config.floors;
  let max = 0;
  for (let i = 0; i < f.count; i++) {
    const m = (i * n + n - 1) * 3;
    max = Math.max(max, Math.hypot(f.move[m], f.move[m + 1]));
  }
  return Math.max(1, Math.min(10, Math.round(0.42 / Math.max(max, 0.001))));
}
