import type { Quake, Soil } from "./building";

/** Small seeded random generator (mulberry32), so every run can be repeated. */
export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(rand: () => number) {
  return Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
}

export const DT = 0.004;
export const G = 9.81;

/** Filled land shakes harder: ratio of the building-code soil factors for soft and medium soil (1.35 / 1.15). */
export const SOIL_GAIN = { firm: 1, filled: 1.35 / 1.15 } as const;

/**
 * Three kinds of earthquake that can reach Dhaka. They differ in how long they last and how fast
 * the ground moves back and forth, which decides which part of a building suffers.
 *
 * near: a moderate shallow quake close by, like 21 November 2025. Short and rapid.
 * fault: a magnitude 7 on a fault near the city. Longer, with one big slow push (the pulse).
 * far: a magnitude 8 or more on the plate boundary. Long and slow, because rapid shaking dies out
 *   with distance and deep soft ground favours slow waves (about 1.1 s was measured in Dhaka).
 *
 * The numbers are our own round values for each kind, not records of real quakes.
 * w: main shaking frequency on firm soil (rad/s). z: how spread out the frequencies are.
 * cut: slowest shaking kept (Hz).
 */
export const QUAKES: Record<Quake, { length: number; rise: number; hold: number; fade: number; w: number; z: number; cut: number; pulse: number; pulsePeriod: number }> = {
  near: { length: 16, rise: 1.5, hold: 4, fade: 0.6, w: 25, z: 0.5, cut: 0.6, pulse: 0, pulsePeriod: 1 },
  fault: { length: 28, rise: 4, hold: 12, fade: 0.35, w: 16, z: 0.6, cut: 0.2, pulse: 0.35, pulsePeriod: 2.2 },
  far: { length: 50, rise: 9, hold: 28, fade: 0.16, w: 10, z: 0.6, cut: 0.12, pulse: 0, pulsePeriod: 1 },
};

/**
 * Artificial ground shaking: random noise passed through a Kanai-Tajimi soil filter, given a
 * build-up and fade-out, then scaled to the chosen peak acceleration.
 */
export function groundMotion(seed: number, pga: number, soil: Soil, quake: Quake) {
  const q = QUAKES[quake];
  const steps = Math.round(q.length / DT);
  const make = (offset: number, peak: number) => {
    const rand = random(seed * 7919 + offset);
    const w = q.w * (soil === "firm" ? 1 : 0.55);
    const z = q.z * (soil === "firm" ? 1 : 0.75);
    const out = new Float32Array(steps);
    let x = 0, v = 0, low = 0, low2 = 0, max = 0;
    const hp = 2 * Math.PI * q.cut * DT;
    for (let i = 0; i < steps; i++) {
      const t = i * DT;
      const envelope = t < q.rise ? (t / q.rise) ** 2 : t < q.hold ? 1 : Math.exp(-q.fade * (t - q.hold));
      const noise = gaussian(rand) * envelope;
      v += (-2 * z * w * v - w * w * x - noise) * DT;
      x += v * DT;
      let a = 2 * z * w * v + w * w * x;
      low += (a - low) * hp;
      a -= low;
      low2 += (a - low2) * hp;
      a -= low2;
      out[i] = a;
      max = Math.max(max, Math.abs(a));
    }
    if (q.pulse) {
      // One push and return, strongest across the fault.
      const from = q.rise + rand() * 2, size = q.pulse * max * (offset === 2 ? 1 : 0.4);
      for (let i = 0; i < steps; i++) {
        const p = (i * DT - from) / q.pulsePeriod;
        if (p > 0 && p < 1) out[i] = out[i] * 0.8 + size * Math.sin(2 * Math.PI * p);
      }
      max = out.reduce((m, a) => Math.max(m, Math.abs(a)), 0);
    }
    const scale = (peak * G) / max;
    for (let i = 0; i < steps; i++) out[i] *= scale;
    return out;
  };
  const peak = pga * SOIL_GAIN[soil];
  return { x: make(1, peak * 0.9), z: make(2, peak), steps };
}
