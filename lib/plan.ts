import {
  Config, Ground, Opening, Plan, Quality, Rect, Room, RoomKind, Soil, Wall, door, ext, inner, placeColumns, shutter, vent, win,
} from "./building";

/**
 * A visitor's own building. The answers are kept as a `Draft` (lengths in metres) and turned into the
 * same `Plan` the sample uses. Rooms are a tree of cuts: every cut divides a rectangle in two, so
 * the rooms always fill the floor with no gaps or overlaps.
 */
export type Leaf = { kind: RoomKind };
export type Cut = { cut: "x" | "z"; at: number; open?: boolean; a: Tree; b: Tree };
export type Tree = Leaf | Cut;
/** Route to a node: "a" and "b" steps from the top. */
export type Path = string;

export interface Draft {
  unit: "ft" | "m";
  width: number;
  depth: number;
  storey: number;
  floors: number;
  ground: Ground;
  soil: Soil;
  /** Columns counted along the road and going back from it. */
  across: number;
  back: number;
  /** Gaps between column lines, only when the visitor says they are uneven. */
  gapsAcross: number[] | null;
  gapsBack: number[] | null;
  /** Grid places with no column, as "column,row". */
  missing: string[];
  /** Column sides along the road and away from it, or null when not known. */
  size: [number, number] | null;
  /** Outside wall thickness. */
  outer: number;
  rooms: Tree;
  built: "old" | "middle" | "new" | "unknown";
  engineer: "yes" | "no" | "unknown";
  damage: "yes" | "no" | "unknown";
  added: "yes" | "no" | "unknown";
  /** Level the visitor lives on, counted from the ground floor as 1. */
  level: number;
}

export const LIMITS = { width: [4, 30], depth: [4, 30], storey: [2.6, 4.2], floors: [2, 12], lines: [2, 8], side: [0.2, 1], gap: [1.5, 8], room: 0.9 } as const;
export const INCH = 0.0254, FOOT = 0.3048;

const leaf = (kind: RoomKind): Leaf => ({ kind });
const cut = (c: "x" | "z", at: number, a: Tree, b: Tree, open?: boolean): Cut => ({ cut: c, at, a, b, ...(open ? { open } : {}) });
export const isCut = (t: Tree): t is Cut => "cut" in t;

const flat = (mirror: boolean): Tree => {
  const wet = mirror ? [leaf("bath"), leaf("kitchen")] : [leaf("kitchen"), leaf("bath")];
  return cut("z", 0.32, leaf("bed"), cut("z", 0.42, leaf("living"), cut("z", 0.4, cut("x", 0.5, wet[0], wet[1]), leaf("bed"))));
};

export const LAYOUTS: Record<"three" | "two" | "pair" | "blank", Tree> = {
  three: cut("x", 1 / 3,
    cut("z", 0.39, leaf("bed"), cut("z", 0.42, cut("x", 0.5, leaf("bath"), leaf("bath")), leaf("bed"))),
    cut("x", 0.5,
      cut("z", 0.39, leaf("living"), cut("z", 0.59, leaf("dining"), leaf("stairs")), true),
      cut("z", 0.39, leaf("bed"), cut("z", 0.48, cut("x", 0.5, leaf("store"), leaf("bath")), leaf("kitchen"))))),
  two: cut("z", 0.42,
    cut("x", 0.5, leaf("bed"), leaf("living")),
    cut("z", 0.42,
      cut("x", 0.3, leaf("bath"), cut("x", 0.58, leaf("dining"), leaf("kitchen"))),
      cut("x", 0.5, leaf("bed"), leaf("stairs")))),
  pair: cut("x", 0.4, flat(false), cut("x", 1 / 3, cut("z", 0.55, leaf("other"), leaf("stairs")), flat(true))),
  blank: cut("z", 0.7, leaf("other"), leaf("stairs")),
};

export const newDraft = (unit: Draft["unit"] = "ft"): Draft => ({
  unit, width: 40 * FOOT, depth: 45 * FOOT, storey: 10 * FOOT, floors: 6, ground: "parking", soil: "firm",
  across: 4, back: 4, gapsAcross: null, gapsBack: null, missing: [], size: null, outer: 10 * INCH, rooms: LAYOUTS.three,
  built: "unknown", engineer: "unknown", damage: "unknown", added: "unknown", level: 6,
});

export function at(tree: Tree, path: Path): Tree {
  return [...path].reduce<Tree>((t, step) => (isCut(t) ? t[step as "a" | "b"] : t), tree);
}

/** A copy of the tree with the node at `path` replaced. */
export function put(tree: Tree, path: Path, node: Tree): Tree {
  if (!path || !isCut(tree)) return node;
  const side = path[0] as "a" | "b";
  return { ...tree, [side]: put(tree[side], path.slice(1), node) };
}

export interface Placed extends Rect { path: Path; kind: RoomKind }
export interface Divider { path: Path; cut: "x" | "z"; open: boolean; pos: number; from: number; to: number; low: number; high: number }

/** Where every room and every dividing line ends up on a floor of this size. */
export function layout(tree: Tree, width: number, depth: number) {
  const rooms: Placed[] = [], dividers: Divider[] = [];
  const walk = (t: Tree, r: Rect, path: Path) => {
    if (!isCut(t)) {
      rooms.push({ ...r, path, kind: t.kind });
      return;
    }
    const x = t.cut === "x", low = x ? r.x1 : r.z1, high = x ? r.x2 : r.z2, pos = low + (high - low) * t.at;
    dividers.push({ path, cut: t.cut, open: !!t.open, pos, low, high, from: x ? r.z1 : r.x1, to: x ? r.z2 : r.x2 });
    walk(t.a, x ? { ...r, x2: pos } : { ...r, z2: pos }, path + "a");
    walk(t.b, x ? { ...r, x1: pos } : { ...r, z1: pos }, path + "b");
  };
  walk(tree, { x1: 0, z1: 0, x2: width, z2: depth }, "");
  return { rooms, dividers };
}

/** Distances of the column lines from the left or front edge. */
export function lines(count: number, gaps: number[] | null, length: number) {
  const g = gaps && gaps.length === count - 1 ? gaps : Array(count - 1).fill(1);
  const total = g.reduce((a, b) => a + b, 0);
  const out = [0];
  for (const v of g) out.push(out[out.length - 1] + (v / total) * length);
  return out;
}

/** Used when the visitor does not know the size. Our own estimate, growing with the number of storeys. */
export const guessSize = (floors: number): [number, number] => (floors <= 4 ? [10 * INCH, 12 * INCH] : floors <= 7 ? [10 * INCH, 15 * INCH] : [12 * INCH, 20 * INCH]);

export type Problem = "stairs" | "small" | "columns" | "gap";

export function problems(d: Draft): Problem[] {
  const out: Problem[] = [];
  const { rooms } = layout(d.rooms, d.width, d.depth);
  if (rooms.filter((r) => r.kind === "stairs").length !== 1) out.push("stairs");
  if (rooms.some((r) => Math.min(r.x2 - r.x1, r.z2 - r.z1) < (r.kind === "stairs" ? 1.7 : LIMITS.room) - 0.01)) out.push("small");
  if (d.across * d.back - d.missing.length < 4) out.push("columns");
  const widest = (p: number[]) => Math.max(...p.slice(1).map((v, i) => v - p[i]));
  if (widest(lines(d.across, d.gapsAcross, d.width)) > LIMITS.gap[1] || widest(lines(d.back, d.gapsBack, d.depth)) > LIMITS.gap[1]) out.push("gap");
  return out;
}

/** A rough guess at construction quality from four questions. Judgement, not an inspection. */
export function guessQuality(d: Draft): Quality {
  const trouble = d.damage === "yes" || (d.added === "yes" && d.engineer !== "yes") || (d.built === "old" && d.engineer !== "yes") || d.engineer === "no";
  if (trouble) return "weak";
  return d.built === "new" && d.engineer === "yes" && d.damage === "no" && d.added === "no" ? "strong" : "typical";
}

const HUB: RoomKind[] = ["living", "dining", "other", "stairs"];

function build(d: Draft): Plan {
  const { width, depth } = d;
  // Drafts run left to right as seen from the road. In the 3D scene x grows the other way.
  const drawn = layout(d.rooms, width, depth);
  const placed = {
    rooms: drawn.rooms.map((p) => ({ ...p, x1: width - p.x2, x2: width - p.x1 })),
    dividers: drawn.dividers.map((v) => (v.cut === "x" ? { ...v, pos: width - v.pos } : { ...v, from: width - v.to, to: width - v.from })),
  };
  const total: Partial<Record<RoomKind, number>> = {}, seen: Partial<Record<RoomKind, number>> = {};
  for (const r of placed.rooms) total[r.kind] = (total[r.kind] ?? 0) + 1;
  const rooms: Room[] = placed.rooms.map((r, i) => {
    seen[r.kind] = (seen[r.kind] ?? 0) + 1;
    return { id: `r${i}`, kind: r.kind, number: total[r.kind]! > 1 ? seen[r.kind]! : 0, x1: r.x1, z1: r.z1, x2: r.x2, z2: r.z2, walls: [] };
  });
  const stairs = rooms.find((r) => r.kind === "stairs") ?? rooms[0];
  const near = (a: number, b: number) => Math.abs(a - b) < 0.01;

  // Outside walls, one per room and side.
  const walls: Wall[] = [];
  const balconies: Rect[] = [];
  const outside = (r: Room, side: string, x1: number, z1: number, x2: number, z2: number) => {
    const length = Math.hypot(x2 - x1, z2 - z1), mid = length / 2;
    let openings: Opening[] = [];
    if (r.kind === "bath" || r.kind === "store") openings = length > 1 ? [vent(mid)] : [];
    else if (side === "front" && (r.kind === "living" || r.kind === "bed") && length >= 2.6) {
      openings = length >= 4 ? [door(length * 0.32, r.kind === "living" ? 1.8 : 0.9), win(length * 0.76, 1.2)] : [door(mid, r.kind === "living" ? 1.6 : 0.9)];
      balconies.push({ x1: r.x1 + 0.3, x2: r.x2 - 0.3, z1: -1.2, z2: 0 });
    } else if (length >= 1.3) openings = [win(mid, Math.min(1.5, length - 0.7))];
    const w = { ...ext(`${side}-${r.id}`, x1, z1, x2, z2, openings), thickness: d.outer };
    walls.push(w);
    r.walls.push(w.id);
  };
  for (const r of rooms) {
    if (near(r.z1, 0)) outside(r, "front", r.x1, 0, r.x2, 0);
    if (near(r.z2, depth)) outside(r, "back", r.x1, depth, r.x2, depth);
    if (near(r.x1, 0)) outside(r, "left", 0, r.z1, 0, r.z2);
    if (near(r.x2, width)) outside(r, "right", width, r.z1, width, r.z2);
  }

  // Inside walls, one per pair of neighbours.
  interface Shared { a: Room; b: Room; x1: number; z1: number; x2: number; z2: number; length: number; open: boolean }
  const shared: Shared[] = [];
  const openAt = (axis: "x" | "z", pos: number, mid: number) => placed.dividers.some((v) => v.open && v.cut === axis && near(v.pos, pos) && mid > v.from && mid < v.to);
  rooms.forEach((a) => rooms.forEach((b) => {
    if (near(a.x2, b.x1)) {
      const z1 = Math.max(a.z1, b.z1), z2 = Math.min(a.z2, b.z2);
      if (z2 - z1 > 0.1) shared.push({ a, b, x1: a.x2, z1, x2: a.x2, z2, length: z2 - z1, open: openAt("x", a.x2, (z1 + z2) / 2) });
    }
    if (near(a.z2, b.z1)) {
      const x1 = Math.max(a.x1, b.x1), x2 = Math.min(a.x2, b.x2);
      if (x2 - x1 > 0.1) shared.push({ a, b, x1, z1: a.z2, x2, z2: a.z2, length: x2 - x1, open: openAt("z", a.z2, (x1 + x2) / 2) });
    }
  }));
  // Doors: walk from the stairs through living spaces first, so that every room can be reached.
  const reached = new Set<Room>([stairs]), doors = new Set<Shared>();
  for (;;) {
    let best: Shared | null = null, cost = Infinity;
    for (const s of shared) {
      if (reached.has(s.a) === reached.has(s.b) || (!s.open && s.length < 0.9)) continue;
      const from = reached.has(s.a) ? s.a : s.b, to = from === s.a ? s.b : s.a;
      const c = (s.open ? -1 : 0) + (HUB.includes(from.kind) ? 0 : 6) + (from === stairs && !HUB.includes(to.kind) ? 3 : 0) + (HUB.includes(to.kind) ? 0 : 1) - s.length * 0.01;
      if (c < cost) {
        cost = c;
        best = s;
      }
    }
    if (!best) break;
    doors.add(best);
    reached.add(best.a).add(best.b);
  }
  for (const s of shared) {
    if (s.open) continue;
    const size = Math.min(0.85, s.length - 0.25);
    const w = inner(`in-${s.a.id}-${s.b.id}`, s.x1, s.z1, s.x2, s.z2, doors.has(s) ? [door(s.length > 1.6 ? s.length - 0.75 : s.length / 2, size)] : []);
    walls.push(w);
    s.a.walls.push(w.id);
    s.b.walls.push(w.id);
  }

  const across = lines(d.across, d.gapsAcross, width).map((x) => width - x).reverse(), back = lines(d.back, d.gapsBack, depth);
  const [bx, bz] = d.size ?? guessSize(d.floors);
  const points = back.flatMap((z, j) => across.map((x, i) => ({ x, z, bx, bz, key: `${d.across - 1 - i},${j}` }))).filter((p) => !d.missing.includes(p.key));
  const columns = placeColumns(points.map(({ x, z }) => ({ x, z, bx, bz })), width, depth, stairs);

  // Open parking keeps only the stair walls. Shops add side walls and shutters around them.
  const core = walls.filter((w) => stairs.walls.includes(w.id));
  const keep = (from: number, to: number, a: number, b: number): [number, number][] =>
    ((b <= from + 0.01 || a >= to - 0.01 ? [[from, to]] : [[from, a], [b, to]]) as [number, number][]).filter(([p, q]) => q - p > 0.4);
  const none: [number, number] = [1e6, 1e6];
  const onSide = (yes: boolean, a: number, b: number) => (yes ? ([a, b] as const) : none);
  const shops: Wall[] = [...core];
  const thick = (w: Wall) => ({ ...w, thickness: d.outer });
  across.slice(1).forEach((x, i) => {
    keep(across[i], x, ...onSide(near(stairs.z1, 0), stairs.x1, stairs.x2)).forEach(([p, q], k) =>
      shops.push(thick(ext(`shop-front-${i}-${k}`, p, 0, q, 0, q - p > 1.6 ? [shutter(q - p)] : []))));
    keep(across[i], x, ...onSide(near(stairs.z2, depth), stairs.x1, stairs.x2)).forEach(([p, q], k) =>
      shops.push(thick(ext(`shop-back-${i}-${k}`, p, depth, q, depth, q - p > 1.2 ? [vent((q - p) / 2)] : []))));
  });
  for (const [name, x] of [["left", 0], ["right", width]] as const)
    keep(0, depth, ...onSide(near(name === "left" ? stairs.x1 : stairs.x2, x), stairs.z1, stairs.z2)).forEach(([p, q], k) =>
      shops.push(thick(ext(`shop-${name}-${k}`, x, p, x, q))));
  const half = back[Math.max(1, Math.floor(back.length / 2))];
  if (half < depth - 1) {
    across.slice(1, -1).forEach((x, i) =>
      keep(0, half, ...onSide(x > stairs.x1 - 0.05 && x < stairs.x2 + 0.05, stairs.z1, stairs.z2)).forEach(([p, q], k) => shops.push(inner(`shop-split-${i}-${k}`, x, p, x, q))));
    across.slice(1).forEach((x, i) =>
      keep(across[i], x, ...onSide(half > stairs.z1 - 0.05 && half < stairs.z2 + 0.05, stairs.x1, stairs.x2)).forEach(([p, q], k) =>
        shops.push(inner(`shop-rear-${i}-${k}`, p, half, q, half, q - p > 1.6 ? [door((q - p) / 2)] : []))));
  }

  return { id: "mine", width, depth, storey: d.storey, columns, rooms, balconies, stairs, walls: { walled: walls, parking: core, shops } };
}

export const toConfig = (d: Draft): Pick<Config, "floors" | "ground" | "soil" | "quality" | "plan"> => ({
  floors: d.floors, ground: d.ground, soil: d.soil, quality: guessQuality(d), plan: build(d),
});

const KEY = "kapon-mine";

export function saveDraft(d: Draft) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {}
}

export function loadDraft(): Draft | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!saved) return null;
    const d: Draft = { ...newDraft(), ...saved };
    return problems(d).length ? null : d;
  } catch {
    return null;
  }
}

