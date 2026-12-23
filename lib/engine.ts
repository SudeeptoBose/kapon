import {
  BEAM_DEPTH, Config, Quality, SLAB, Wall, wallLength, wallsFor,
} from "./building";
import { DT, G, gaussian, groundMotion, random } from "./motion";

/**
 * Simplified structural calculation.
 *
 * Each floor is a rigid plate that can slide two ways and twist. Every column and brick wall is a
 * spring that cracks, yields, weakens and finally lets go, and the building's own weight pushes a
 * leaning storey further over. Walls, the roof railing, the stair head and the water tanks can also
 * be thrown down by the shaking of their own floor, which is strongest near the top. When a storey
 * goes, an energy balance decides which storeys the falling part crushes next. Rapier only animates
 * the fall afterwards.
 */
export const MATERIAL: Record<Quality, {
  label: string; fc: number; steel: number; ties: number; brick: number; loss: number; parapet: number;
  topple: number; head: number; tank: number; batch: number; splice: number; tough: number;
}> = {
  // fc: concrete strength in MPa. 14 is the usual brick-chip design strength and 10.6 the weak
  // concrete tested in 16WCEE paper 540. loss: drift at which a column can no longer hold weight,
  // from the medians in the NZSEE Bulletin review of brick-infilled frames.
  // The rest are judgement values.
  // parapet, topple, head, tank: floor shaking (in g) that throws down the roof railing, an undamaged
  // half-brick wall, the brick stair head and a full water tank. The railing value comes from
  // hand-checking a 125 mm free-standing wall with weak mortar and the building code's 2.5 times
  // amplification; the wall value sits between bare bending strength (about 0.2 g) and the tests of
  // tightly wedged walls (above 3 g).
  // batch: how much the concrete differs from floor to floor, since each floor is poured separately.
  // splice: steel left in the columns of the upper half, where builders usually cut bars.
  // tough: share of a column's full bending energy it can give before it snaps.
  weak: { label: "Weak", fc: 10.6, steel: 0.009, ties: 0.0012, brick: 0.14, loss: 0.0153, parapet: 0.3, topple: 0.45, head: 0.6, tank: 0.45, batch: 0.14, splice: 0.7, tough: 0.12 },
  typical: { label: "Typical", fc: 14, steel: 0.013, ties: 0.0022, brick: 0.2, loss: 0.0209, parapet: 0.45, topple: 0.75, head: 0.9, tank: 0.6, batch: 0.1, splice: 0.75, tough: 0.3 },
  strong: { label: "Strong", fc: 21, steel: 0.022, ties: 0.006, brick: 0.26, loss: 0.0332, parapet: 0.9, topple: 1.3, head: 1.5, tank: 0.9, batch: 0.05, splice: 0.85, tough: 0.8 },
};

const FY = 415;
/** Brick wall drifts: first cracks, clear damage, bricks falling (same NZSEE review). */
export const WALL_CRACK = 0.0012;
export const WALL_PEAK = 0.0035;
export const WALL_FALL = 0.0104;
/** A column keeps some grip on the weight above after its sideways strength has gone. */
const GRAVITY_RESERVE = 1.5;

interface Spring {
  k: number;
  yield: number;
  peak: number;
  peakAt: number;
  soften: number;
  end: number;
  residual: number;
  force: number;
  at: number;
  maxPos: number;
  maxNeg: number;
  zero: number;
  dead: boolean;
}

const spring = (k: number, fy: number, peak: number, peakAt: number, soften: number, end: number, residual: number): Spring => ({
  k, yield: fy, peak, peakAt, soften, end, residual, force: 0, at: 0, maxPos: fy / k, maxNeg: fy / k, zero: 0, dead: false,
});

function backbone(s: Spring, d: number) {
  const dy = s.yield / s.k;
  if (d <= dy) return s.k * d;
  if (d <= s.peakAt) return s.yield + ((s.peak - s.yield) * (d - dy)) / (s.peakAt - dy);
  if (d <= s.soften) return s.peak;
  if (d >= s.end) return s.peak * s.residual;
  return s.peak * (1 - ((1 - s.residual) * (d - s.soften)) / (s.end - s.soften));
}

/** Peak-oriented (modified Clough) hysteresis. */
function push(s: Spring, d: number) {
  if (s.dead) return 0;
  const step = d - s.at;
  if (step === 0) return s.force;
  const sign = step > 0 ? 1 : -1;
  const far = sign > 0 ? s.maxPos : s.maxNeg;
  const unload = s.k * Math.sqrt(s.yield / s.k / Math.max(s.maxPos, s.maxNeg));
  let f = s.force + unload * step;
  if (f * sign > 0) {
    if (s.force * sign <= 0) s.zero = s.at - s.force / unload;
    const reach = d * sign;
    let cap: number;
    if (reach >= far) {
      cap = backbone(s, reach);
      if (sign > 0) s.maxPos = reach;
      else s.maxNeg = reach;
    } else {
      const from = s.zero * sign;
      const span = Math.max(far - from, 1e-6);
      cap = (backbone(s, far) * Math.max(reach - from, 0)) / span;
    }
    if (f * sign > cap) f = cap * sign;
  }
  s.force = f;
  s.at = d;
  return f;
}

interface ColumnState { x: Spring; z: Spring; dx: number; dz: number; loss: number; worst: number; lost: boolean; share: number }
interface WallState { wall: Wall; s: Spring; along: "x" | "z"; dx: number; dz: number; fall: number; worst: number; fallen: boolean; h: number; topple: number; push: number }

export interface FailureEvent {
  t: number;
  kind: "wall" | "column" | "parapet" | "head" | "tank" | "collapse";
  storey: number;
  id: string;
  /** Thrown down by its own floor's shaking, not torn apart by the storey leaning. */
  thrown?: boolean;
}

/** What the jolt of the landing breaks in the part that came down. */
export interface Landing {
  walls: { storey: number; id: string }[];
  parapet: boolean;
  head: boolean;
  tank: boolean;
  /** 0 to 1: how badly each floor slab above the crushed storeys cracks. The last one is the roof. */
  slab: number[];
}

export interface Result {
  config: Config;
  period: number;
  events: FailureEvent[];
  collapse: { t: number; storey: number; order: number[] } | null;
  /** Crushed storeys in the order they go. */
  crushed: number[];
  landing: Landing | null;
  parapetFell: boolean;
  /** Strongest shaking of each floor in g, from the ground up to the roof. */
  shake: number[];
  /** Largest sideways push each storey's columns and walls had to carry, in newtons. */
  shear: number[];
  /** Peak sideways drift of each storey, as a share of its height. */
  drift: number[];
  walls: Wall[][];
  /** Only when recording. */
  frames?: Frames;
}

export interface Frames {
  dt: number;
  count: number;
  ground: Float32Array;
  /** [frame][floor 1..n][x, z, twist] */
  move: Float32Array;
  column: Float32Array;
  wall: Float32Array;
  wallOffset: number[];
  wallCount: number;
}

/** Column bending and shear strength, using the simplified JBDPA formulas that Bangladesh's own seismic manual builds on. */
function columnStrength(b: number, depth: number, axial: number, clear: number, m: { fc: number; steel: number; ties: number }) {
  const B = b * 1000, D = depth * 1000, d = D - 50;
  const N = Math.min(axial, 0.75 * B * D * m.fc);
  const tension = (m.steel * B * D) / 3;
  const moment = 0.8 * tension * FY * D + 0.5 * N * D * (1 - N / (B * D * m.fc));
  const bending = (2 * moment) / (clear * 1000);
  const ratio = Math.min(3, Math.max(1, (clear * 1000) / 2 / d));
  const pt = (100 * tension) / (B * D);
  const shear =
    ((0.053 * Math.pow(pt, 0.23) * (18 + m.fc)) / (ratio + 0.12) + 0.85 * Math.sqrt(m.ties * 275) + 0.1 * Math.min(N / (B * D), 8)) * B * 0.8 * D;
  return { strength: Math.min(bending, shear), brittle: shear < bending * 1.05, axial: N / (B * D * m.fc) };
}

function floorWeight(cfg: Config, storey: number) {
  // Weight lumped at the ceiling of `storey`, in newtons.
  const { width, depth, storey: height } = cfg.plan;
  const area = width * depth, clear = height - BEAM_DEPTH;
  const slab = SLAB * 24000 + 1400 + 1200;
  const roof = storey === cfg.floors - 1;
  const live = roof ? 1000 : 600;
  const walls = (s: number) =>
    wallsFor(cfg, s).reduce((sum, w) => {
      const open = w.openings.reduce((o, p) => o + p.width * (p.head - p.sill), 0);
      return sum + (wallLength(w) * clear - open) * w.thickness * 18000;
    }, 0);
  // Railing, stair head and tanks: 90 kN on the sample building, in step with its outline.
  const above = roof ? (90000 * (width + depth)) / 25.2 : walls(storey + 1) / 2;
  const columns = cfg.plan.columns.reduce((sum, c) => sum + c.bx * c.bz * height * 24000, 0);
  return area * (slab + live) + walls(storey) / 2 + above + columns;
}

/** Part of the fall's energy that reaches the next storey instead of being spent in the rubble. Judgement value. */
const PASSED_ON = 0.2;

/**
 * Which storeys go next. The falling part drops about 70% of a storey height, and the energy that
 * gets through is compared with what the next storey can absorb by bending its columns flat and
 * crushing its brick, less the damage it already has. After the energy balance used in progressive
 * collapse studies.
 */
function crushedBy(height: number, first: number, above: number[], absorb: number[], rand: () => number) {
  const list = [first];
  const goes = (load: number, s: number) =>
    PASSED_ON * load * 0.7 * height * (1 + 0.25 * (list.length - 1)) > absorb[s] * Math.exp(0.35 * gaussian(rand));
  for (let s = first - 1; s >= 0 && goes(above[s + 1], s); s--) list.push(s);
  for (let s = first + 1; s < above.length && goes(above[s], s); s++) list.push(s);
  return list;
}

export function* analyse(cfg: Config, record: boolean): Generator<void, Result> {
  const { floors: n, quality } = cfg;
  const { width, depth, storey: height, columns: plan } = cfg.plan;
  const clear = height - BEAM_DEPTH, middle = { x: width / 2, z: depth / 2 };
  const mat = MATERIAL[quality];
  const rand = random(cfg.seed * 104729 + 17);
  const spread = (beta: number) => Math.exp(beta * gaussian(rand));
  const builder = spread(0.12); // how this particular building differs from its class

  const weights = Array.from({ length: n }, (_, s) => floorWeight(cfg, s));
  const above = weights.map((_, s) => weights.slice(s).reduce((a, b) => a + b, 0));
  const mass = weights.map((w) => w / G);
  const inertia = mass.map((m) => (m * (width ** 2 + depth ** 2)) / 12);

  const columns: ColumnState[][] = [];
  const walls: WallState[][] = [];
  const damping: { x: number; z: number; r: number }[] = [];
  const stiffness: number[] = [];

  for (let s = 0; s < n; s++) {
    let kx = 0, kz = 0, kr = 0;
    const own = { fc: mat.fc * spread(mat.batch), steel: mat.steel * (s >= n / 2 ? mat.splice : 1), ties: mat.ties };
    const E = 0.75 * 4700 * Math.sqrt(own.fc) * 1e6;
    columns.push(
      plan.map((c) => {
        const axial = above[s] * c.share;
        const one = (b: number, d: number) => {
          const cap = columnStrength(b, d, axial, clear, own);
          const k = (12 * 0.4 * E * (b * d ** 3)) / 12 / clear ** 3;
          return { ...cap, k };
        };
        const alongX = one(c.bz, c.bx);
        const alongZ = one(c.bx, c.bz);
        const brittle = alongX.brittle || alongZ.brittle;
        // Heavily loaded and shear-weak columns let go sooner.
        const loss = GRAVITY_RESERVE * mat.loss * (brittle ? 0.75 : 1) * Math.max(0.6, 1.15 - 0.4 * alongX.axial) * spread(0.15) * height;
        const make = (o: { k: number; strength: number }) => {
          const fy = o.strength * builder * spread(0.1);
          const dy = fy / o.k;
          return spring(o.k, fy, fy * 1.05, dy * 1.6, Math.max((loss / GRAVITY_RESERVE) * 0.7, dy * 1.7), Math.max(loss, dy * 2), 0.25);
        };
        const x = make(alongX), z = make(alongZ);
        kx += x.k;
        kz += z.k;
        kr += x.k * (c.z - middle.z) ** 2 + z.k * (c.x - middle.x) ** 2;
        return { x, z, dx: c.x - middle.x, dz: c.z - middle.z, loss, worst: 0, lost: false, share: c.share };
      }),
    );
    damping.push({ x: kx, z: kz, r: kr });
    walls.push(
      wallsFor(cfg, s).map((wall) => {
        const length = wallLength(wall);
        const open = wall.openings.reduce((o, p) => o + p.width * (p.kind === "window" ? 0.8 : 1.1), 0);
        const solid = Math.max(0.05, 1 - (1.1 * open) / length);
        const strength = mat.brick * 1e6 * length * wall.thickness * solid * spread(0.2);
        const k = (strength * 0.7) / (WALL_CRACK * height);
        const sp = spring(k, strength * 0.7, strength, WALL_PEAK * height, WALL_PEAK * height * 1.2, WALL_FALL * height, 0.08);
        const along = Math.abs(wall.x2 - wall.x1) > Math.abs(wall.z2 - wall.z1) ? "x" : "z";
        if (along === "z") kz += k;
        return {
          wall, s: sp, along, dx: (wall.x1 + wall.x2) / 2 - middle.x, dz: (wall.z1 + wall.z2) / 2 - middle.z,
          fall: WALL_FALL * spread(0.35), worst: 0, fallen: false, h: height,
          // A thin wall tips more easily than a thick one, and openings leave less to hold it.
          topple: mat.topple * (wall.thickness > 0.2 ? 1.7 : 1) * (0.6 + 0.4 * solid) * spread(0.3) * G, push: 0,
        } as WallState;
      }),
    );
    stiffness.push(kz);
  }

  const period = firstPeriod(mass, stiffness);
  // Rayleigh damping: 5% of critical in the first swing and in the quicker one about five times as
  // fast, so that the whip of the upper floors is not damped away.
  const w1 = (2 * Math.PI) / period, w2 = 5 * w1;
  const beta = 0.1 / (w1 + w2), alpha = beta * w1 * w2;
  for (const d of damping) {
    d.x *= beta;
    d.z *= beta;
    d.r *= beta;
  }
  const motion = groundMotion(cfg.seed, cfg.pga, cfg.soil, cfg.quake);
  const roofItems = [
    { kind: "parapet" as const, at: mat.parapet * G * spread(0.3), fell: false },
    { kind: "tank" as const, at: mat.tank * G * spread(0.25), fell: false },
    { kind: "head" as const, at: mat.head * G * spread(0.3), fell: false },
  ];

  const stride = 5;
  const count = Math.floor(motion.steps / stride);
  const wallOffset: number[] = [];
  let wallCount = 0;
  for (const w of walls) {
    wallOffset.push(wallCount);
    wallCount += w.length;
  }
  const frames: Frames | undefined = record
    ? {
        dt: DT * stride, count, wallOffset, wallCount,
        ground: new Float32Array(count),
        move: new Float32Array(count * n * 3),
        column: new Float32Array(count * n * plan.length),
        wall: new Float32Array(count * wallCount),
      }
    : undefined;

  const ux = new Float64Array(n), uz = new Float64Array(n), ur = new Float64Array(n);
  const vx = new Float64Array(n), vz = new Float64Array(n), vr = new Float64Array(n);
  const sx = new Float64Array(n + 1), sz = new Float64Array(n + 1), sr = new Float64Array(n + 1);
  const drift = new Array(n).fill(0);
  const events: FailureEvent[] = [];
  // Shaking felt by each floor, ground first, smoothed over the few hundredths of a second a wall needs to respond.
  const feltX = new Float64Array(n + 1), feltZ = new Float64Array(n + 1);
  const shake = new Array(n + 1).fill(0), shear = new Array(n).fill(0);
  let collapse: Result["collapse"] = null;

  for (let i = 0; i < motion.steps && !collapse; i++) {
    const t = i * DT;
    for (let s = 0; s < n; s++) {
      const px = s ? ux[s - 1] : 0, pz = s ? uz[s - 1] : 0, pr = s ? ur[s - 1] : 0;
      const qx = s ? vx[s - 1] : 0, qz = s ? vz[s - 1] : 0, qr = s ? vr[s - 1] : 0;
      const dx = ux[s] - px, dz = uz[s] - pz, dr = ur[s] - pr;
      let fx = damping[s].x * (vx[s] - qx), fz = damping[s].z * (vz[s] - qz), fr = damping[s].r * (vr[s] - qr);
      let lostShare = 0;
      for (let c = 0; c < columns[s].length; c++) {
        const col = columns[s][c];
        if (col.lost) {
          lostShare += col.share;
          continue;
        }
        const cx = dx + dr * col.dz, cz = dz - dr * col.dx;
        const a = push(col.x, cx), b = push(col.z, cz);
        fx += a;
        fz += b;
        fr += a * col.dz - b * col.dx;
        const reach = Math.hypot(cx, cz);
        if (reach > col.worst) {
          col.worst = reach;
          if (reach > drift[s] * height) drift[s] = reach / height;
          if (reach > col.loss) {
            col.lost = true;
            col.x.dead = col.z.dead = true;
            events.push({ t, kind: "column", storey: s, id: String(c) });
          }
        }
      }
      for (const w of walls[s]) {
        if (w.fallen) continue;
        const d = w.along === "x" ? dx + dr * w.dz : dz - dr * w.dx;
        const f = push(w.s, d);
        if (w.along === "x") {
          fx += f;
          fr += f * w.dz;
        } else {
          fz += f;
          fr -= f * w.dx;
        }
        const ratio = Math.abs(d) / w.h;
        if (ratio > w.worst) {
          w.worst = ratio;
          if (ratio > w.fall) {
            w.fallen = true;
            w.s.dead = true;
            events.push({ t, kind: "wall", storey: s, id: w.wall.id });
            continue;
          }
        }
        // Shaken face-on by its floor and ceiling. A wall already cracked by leaning has less left.
        const face = w.along === "x" ? Math.abs(feltZ[s] + feltZ[s + 1]) / 2 : Math.abs(feltX[s] + feltX[s + 1]) / 2;
        const left = w.topple * (1 - 0.6 * Math.min(1, w.worst / w.fall));
        w.push = Math.max(w.push, face / left);
        if (face > left) {
          w.fallen = true;
          w.s.dead = true;
          events.push({ t, kind: "wall", storey: s, id: w.wall.id, thrown: true });
        }
      }
      shear[s] = Math.max(shear[s], Math.hypot(fx, fz));
      // The weight above leans the storey further over.
      fx -= (above[s] / height) * dx;
      fz -= (above[s] / height) * dz;
      sx[s] = fx;
      sz[s] = fz;
      sr[s] = fr;
      if (lostShare > 0.5 || Math.hypot(dx, dz) > 0.08 * height) {
        const order = plan.map((c) => c.id).sort((a, b) => columns[s][b].worst / columns[s][b].loss - columns[s][a].worst / columns[s][a].loss);
        collapse = { t, storey: s, order };
        events.push({ t, kind: "collapse", storey: s, id: "storey" });
        break;
      }
    }
    if (!collapse) {
      const ease = DT / 0.02;
      const feel = (f: number, ax: number, az: number) => {
        feltX[f] += (ax - feltX[f]) * ease;
        feltZ[f] += (az - feltZ[f]) * ease;
        shake[f] = Math.max(shake[f], Math.hypot(feltX[f], feltZ[f]) / G);
      };
      feel(0, motion.x[i], motion.z[i]);
      for (let s = 0; s < n; s++) {
        const ax = (sx[s + 1] - sx[s]) / mass[s], az = (sz[s + 1] - sz[s]) / mass[s], ar = (sr[s + 1] - sr[s]) / inertia[s];
        feel(s + 1, ax, az);
        vx[s] += (ax - motion.x[i] - alpha * vx[s]) * DT;
        vz[s] += (az - motion.z[i] - alpha * vz[s]) * DT;
        vr[s] += (ar - alpha * vr[s]) * DT;
        ux[s] += vx[s] * DT;
        uz[s] += vz[s] * DT;
        ur[s] += vr[s] * DT;
      }
      for (const item of roofItems)
        if (!item.fell && Math.hypot(feltX[n], feltZ[n]) > item.at) {
          item.fell = true;
          events.push({ t, kind: item.kind, storey: n, id: item.kind });
        }
    }
    if (frames && i % stride === 0) {
      const f = i / stride;
      if (f < count) {
        frames.ground[f] = motion.z[i] / G;
        for (let s = 0; s < n; s++) {
          const m = (f * n + s) * 3;
          frames.move[m] = ux[s];
          frames.move[m + 1] = uz[s];
          frames.move[m + 2] = ur[s];
          columns[s].forEach((c, k) => (frames.column[(f * n + s) * plan.length + k] = Math.min(1, c.worst / c.loss)));
          walls[s].forEach((w, k) => (frames.wall[f * wallCount + wallOffset[s] + k] = w.fallen ? 1 : Math.min(0.99, Math.max(w.worst / w.fall, w.push))));
        }
      }
    }
    if (i % 250 === 0) yield;
  }
  if (frames && collapse) {
    // Keep the seismogram for the whole quake, but stop the building where it gave way.
    const last = Math.floor(collapse.t / frames.dt);
    for (let f = last; f < count; f++) frames.ground[f] = motion.z[f * stride] / G;
    frames.count = Math.max(1, last);
  }

  let crushed: number[] = [], landing: Landing | null = null;
  if (collapse) {
    const absorb = columns.map((list, s) => {
      let bend = 0, press = 0;
      for (const c of list) {
        const worn = 1 - 0.6 * Math.min(1, c.worst / c.loss);
        bend += 2 * Math.PI * ((c.x.yield + c.z.yield) / 2) * (clear / 2) * mat.tough * worn;
      }
      for (const w of walls[s]) if (!w.fallen) press += wallLength(w.wall) * w.wall.thickness * 3e6 * 0.02;
      return bend + press;
    });
    crushed = crushedBy(height, collapse.storey, above, absorb, rand);
    const fell = new Set(crushed);
    // The part that came down stops within about half a metre of rubble. The jolt fades floor by floor.
    const jolt = ((0.7 * height * 0.6) / 0.5) * spread(0.25) * (1 + 0.2 * (crushed.length - 1));
    const lowest = Math.max(...crushed) + 1;
    const at = (floor: number) => jolt * 0.85 ** Math.max(0, floor - lowest);
    landing = {
      walls: walls.flatMap((list, s) => (fell.has(s) || s < lowest ? [] : list.filter((w) =>
        !w.fallen && at(s) * 0.22 * G > w.topple * (1 - 0.6 * Math.min(1, w.worst / w.fall))).map((w) => ({ storey: s, id: w.wall.id })))),
      parapet: at(n) * 0.4 * G > roofItems[0].at, tank: at(n) * 0.4 * G > roofItems[1].at, head: at(n) * 0.4 * G > roofItems[2].at,
      slab: Array.from({ length: n + 1 }, (_, f) => (f < lowest ? 0 : Math.min(1, at(f) / (quality === "strong" ? 6 : quality === "typical" ? 3.6 : 2.8)))),
    };
  }

  return {
    config: cfg, period, events, collapse, parapetFell: roofItems[0].fell, drift, frames, crushed, landing, shake, shear,
    walls: walls.map((w) => w.map((x) => x.wall)),
  };
}

function firstPeriod(mass: number[], k: number[]) {
  // Rayleigh's method: load each floor sideways with its own weight.
  let deflection = 0, top = 0, bottom = 0;
  mass.forEach((_, s) => {
    deflection += (mass.slice(s).reduce((a, b) => a + b, 0) * G) / k[s];
    top += mass[s] * deflection ** 2;
    bottom += mass[s] * G * deflection;
  });
  return 2 * Math.PI * Math.sqrt(top / bottom);
}

export function run(cfg: Config, record = false): Result {
  const it = analyse(cfg, record);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}
