/**
 * The made-up "typical Dhaka" apartment building.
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
}

export const WIDTH = 14.4;
export const DEPTH = 10.8;
export const STOREY = 3.05;
export const BEAM_DEPTH = 0.45;
export const SLAB = 0.14;
export const CENTRE = { x: WIDTH / 2, z: DEPTH / 2 };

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

const side = (x: number) => (x < 1 ? "left" : x > WIDTH - 1 ? "right" : x < CENTRE.x ? "centre-left" : "centre-right");
const row = (z: number) => (z < 1 ? "front" : z > DEPTH - 1 ? "back" : z > 7 ? "stair" : "middle");

export const COLUMNS: Column[] = (() => {
  const points: [number, number][] = [];
  for (const z of [0, 5.4, 10.8]) for (const x of [0, 4.8, 9.6, 14.4]) points.push([x, z]);
  points.push([4.8, 8.1], [9.6, 8.1]);
  // Tributary area, sampled: every patch of floor goes to its nearest column.
  const areas = points.map(() => 0);
  let total = 0;
  for (let x = 0.1; x < WIDTH; x += 0.2)
    for (let z = 0.1; z < DEPTH; z += 0.2) {
      let best = 0;
      let bestDistance = Infinity;
      points.forEach(([px, pz], i) => {
        const d = (px - x) ** 2 + (pz - z) ** 2;
        if (d < bestDistance) {
          bestDistance = d;
          best = i;
        }
      });
      areas[best]++;
      total++;
    }
  return points.map(([x, z], id) => {
    const inner = x > 1 && x < WIDTH - 1 && z > 1 && z < DEPTH - 1;
    const [bx, bz] = inner ? [0.3, 0.45] : [0.25, 0.375];
    return { id, x, z, bx, bz, share: areas[id] / total, place: `${row(z)} ${side(x)}` };
  });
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

const win = (at: number, width = 1.5): Opening => ({ at, width, sill: 0.85, head: 2.15, kind: "window" });
const vent = (at: number): Opening => ({ at, width: 0.6, sill: 1.55, head: 2.15, kind: "window" });
const door = (at: number, width = 0.9): Opening => ({ at, width, sill: 0, head: 2.1, kind: "door" });

const ext = (id: string, x1: number, z1: number, x2: number, z2: number, openings: Opening[] = []): Wall => ({
  id, x1, z1, x2, z2, openings, thickness: 0.25, exterior: true,
});
const inner = (id: string, x1: number, z1: number, x2: number, z2: number, openings: Opening[] = []): Wall => ({
  id, x1, z1, x2, z2, openings, thickness: 0.125, exterior: false,
});

/** Walls around the stair and lift, the same on every level. */
const CORE: Wall[] = [
  ext("core-back", 4.8, 10.8, 9.6, 10.8, [win(1.2, 1.2)]),
  inner("core-left", 4.8, 8.1, 4.8, 10.8),
  inner("core-right", 9.6, 8.1, 9.6, 10.8),
  inner("core-front", 4.8, 8.1, 9.6, 8.1, [door(1.3, 1), door(3.6, 0.9)]),
];

export const FLAT_WALLS: Wall[] = [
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

const shutter = (length: number): Opening => ({ at: length / 2, width: length - 0.7, sill: 0, head: 2.35, kind: "shutter" });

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

export function wallsFor(ground: Ground, storey: number): Wall[] {
  if (storey > 0 || ground === "walled") return FLAT_WALLS;
  return ground === "parking" ? PARKING_WALLS : SHOP_WALLS;
}

export const wallLength = (w: Wall) => Math.hypot(w.x2 - w.x1, w.z2 - w.z1);

export interface Room {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  walls: string[];
  /** Extra hazards that the structural run does not see. */
  hazard: number;
}

export const ROOMS: Room[] = [
  { id: "bed1", x1: 0, z1: 0, x2: 4.8, z2: 4.2, walls: ["front-bed1", "left-bed1", "bed1-living", "bed1-baths"], hazard: 0.1 },
  { id: "living", x1: 4.8, z1: 0, x2: 9.6, z2: 4.2, walls: ["front-living", "bed1-living", "living-bed2"], hazard: 0.08 },
  { id: "bed2", x1: 9.6, z1: 0, x2: 14.4, z2: 4.2, walls: ["front-bed2", "right-bed2", "living-bed2", "bed2-back"], hazard: 0.1 },
  { id: "bath1", x1: 0, z1: 4.2, x2: 2.4, z2: 7, walls: ["left-bath", "bed1-baths", "bath-bath", "baths-bed3"], hazard: 0.08 },
  { id: "bath2", x1: 2.4, z1: 4.2, x2: 4.8, z2: 7, walls: ["bed1-baths", "bath-bath", "bath-dining", "baths-bed3"], hazard: 0.08 },
  { id: "dining", x1: 4.8, z1: 4.2, x2: 9.6, z2: 8.1, walls: ["bath-dining", "bed3-dining", "store-dining", "kitchen-dining", "core-front"], hazard: 0 },
  { id: "store", x1: 9.6, z1: 4.2, x2: 12, z2: 7.4, walls: ["store-dining", "store-bath", "bed2-back", "kitchen-store"], hazard: 0.14 },
  { id: "bath3", x1: 12, z1: 4.2, x2: 14.4, z2: 7.4, walls: ["right-bath", "store-bath", "bed2-back", "kitchen-store"], hazard: 0.08 },
  { id: "bed3", x1: 0, z1: 7, x2: 4.8, z2: 10.8, walls: ["left-bed3", "back-bed3", "baths-bed3", "core-left", "bed3-dining"], hazard: 0.1 },
  { id: "kitchen", x1: 9.6, z1: 7.4, x2: 14.4, z2: 10.8, walls: ["back-kitchen", "right-kitchen", "kitchen-store", "core-right"], hazard: 0.2 },
  { id: "stairs", x1: 4.8, z1: 8.1, x2: 9.6, z2: 10.8, walls: ["core-back", "core-left", "core-right", "core-front"], hazard: 0.4 },
];

export const BALCONIES = [
  { x1: 5.2, x2: 9.2, z1: -1.2, z2: 0 },
  { x1: 11.6, x2: 14.2, z1: -1.2, z2: 0 },
];
