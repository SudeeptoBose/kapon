import {
  BALCONIES, BEAM_DEPTH, COLUMNS, Config, DEPTH, SLAB, STOREY, WIDTH, Wall, wallsFor,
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

const CLEAR = STOREY - BEAM_DEPTH;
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

  for (let s = 0; s < n; s++) {
    COLUMNS.forEach((c) =>
      add(s, {
        x: c.x, z: c.z, y: STOREY / 2 - 0.02, sx: c.bx + 0.05, sz: c.bz + 0.05, sy: STOREY - 0.04,
        kind: KIND.column, column: c.id, color: s === 0 ? CONCRETE : "#e2dccb",
      }),
    );
    // Beams along the column lines, then the slab.
    const by = CLEAR + (BEAM_DEPTH - SLAB) / 2;
    for (const z of [0, 5.4, 10.8]) add(s, { x: WIDTH / 2, y: by, z, sx: WIDTH + 0.27, sy: BEAM_DEPTH - SLAB, sz: 0.27, ceiling: true, kind: KIND.slab, color: "#ded8c8" });
    for (const x of [0, 4.8, 9.6, 14.4]) add(s, { x, y: by, z: DEPTH / 2, sx: 0.27, sy: BEAM_DEPTH - SLAB, sz: DEPTH, ceiling: true, kind: KIND.slab, color: "#ded8c8" });
    add(s, { x: WIDTH / 2, y: STOREY - SLAB / 2, z: DEPTH / 2, sx: WIDTH + 0.4, sy: SLAB, sz: DEPTH + 0.4, ceiling: true, kind: KIND.slab, color: s === n - 1 ? "#cfc8b6" : TRIM });

    wallsFor(cfg.ground, s).forEach((w, i) => wallParts(add, s, w, i));

    if (s > 0) {
      for (const b of BALCONIES) {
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
      if (s % 2 === 1) {
        // Washing on the line.
        ["#e8b23a", "#ffffff", "#c8506a", "#3c7f8c"].forEach((color, k) =>
          add(s, { x: 5.9 + k * 0.75, y: 1.45, z: -1.02, sx: 0.55, sy: 0.75 - (k % 2) * 0.2, sz: 0.02, color }));
      }
      furniture(add, s);
    }
    stairs(add, s);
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
  rail(WIDTH / 2, 0, WIDTH + 0.25, 0.125, [0, -1]);
  rail(WIDTH / 2, DEPTH, WIDTH + 0.25, 0.125, [0, 1]);
  rail(0, DEPTH / 2, 0.125, DEPTH, [-1, 0]);
  rail(WIDTH, DEPTH / 2, 0.125, DEPTH, [1, 0]);
  roof({ x: 7.2, y: 1.2, z: 8.1, sx: 4.9, sy: 2.4, sz: 0.125, roof: "head", kind: KIND.wall, out: [0, -1] });
  roof({ x: 7.2, y: 1.2, z: 10.7, sx: 4.9, sy: 2.4, sz: 0.125, roof: "head", kind: KIND.wall, out: [0, 1] });
  roof({ x: 4.8, y: 1.2, z: 9.4, sx: 0.125, sy: 2.4, sz: 2.6, roof: "head", kind: KIND.wall, out: [-1, 0] });
  roof({ x: 9.6, y: 1.2, z: 9.4, sx: 0.125, sy: 2.4, sz: 2.6, roof: "head", kind: KIND.wall, out: [1, 0] });
  roof({ x: 7.2, y: 1, z: 8.02, sx: 0.95, sy: 2, sz: 0.06, kind: KIND.metal, color: IRON, roof: "head" });
  roof({ x: 7.2, y: 2.47, z: 9.4, sx: 5.4, sy: 0.14, sz: 3.2, color: TRIM, roof: "head" });
  for (const x of [6.1, 8.2]) {
    roof({ x, y: 3.2, z: 9.5, sx: 1.4, sy: 1.3, sz: 1.4, shape: "tube", roof: "tank", kind: KIND.metal, color: "#20262a" });
    roof({ x, y: 3.92, z: 9.5, sx: 0.6, sy: 0.16, sz: 0.6, shape: "tube", roof: "tank", kind: KIND.metal, color: "#20262a" });
  }
  COLUMNS.filter((c) => c.z < 6 && c.x > 0.1 && c.x < 14).forEach((c) => {
    roof({ x: c.x, y: 0.2, z: c.z + (c.z < 1 ? 0.25 : 0), sx: 0.3, sy: 0.4, sz: 0.3, color: CONCRETE });
    for (const dx of [-0.09, 0.09]) for (const dz of [-0.09, 0.09])
      roof({ x: c.x + dx, y: 0.8, z: c.z + dz + (c.z < 1 ? 0.25 : 0), sx: 0.025, sy: 0.9, sz: 0.025, kind: KIND.metal, color: "#7a3c22" });
  });
  for (const [x, z] of [[1.2, 1], [1.9, 0.8], [2.7, 1], [12.4, 1], [13.2, 0.9], [13.6, 1.7], [1, 1.9]]) {
    roof({ x, y: 0.18, z, sx: 0.42, sy: 0.36, sz: 0.42, shape: "tube", color: TRIM });
    roof({ x, y: 0.62, z, sx: 0.62, sy: 0.6, sz: 0.62, shape: "tube", color: "#4f7d3f" });
  }
  return parts;
}

type Add = (storey: number, p: Partial<Part> & Pick<Part, "x" | "y" | "z" | "sx" | "sy" | "sz">) => void;

function wallParts(add: Add, s: number, w: Wall, index: number) {
  const alongX = Math.abs(w.x2 - w.x1) > Math.abs(w.z2 - w.z1);
  const length = alongX ? w.x2 - w.x1 : w.z2 - w.z1;
  const out: [number, number] = !w.exterior ? [0, 0] : alongX ? [0, w.z1 < 5 ? -1 : 1] : [w.x1 < 5 ? -1 : 1, 0];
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
    put(cursor, a, 0, CLEAR, t);
    put(a, b, 0, o.sill, t);
    put(a, b, o.head, CLEAR, t);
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
      put(a - 0.1, b + 0.1, o.head + 0.02, CLEAR - 0.02, 0.08, { kind: KIND.plain, color: ["#d99a2b", "#256b74", "#b23a48"][index % 3] }, 0.2);
    } else if (w.exterior) put(a, b, 0, o.head, 0.03, { kind: KIND.glass, color: "#7fa5a0" });
    else put(a, a + 0.05, 0, o.head, t + 0.05, { kind: KIND.plain, color: "#7b4a2c" });
  }
  put(cursor, length, 0, CLEAR, t);
}

function stairs(add: Add, s: number) {
  for (let k = 0; k < 9; k++) {
    add(s, { x: 5.2 + k * 0.25, y: 0.17 * (k + 0.5), z: 8.85, sx: 0.26, sy: 0.17, sz: 1.05, color: CONCRETE });
    add(s, { x: 7.2 - k * 0.25, y: 0.17 * (k + 9.5), z: 10.05, sx: 0.26, sy: 0.17, sz: 1.05, color: CONCRETE });
  }
  add(s, { x: 7.65, y: 1.5, z: 9.45, sx: 0.65, sy: 0.12, sz: 2.4, color: CONCRETE });
  add(s, { x: 8.05, y: CLEAR / 2, z: 9.45, sx: 0.1, sy: CLEAR, sz: 2.5, color: INSIDE });
}

function furniture(add: Add, s: number) {
  const wood = "#8a5a36", cloth = ["#c9a24a", "#4f8a8b", "#b85c4a", "#7d8f5a", "#a5648c"][s % 5];
  const bed = (x: number, z: number, turn = false) => {
    add(s, { x, y: 0.25, z, sx: turn ? 2 : 1.6, sy: 0.5, sz: turn ? 1.6 : 2, color: cloth });
    add(s, { x: x + (turn ? -0.75 : 0), y: 0.55, z: z + (turn ? 0 : 0.75), sx: turn ? 0.35 : 1.3, sy: 0.12, sz: turn ? 1.3 : 0.35, color: "#ffffff" });
  };
  bed(1.9, 2.4);
  bed(12.2, 2.4);
  bed(1.4, 9.4, true);
  add(s, { x: 4.4, y: 1, z: 1.2, sx: 0.5, sy: 2, sz: 1.5, color: wood });
  add(s, { x: 10, y: 1, z: 1.3, sx: 0.5, sy: 2, sz: 1.4, color: wood });
  add(s, { x: 3.4, y: 1, z: 10.35, sx: 1.4, sy: 2, sz: 0.5, color: wood });
  add(s, { x: 7.2, y: 0.74, z: 6.1, sx: 1.9, sy: 0.07, sz: 1, color: wood });
  for (const x of [6.4, 8]) for (const z of [5.7, 6.5]) add(s, { x, y: 0.35, z, sx: 0.08, sy: 0.7, sz: 0.08, color: wood });
  for (const x of [6.6, 7.2, 7.8]) for (const z of [5.3, 6.9]) add(s, { x, y: 0.24, z, sx: 0.42, sy: 0.48, sz: 0.42, color: "#6d4527" });
  add(s, { x: 8.9, y: 0.35, z: 1.9, sx: 0.8, sy: 0.7, sz: 2, color: cloth });
  add(s, { x: 7, y: 0.35, z: 3.6, sx: 1.8, sy: 0.7, sz: 0.75, color: cloth });
  add(s, { x: 12, y: 0.45, z: 10.4, sx: 3.6, sy: 0.9, sz: 0.55, color: "#d8d2c2" });
  add(s, { x: 14, y: 0.85, z: 8, sx: 0.65, sy: 1.7, sz: 0.65, color: "#eef0ee" });
  add(s, { x: 10.8, y: 0.8, z: 4.6, sx: 1.8, sy: 1.6, sz: 0.4, color: wood });
  for (const [x, z] of [[0.6, 5.6], [2.95, 5.6], [13.8, 5.2]]) add(s, { x, y: 0.22, z, sx: 0.4, sy: 0.44, sz: 0.55, color: "#ffffff" });
}
