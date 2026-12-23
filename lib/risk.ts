import { Config, Quality, Room, RoomKind } from "./building";
import { analyse, run } from "./engine";

export const RUNS = 20;
export const QUALITIES: Quality[] = ["weak", "typical", "strong"];

export interface Ensemble {
  done: number;
  total: number;
  /** Collapses out of RUNS for each construction quality. */
  collapses: Record<Quality, number | null>;
  /** For the chosen quality: how often each storey was crushed. */
  crushed: number[];
  /** How often each storey was the first to go. */
  first: number[];
  wall: Record<string, number>[];
  parapet: number;
  /** How often each column was the most strained one on the weakest storey. */
  column: number[];
  ready: boolean;
}

/** Repeats the calculation with different quakes and slightly different buildings, a slice at a time. */
export function* ensemble(cfg: Config): Generator<Ensemble, Ensemble> {
  const out: Ensemble = {
    done: 0, total: RUNS * 3, collapses: { weak: null, typical: null, strong: null },
    crushed: Array(cfg.floors).fill(0), first: Array(cfg.floors).fill(0),
    wall: Array.from({ length: cfg.floors }, () => ({})), parapet: 0,
    column: cfg.plan.columns.map(() => 0), ready: false,
  };
  const order = [cfg.quality, ...QUALITIES.filter((q) => q !== cfg.quality)];
  for (const quality of order) {
    let collapses = 0;
    for (let i = 0; i < RUNS; i++) {
      const it = analyse({ ...cfg, quality, seed: 1000 + i }, false);
      let step = it.next();
      while (!step.done) {
        yield out;
        step = it.next();
      }
      const r = step.value;
      if (r.collapse) collapses++;
      if (quality === cfg.quality) {
        r.crushed.forEach((s) => (out.crushed[s] += 1 / RUNS));
        if (r.collapse) {
          out.first[r.collapse.storey] += 1 / RUNS;
          out.column[r.collapse.order[0]]++;
        }
        for (const e of r.events)
          if (e.kind === "wall") out.wall[e.storey][e.id] = (out.wall[e.storey][e.id] ?? 0) + 1 / RUNS;
        if (r.parapetFell) out.parapet += 1 / RUNS;
      }
      out.done++;
    }
    out.collapses[quality] = collapses;
    if (quality === cfg.quality) out.ready = true;
  }
  return out;
}

/** Dangers the structural run does not see: glass, gas, tiles, shelves, stairs. Judgement values. */
const HAZARD: Record<RoomKind, number> = { bed: 0.1, living: 0.08, dining: 0, kitchen: 0.2, bath: 0.08, store: 0.14, stairs: 0.4, other: 0.08 };

export type Band = "lower" | "medium" | "higher";
export const band = (score: number): Band => (score < 0.18 ? "lower" : score < 0.45 ? "medium" : "higher");

export interface RoomRisk {
  room: Room;
  score: number;
  band: Band;
  spot: { x: number; z: number };
}

const union = (...p: number[]) => 1 - p.reduce((a, b) => a * (1 - Math.min(1, b)), 1);

/**
 * Turns the repeated runs into a comparison between rooms. The weights here are judgement calls,
 * not measured casualty data, so the result is only good for ranking rooms against each other.
 */
export function roomRisks(cfg: Config, e: Ensemble, storey: number): RoomRisk[] {
  const crushed = e.crushed[storey] ?? 0;
  // Riding a collapse down from above is dangerous too, though less often deadly than being under it.
  const below = e.first.slice(0, storey).reduce((a, b) => a + b, 0);
  const structure = union(crushed * 0.9, Math.max(0, below - crushed) * 0.45);
  const shake = Math.min(1, cfg.pga / 0.25);
  const outside = new Set(cfg.plan.walls.walled.filter((w) => w.exterior).map((w) => w.id));
  return cfg.plan.rooms.map((room) => {
    const falls = room.walls.map((id) => ({ id, p: e.wall[storey]?.[id] ?? 0 }));
    const walls = falls.reduce((sum, f) => sum + f.p * (outside.has(f.id) ? 1.1 : 0.9), 0) / room.walls.length;
    const score = union(structure, walls * 0.7, HAZARD[room.kind] * shake * 1.4);
    return { room, score, band: band(score), spot: calmSpot(cfg.plan, room, falls) };
  }).sort((a, b) => a.score - b.score);
}

/** The point in a room furthest from outside walls and from the bricks most likely to fall. */
function calmSpot(plan: { width: number; depth: number }, room: Room, falls: { id: string; p: number }[]) {
  const p = new Map(falls.map((f) => [f.id, f.p]));
  const sides: [number, "x" | "z", string][] = [
    [room.x1, "x", "x1"], [room.x2, "x", "x2"], [room.z1, "z", "z1"], [room.z2, "z", "z2"],
  ];
  const outside = (axis: string, v: number) => v < 0.01 || v > (axis === "x" ? plan.width : plan.depth) - 0.01;
  const worst = Math.max(...p.values(), 0);
  let best = { x: (room.x1 + room.x2) / 2, z: (room.z1 + room.z2) / 2 };
  let bestScore = -Infinity;
  for (let x = room.x1 + 0.6; x <= room.x2 - 0.55; x += 0.2)
    for (let z = room.z1 + 0.6; z <= room.z2 - 0.55; z += 0.2) {
      let danger = 0;
      for (const [v, axis] of sides) {
        const d = Math.abs((axis === "x" ? x : z) - v);
        danger += (outside(axis, v) ? 2.2 : 0.7 + worst * 0.4) / d;
      }
      if (-danger > bestScore) {
        bestScore = -danger;
        best = { x, z };
      }
    }
  return best;
}

export { run };
