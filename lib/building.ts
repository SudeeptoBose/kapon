/**
 * What a building is made of, and the made-up "typical Dhaka" apartment building used as the sample.
 * lib/plan.ts turns a visitor's own answers into the same `Plan` shape.
 *
 * Plan area (about 155 m²), 14 columns, 21 m overall height and the 415 MPa steel follow the
 * six-storey building on the edge of Dhaka studied in Shariar (BRI/IISEE, 2024-25). The room
 * layout and column sizes are illustrative, not a survey of a real building.
 *
 * Axes: x runs along the road, z runs back from the road, y is up. Units are metres.
 */
export type Quality = "weak" | "typical" | "strong";
export type Ground = "parking" | "shops" | "walled";
export type Soil = "firm" | "filled";
export type Quake = "near" | "fault" | "far";

export interface Config {
  floors: number;
  quality: Quality;
  ground: Ground;
  soil: Soil;
  quake: Quake;
  pga: number;
  seed: number;
  plan: Plan;
}

const WIDTH = 14.4;
const DEPTH = 10.8;
export const BEAM_DEPTH = 0.45;
export const SLAB = 0.14;

export interface Rect { x1: number; z1: number; x2: number; z2: number }

export interface Plan {
  /** "sample", or "mine" for a visitor's own building. */
  id: string;
  width: number;
  depth: number;
  /** Floor to floor height. */
  storey: number;
  columns: Column[];
  /** Walls of a storey with flats, and of the two other kinds of ground floor. */
  walls: Record<Ground, Wall[]>;
  rooms: Room[];
  balconies: Rect[];
  stairs: Rect;
}

export interface Column {
  id: number;
  x: number;
  z: number;
  bx: number;
  bz: number;
  /** Share of a floor's weight this column carries. */
  share: number;
  place: string;
}

/** Gives every column its share of the floor and a name for where it stands. */
export function placeColumns(points: { x: number; z: number; bx: number; bz: number }[], width: number, depth: number, stairs: Rect): Column[] {
  // Tributary area, sampled: every patch of floor goes to its nearest column.
  const areas = points.map(() => 0);
  let total = 0;
  for (let x = 0.1; x < width; x += 0.2)
    for (let z = 0.1; z < depth; z += 0.2) {
      let best = 0;
      let bestDistance = Infinity;
      points.forEach((p, i) => {
        const d = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d < bestDistance) {
          bestDistance = d;
          best = i;
        }
      });
      areas[best]++;
      total++;
    }
  // Named as seen from the road, where x grows to the left.
  const side = (x: number) => (x < 1 ? "right" : x > width - 1 ? "left" : x < width / 2 ? "centre-right" : "centre-left");
  const nearStairs = (x: number, z: number) => x > stairs.x1 - 0.3 && x < stairs.x2 + 0.3 && z > stairs.z1 - 0.3 && z < stairs.z2 + 0.3;
  const row = (x: number, z: number) => (z < 1 ? "front" : z > depth - 1 ? "back" : nearStairs(x, z) ? "stair" : "middle");
  return points.map((p, id) => ({ ...p, id, share: areas[id] / total, place: `${row(p.x, p.z)} ${side(p.x)}` }));
}

const STAIRS: Rect = { x1: 4.8, z1: 8.1, x2: 9.6, z2: 10.8 };

const COLUMNS = (() => {
  const points: [number, number][] = [];
  for (const z of [0, 5.4, 10.8]) for (const x of [0, 4.8, 9.6, 14.4]) points.push([x, z]);
  points.push([4.8, 8.1], [9.6, 8.1]);
  return placeColumns(points.map(([x, z]) => {
    const inner = x > 1 && x < WIDTH - 1 && z > 1 && z < DEPTH - 1;
    return { x, z, bx: inner ? 0.3 : 0.25, bz: inner ? 0.45 : 0.375 };
  }), WIDTH, DEPTH, STAIRS);
})();

export interface Opening {
  /** Distance of the opening's centre from the wall's start. */
  at: number;
  width: number;
  sill: number;
  head: number;
  kind: "window" | "door" | "shutter";
}

export interface Wall {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  thickness: number;
  exterior: boolean;
  openings: Opening[];
}

export const win = (at: number, width = 1.5): Opening => ({ at, width, sill: 0.85, head: 2.15, kind: "window" });
export const vent = (at: number): Opening => ({ at, width: 0.6, sill: 1.55, head: 2.15, kind: "window" });
export const door = (at: number, width = 0.9): Opening => ({ at, width, sill: 0, head: 2.1, kind: "door" });

export const ext = (id: string, x1: number, z1: number, x2: number, z2: number, openings: Opening[] = []): Wall => ({
  id, x1, z1, x2, z2, openings, thickness: 0.25, exterior: true,
});
export const inner = (id: string, x1: number, z1: number, x2: number, z2: number, openings: Opening[] = []): Wall => ({
  id, x1, z1, x2, z2, openings, thickness: 0.125, exterior: false,
});

/** Walls around the stair and lift, the same on every level. */
const CORE: Wall[] = [
  ext("core-back", 4.8, 10.8, 9.6, 10.8, [win(1.2, 1.2)]),
  inner("core-left", 4.8, 8.1, 4.8, 10.8),
  inner("core-right", 9.6, 8.1, 9.6, 10.8),
  inner("core-front", 4.8, 8.1, 9.6, 8.1, [door(1.3, 1), door(3.6, 0.9)]),
];

const FLAT_WALLS: Wall[] = [
  ext("front-bed1", 0, 0, 4.8, 0, [win(2.4, 1.8)]),
  ext("front-living", 4.8, 0, 9.6, 0, [door(1.6, 1.8), win(3.7, 1.2)]),
  ext("front-bed2", 9.6, 0, 14.4, 0, [win(1.3, 1.2), door(3.3, 0.9)]),
  ext("left-bed1", 0, 0, 0, 4.2, [win(2.1)]),
  ext("left-bath", 0, 4.2, 0, 7, [vent(1.9)]),
  ext("left-bed3", 0, 7, 0, 10.8, [win(1.9)]),
  ext("back-bed3", 0, 10.8, 4.8, 10.8, [win(2.4)]),
  ext("back-kitchen", 9.6, 10.8, 14.4, 10.8, [win(2.4, 1.2)]),
  ext("right-bed2", 14.4, 0, 14.4, 4.2, [win(2.1)]),
  ext("right-bath", 14.4, 4.2, 14.4, 7.4, [vent(2.1)]),
  ext("right-kitchen", 14.4, 7.4, 14.4, 10.8, [vent(1.7)]),
  inner("bed1-living", 4.8, 0, 4.8, 4.2, [door(3.4)]),
  inner("bed1-baths", 0, 4.2, 4.8, 4.2, [door(1.2, 0.75)]),
  inner("bath-bath", 2.4, 4.2, 2.4, 7),
  inner("bath-dining", 4.8, 4.2, 4.8, 7, [door(2.1, 0.75)]),
  inner("baths-bed3", 0, 7, 4.8, 7),
  inner("bed3-dining", 4.8, 7, 4.8, 8.1, [door(0.55, 0.85)]),
  inner("living-bed2", 9.6, 0, 9.6, 4.2, [door(3.4)]),
  inner("bed2-back", 9.6, 4.2, 14.4, 4.2, [door(3.6, 0.75)]),
  inner("store-bath", 12, 4.2, 12, 7.4),
  inner("store-dining", 9.6, 4.2, 9.6, 7.4, [door(2.3, 0.75)]),
  inner("kitchen-store", 9.6, 7.4, 14.4, 7.4),
  inner("kitchen-dining", 9.6, 7.4, 9.6, 8.1, []),
  ...CORE,
];

const PARKING_WALLS: Wall[] = [
  ext("guard-back", 0, 10.8, 2.6, 10.8, [vent(1.3)]),
  inner("guard-front", 0, 8.4, 2.6, 8.4, [door(1.9)]),
  inner("guard-side", 2.6, 8.4, 2.6, 10.8),
  ...CORE,
];

export const shutter = (length: number): Opening => ({ at: length / 2, width: length - 0.7, sill: 0, head: 2.35, kind: "shutter" });

const SHOP_WALLS: Wall[] = [
  ext("shop-front-1", 0, 0, 4.8, 0, [shutter(4.8)]),
  ext("shop-front-2", 4.8, 0, 9.6, 0, [shutter(4.8)]),
  ext("shop-front-3", 9.6, 0, 14.4, 0, [shutter(4.8)]),
  ext("shop-left", 0, 0, 0, 10.8),
  ext("shop-right", 14.4, 0, 14.4, 10.8),
  ext("shop-back-1", 0, 10.8, 4.8, 10.8, [vent(2.4)]),
  ext("shop-back-3", 9.6, 10.8, 14.4, 10.8, [vent(2.4)]),
  inner("shop-split-1", 4.8, 0, 4.8, 5.4),
  inner("shop-split-2", 9.6, 0, 9.6, 5.4),
  inner("shop-rear-1", 0, 5.4, 4.8, 5.4, [door(2.4)]),
  inner("shop-rear-3", 9.6, 5.4, 14.4, 5.4, [door(2.4)]),
  ...CORE,
];

export const wallsFor = (cfg: Config, storey: number): Wall[] => cfg.plan.walls[storey > 0 ? "walled" : cfg.ground];

export const wallLength = (w: Wall) => Math.hypot(w.x2 - w.x1, w.z2 - w.z1);

export type RoomKind = "bed" | "living" | "dining" | "kitchen" | "bath" | "store" | "stairs" | "other";

export interface Room extends Rect {
  id: string;
  kind: RoomKind;
  /** Bedroom 1, 2, 3; 0 when there is only one of its kind. */
  number: number;
  walls: string[];
}

const room = (id: string, kind: RoomKind, number: number, x1: number, z1: number, x2: number, z2: number, walls: string[]): Room => ({ id, kind, number, x1, z1, x2, z2, walls });

const ROOMS: Room[] = [
  room("bed1", "bed", 1, 0, 0, 4.8, 4.2, ["front-bed1", "left-bed1", "bed1-living", "bed1-baths"]),
  room("living", "living", 0, 4.8, 0, 9.6, 4.2, ["front-living", "bed1-living", "living-bed2"]),
  room("bed2", "bed", 2, 9.6, 0, 14.4, 4.2, ["front-bed2", "right-bed2", "living-bed2", "bed2-back"]),
  room("bath1", "bath", 1, 0, 4.2, 2.4, 7, ["left-bath", "bed1-baths", "bath-bath", "baths-bed3"]),
  room("bath2", "bath", 2, 2.4, 4.2, 4.8, 7, ["bed1-baths", "bath-bath", "bath-dining", "baths-bed3"]),
  room("dining", "dining", 0, 4.8, 4.2, 9.6, 8.1, ["bath-dining", "bed3-dining", "store-dining", "kitchen-dining", "core-front"]),
  room("store", "store", 0, 9.6, 4.2, 12, 7.4, ["store-dining", "store-bath", "bed2-back", "kitchen-store"]),
  room("bath3", "bath", 3, 12, 4.2, 14.4, 7.4, ["right-bath", "store-bath", "bed2-back", "kitchen-store"]),
  room("bed3", "bed", 3, 0, 7, 4.8, 10.8, ["left-bed3", "back-bed3", "baths-bed3", "core-left", "bed3-dining"]),
  room("kitchen", "kitchen", 0, 9.6, 7.4, 14.4, 10.8, ["back-kitchen", "right-kitchen", "kitchen-store", "core-right"]),
  room("stairs", "stairs", 0, 4.8, 8.1, 9.6, 10.8, ["core-back", "core-left", "core-right", "core-front"]),
];

export const SAMPLE: Plan = {
  id: "sample", width: WIDTH, depth: DEPTH, storey: 3.05, columns: COLUMNS,
  walls: { walled: FLAT_WALLS, parking: PARKING_WALLS, shops: SHOP_WALLS },
  rooms: ROOMS, stairs: STAIRS,
  balconies: [{ x1: 5.2, x2: 9.2, z1: -1.2, z2: 0 }, { x1: 11.6, x2: 14.2, z1: -1.2, z2: 0 }],
};
