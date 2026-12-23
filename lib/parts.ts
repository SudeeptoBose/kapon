import {
  BEAM_DEPTH, Config, Rect, Room, SLAB, Wall, wallsFor,
} from "./building";

/** What a piece is made of. The shader reads this number. */
export const KIND = { plain: 0, wall: 1, column: 2, metal: 3, glass: 4, brick: 5, slab: 6 } as const;
export type Shape = "box" | "tube";

export interface Part {
  storey: number;
  /** Belongs to the ceiling of its storey, so it falls with the floor above. */
  ceiling: boolean;
  kind: number;
  shape: Shape;
  x: number; y: number; z: number;
  sx: number; sy: number; sz: number;
  color: string;
  /** Index into that storey's columns or walls. */
  column: number;
  wall: number;
  parapet: boolean;
  /** Things on the roof that can come down on their own. */
  roof: "" | "head" | "tank";
  out: [number, number];
}

const PAINT = "#f3eee0";
const TRIM = "#b9482e";
const CONCRETE = "#b9b5aa";
const IRON = "#1d4a3c";
const INSIDE = "#e9e2cf";

export function buildParts(cfg: Config): Part[] {
  const parts: Part[] = [];
  const add = (storey: number, p: Partial<Part> & Pick<Part, "x" | "y" | "z" | "sx" | "sy" | "sz">) =>
    parts.push({ storey, ceiling: false, kind: 0, shape: "box", color: PAINT, column: -1, wall: -1, parapet: false, roof: "", out: [0, 0], ...p });
  const n = cfg.floors;
  const { width, depth, storey: height, columns, balconies, stairs: well } = cfg.plan;
  const clear = height - BEAM_DEPTH;
  // Beams run along the edges and along every line with three or more columns.
  const beamLines = (axis: "x" | "z", end: number) => {
    const count = new Map<number, number>([[0, 9], [end, 9]]);
    for (const c of columns) count.set(c[axis], (count.get(c[axis]) ?? 0) + 1);
    return [...count].filter(([, k]) => k > 2).map(([v]) => v);
  };
  const beamsX = beamLines("x", width), beamsZ = beamLines("z", depth);

  for (let s = 0; s < n; s++) {
    columns.forEach((c) =>
      add(s, {
        x: c.x, z: c.z, y: height / 2 - 0.02, sx: c.bx + 0.05, sz: c.bz + 0.05, sy: height - 0.04,
        kind: KIND.column, column: c.id, color: s === 0 ? CONCRETE : "#e2dccb",
      }),
    );
    // Beams along the column lines, then the slab.
    const by = clear + (BEAM_DEPTH - SLAB) / 2;
    for (const z of beamsZ) add(s, { x: width / 2, y: by, z, sx: width + 0.27, sy: BEAM_DEPTH - SLAB, sz: 0.27, ceiling: true, kind: KIND.slab, color: "#ded8c8" });
    for (const x of beamsX) add(s, { x, y: by, z: depth / 2, sx: 0.27, sy: BEAM_DEPTH - SLAB, sz: depth, ceiling: true, kind: KIND.slab, color: "#ded8c8" });
    add(s, { x: width / 2, y: height - SLAB / 2, z: depth / 2, sx: width + 0.4, sy: SLAB, sz: depth + 0.4, ceiling: true, kind: KIND.slab, color: s === n - 1 ? "#cfc8b6" : TRIM });

    wallsFor(cfg, s).forEach((w, i) => wallParts(add, s, w, i, clear, depth));

    if (s > 0) {
      for (const b of balconies) {
        const w = b.x2 - b.x1, d = b.z2 - b.z1, cx = (b.x1 + b.x2) / 2, cz = (b.z1 + b.z2) / 2;
        add(s, { x: cx, y: -SLAB / 2, z: cz - 0.1, sx: w, sy: SLAB, sz: d, color: PAINT });
        add(s, { x: cx, y: 0.16, z: b.z1 + 0.02, sx: w, sy: 0.32, sz: 0.09, color: TRIM });
        add(s, { x: cx, y: 1.02, z: b.z1 + 0.02, sx: w, sy: 0.06, sz: 0.07, kind: KIND.metal, color: IRON });
        for (let x = b.x1 + 0.1; x < b.x2; x += 0.26) add(s, { x, y: 0.66, z: b.z1 + 0.02, sx: 0.025, sy: 0.7, sz: 0.025, kind: KIND.metal, color: IRON });
        for (const x of [b.x1 + 0.03, b.x2 - 0.03]) {
          add(s, { x, y: 0.16, z: cz - 0.05, sx: 0.07, sy: 0.32, sz: d, color: TRIM });
          add(s, { x, y: 1.02, z: cz - 0.05, sx: 0.06, sy: 0.06, sz: d, kind: KIND.metal, color: IRON });
        }
      }
      const line = balconies[0];
      if (s % 2 === 1 && line) {
        // Washing on the line.
        ["#e8b23a", "#ffffff", "#c8506a", "#3c7f8c"].slice(0, Math.floor((line.x2 - line.x1 - 0.6) / 0.75)).forEach((color, k) =>
          add(s, { x: line.x1 + 0.7 + k * 0.75, y: 1.45, z: line.z1 + 0.18, sx: 0.55, sy: 0.75 - (k % 2) * 0.2, sz: 0.02, color }));
      }
      for (const room of cfg.plan.rooms) furnish(add, s, room);
    }
    stairs(add, s, well, height);
  }

  // Roof: railing wall, stair head, water tanks, and rebar left for "one more floor".
  const roof = (p: Partial<Part> & Pick<Part, "x" | "y" | "z" | "sx" | "sy" | "sz">) => add(n, p);
  const rail = (x: number, z: number, sx: number, sz: number, out: [number, number]) => {
    const long = Math.max(sx, sz), pieces = Math.round(long / 1.6);
    for (let k = 0; k < pieces; k++) {
      const o = ((k + 0.5) / pieces - 0.5) * long;
      roof({ x: x + (sx > sz ? o : 0), z: z + (sx > sz ? 0 : o), y: 0.45, sx: sx > sz ? long / pieces : sx, sz: sx > sz ? sz : long / pieces, sy: 0.9, kind: KIND.wall, parapet: true, out });
    }
  };
  rail(width / 2, 0, width + 0.25, 0.125, [0, -1]);
  rail(width / 2, depth, width + 0.25, 0.125, [0, 1]);
  rail(0, depth / 2, 0.125, depth, [-1, 0]);
  rail(width, depth / 2, 0.125, depth, [1, 0]);
  // The stair head stands over the stairs, with the water tanks on top.
  const hw = well.x2 - well.x1, hd = well.z2 - well.z1, hx = (well.x1 + well.x2) / 2, hz = (well.z1 + well.z2) / 2;
  const facing = well.z1 > 1 ? -1 : 1; // the door opens onto the larger part of the roof
  const head = { roof: "head" as const, kind: KIND.wall, y: 1.2, sy: 2.4 };
  roof({ ...head, x: hx, z: well.z1, sx: hw + 0.1, sz: 0.125, out: [0, -1] });
  roof({ ...head, x: hx, z: well.z2 - 0.1, sx: hw + 0.1, sz: 0.125, out: [0, 1] });
  roof({ ...head, x: well.x1, z: hz, sx: 0.125, sz: hd - 0.1, out: [-1, 0] });
  roof({ ...head, x: well.x2, z: hz, sx: 0.125, sz: hd - 0.1, out: [1, 0] });
  roof({ x: hx, y: 1, z: facing < 0 ? well.z1 - 0.08 : well.z2 - 0.02, sx: 0.95, sy: 2, sz: 0.06, kind: KIND.metal, color: IRON, roof: "head" });
  roof({ x: hx, y: 2.47, z: hz, sx: hw + 0.6, sy: 0.14, sz: hd + 0.5, color: TRIM, roof: "head" });
  const tank = Math.min(1.4, Math.max(hw, hd) / 2 - 0.1, Math.min(hw, hd));
  for (const side of [-1, 1]) {
    const x = hx + (hw >= hd ? side * tank * 0.75 : 0), z = hz + (hw >= hd ? 0 : side * tank * 0.75);
    roof({ x, y: 3.2, z, sx: tank, sy: 1.3, sz: tank, shape: "tube", roof: "tank", kind: KIND.metal, color: "#20262a" });
    roof({ x, y: 3.92, z, sx: 0.6, sy: 0.16, sz: 0.6, shape: "tube", roof: "tank", kind: KIND.metal, color: "#20262a" });
  }
  const free = (x: number, z: number) => x < well.x1 - 0.5 || x > well.x2 + 0.5 || z < well.z1 - 0.5 || z > well.z2 + 0.5;
  columns.filter((c) => c.z < depth * 0.6 && c.x > 0.1 && c.x < width - 0.1 && free(c.x, c.z)).forEach((c) => {
    const z = c.z + (c.z < 1 ? 0.25 : 0);
    roof({ x: c.x, y: 0.2, z, sx: 0.3, sy: 0.4, sz: 0.3, color: CONCRETE });
    for (const dx of [-0.09, 0.09]) for (const dz of [-0.09, 0.09])
      roof({ x: c.x + dx, y: 0.8, z: z + dz, sx: 0.025, sy: 0.9, sz: 0.025, kind: KIND.metal, color: "#7a3c22" });
  });
  const pots: [number, number][] = [[1.2, 1], [1.9, 0.8], [2.7, 1], [1, 1.9]];
  if (width > 7) pots.push([width - 2, 1], [width - 1.2, 0.9], [width - 0.8, 1.7]);
  for (const [x, z] of pots) {
    if (!free(x, z)) continue;
    roof({ x, y: 0.18, z, sx: 0.42, sy: 0.36, sz: 0.42, shape: "tube", color: TRIM });
    roof({ x, y: 0.62, z, sx: 0.62, sy: 0.6, sz: 0.62, shape: "tube", color: "#4f7d3f" });
  }
  return parts;
}

type Add = (storey: number, p: Partial<Part> & Pick<Part, "x" | "y" | "z" | "sx" | "sy" | "sz">) => void;

function wallParts(add: Add, s: number, w: Wall, index: number, clear: number, depth: number) {
  const alongX = Math.abs(w.x2 - w.x1) > Math.abs(w.z2 - w.z1);
  const length = alongX ? w.x2 - w.x1 : w.z2 - w.z1;
  const out: [number, number] = !w.exterior ? [0, 0] : alongX ? [0, w.z1 < depth / 2 ? -1 : 1] : [w.x1 < 0.01 ? -1 : 1, 0];
  const put = (from: number, to: number, y1: number, y2: number, t: number, extra: Partial<Part> = {}, off = 0) => {
    if (to - from < 0.01 || y2 - y1 < 0.01) return;
    const mid = (from + to) / 2;
    add(s, {
      x: (alongX ? w.x1 + mid : w.x1) + out[0] * off, z: (alongX ? w.z1 : w.z1 + mid) + out[1] * off, y: (y1 + y2) / 2,
      sx: alongX ? to - from : t, sz: alongX ? t : to - from, sy: y2 - y1,
      kind: KIND.wall, wall: index, out, color: w.exterior ? PAINT : INSIDE, ...extra,
    });
  };
  const t = w.thickness;
  let cursor = 0;
  for (const o of [...w.openings].sort((a, b) => a.at - b.at)) {
    const a = o.at - o.width / 2, b = o.at + o.width / 2;
    put(cursor, a, 0, clear, t);
    put(a, b, 0, o.sill, t);
    put(a, b, o.head, clear, t);
    cursor = b;
    if (o.kind === "window") {
      put(a, b, o.sill, o.head, 0.03, { kind: KIND.glass, color: "#7fa5a0" });
      if (w.exterior) {
        for (let x = a + 0.12; x < b; x += 0.2) put(x - 0.011, x + 0.011, o.sill, o.head, 0.022, { kind: KIND.metal, color: IRON }, 0.1);
        for (const y of [o.sill + 0.03, (o.sill + o.head) / 2, o.head - 0.03]) put(a, b, y - 0.015, y + 0.015, 0.022, { kind: KIND.metal, color: IRON }, 0.1);
        put(a - 0.15, b + 0.15, o.head + 0.05, o.head + 0.13, 0.5, { kind: KIND.plain, color: PAINT }, 0.3);
      }
    } else if (o.kind === "shutter") {
      put(a, b, 0, o.head, 0.05, { kind: KIND.metal, color: "#6f8f88" });
      put(a - 0.1, b + 0.1, o.head + 0.02, clear - 0.02, 0.08, { kind: KIND.plain, color: ["#d99a2b", "#256b74", "#b23a48"][index % 3] }, 0.2);
    } else if (w.exterior) put(a, b, 0, o.head, 0.03, { kind: KIND.glass, color: "#7fa5a0" });
    else put(a, a + 0.05, 0, o.head, t + 0.05, { kind: KIND.plain, color: "#7b4a2c" });
  }
  put(cursor, length, 0, clear, t);
}

/** Two flights and a landing along the longer side of the stair room, with the lift behind. */
function stairs(add: Add, s: number, well: Rect, height: number) {
  const w = well.x2 - well.x1, d = well.z2 - well.z1, turn = d > w;
  const long = Math.max(w, d), short = Math.min(w, d);
  const run = Math.min(0.25, (long - 1.5) / 9), flight = Math.min(1.05, short / 2 - 0.2), gap = Math.min(0.6, short / 4);
  const step = height / 18;
  const place = (u: number, y: number, v: number, su: number, sy: number, sv: number, color: string) =>
    add(s, turn
      ? { x: well.x1 + v, y, z: well.z1 + u, sx: sv, sy, sz: su, color }
      : { x: well.x1 + u, y, z: well.z1 + v, sx: su, sy, sz: sv, color });
  const from = 0.4, end = from + 9 * run;
  for (let k = 0; k < 9; k++) {
    place(from + k * run, step * (k + 0.5), short / 2 - gap, run + 0.01, step, flight, CONCRETE);
    place(end - (k + 1) * run, step * (k + 9.5), short / 2 + gap, run + 0.01, step, flight, CONCRETE);
  }
  place(end + 0.2, step * 9 - 0.03, short / 2, 0.65, 0.12, short - 0.3, CONCRETE);
  if (long > 4) place(end + 0.6, (height - BEAM_DEPTH) / 2, short / 2, 0.1, height - BEAM_DEPTH, short - 0.2, INSIDE);
}

/** Simple furniture that fits the room, so the scale reads and there is something to hide under. */
function furnish(add: Add, s: number, r: Room) {
  const wood = "#8a5a36", cloth = ["#c9a24a", "#4f8a8b", "#b85c4a", "#7d8f5a", "#a5648c"][s % 5];
  const w = r.x2 - r.x1, d = r.z2 - r.z1, cx = (r.x1 + r.x2) / 2, cz = (r.z1 + r.z2) / 2;
  if (r.kind === "bed") {
    if (Math.min(w, d) < 2.3) return;
    const turn = w > d * 1.15 && d < 3.9;
    add(s, { x: cx - 0.3, y: 0.25, z: cz + 0.2, sx: turn ? 2 : 1.6, sy: 0.5, sz: turn ? 1.6 : 2, color: cloth });
    add(s, { x: cx - 0.3 + (turn ? -0.75 : 0), y: 0.55, z: cz + 0.2 + (turn ? 0 : 0.75), sx: turn ? 0.35 : 1.3, sy: 0.12, sz: turn ? 1.3 : 0.35, color: "#ffffff" });
    if (w > 3) add(s, { x: r.x2 - 0.45, y: 1, z: r.z1 + 1.3, sx: 0.5, sy: 2, sz: 1.4, color: wood });
  } else if (r.kind === "living") {
    if (Math.min(w, d) < 2.2) return;
    add(s, { x: r.x2 - 0.65, y: 0.35, z: cz - 0.2, sx: 0.8, sy: 0.7, sz: Math.min(2, d - 1.6), color: cloth });
    add(s, { x: cx - 0.3, y: 0.35, z: r.z2 - 0.65, sx: Math.min(1.8, w - 1.9), sy: 0.7, sz: 0.75, color: cloth });
  } else if (r.kind === "dining") {
    if (Math.min(w, d) < 2.1) return;
    const long = w >= d;
    add(s, { x: cx, y: 0.74, z: cz, sx: long ? 1.9 : 1, sy: 0.07, sz: long ? 1 : 1.9, color: wood });
    for (const u of [-0.8, 0.8]) for (const v of [-0.4, 0.4]) add(s, { x: cx + (long ? u : v), y: 0.35, z: cz + (long ? v : u), sx: 0.08, sy: 0.7, sz: 0.08, color: wood });
    for (const u of [-0.6, 0, 0.6]) for (const v of [-0.8, 0.8]) add(s, { x: cx + (long ? u : v), y: 0.24, z: cz + (long ? v : u), sx: 0.42, sy: 0.48, sz: 0.42, color: "#6d4527" });
  } else if (r.kind === "kitchen") {
    add(s, { x: cx, y: 0.45, z: r.z2 - 0.42, sx: Math.max(0.6, w - 1), sy: 0.9, sz: 0.55, color: "#d8d2c2" });
    if (w > 2 && d > 2) add(s, { x: r.x2 - 0.45, y: 0.85, z: r.z1 + 0.6, sx: 0.65, sy: 1.7, sz: 0.65, color: "#eef0ee" });
  } else if (r.kind === "store") add(s, { x: cx, y: 0.8, z: r.z1 + 0.35, sx: Math.max(0.5, w - 0.6), sy: 1.6, sz: 0.4, color: wood });
  else if (r.kind === "bath") add(s, { x: r.x1 + 0.6, y: 0.22, z: cz, sx: 0.4, sy: 0.44, sz: 0.55, color: "#ffffff" });
}
