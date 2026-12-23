import { create } from "zustand";
import type { Config } from "./building";
import type { Result } from "./engine";
import { run } from "./engine";
import { Ensemble, ensemble } from "./risk";

export type View = "shake" | "strain" | "rooms";

interface State {
  config: Config;
  result: Result | null;
  odds: Ensemble | null;
  playing: boolean;
  time: number;
  /** Bumped whenever the building must be put back together. */
  rebuild: number;
  speed: number;
  view: View;
  floor: number;
  set: (patch: Partial<Config>) => void;
  start: () => void;
  play: () => void;
  pause: () => void;
  reset: () => void;
  seek: (t: number) => void;
  show: (view: View) => void;
  pick: (floor: number) => void;
}

/** Peak ground accelerations for the Modified Mercalli steps, within the ranges of Wald et al. (1999). */
export const LEVELS = [0.06, 0.12, 0.2, 0.34, 0.5].map((pga) => ({ pga }));

let job = 0;

export const useSim = create<State>((set, get) => {
  const recompute = () => {
    const mine = ++job;
    const config = get().config;
    const result = run(config, true);
    set((s) => ({ result, time: 0, rebuild: s.rebuild + 1, odds: null }));
    const it = ensemble(config);
    const slice = () => {
      if (mine !== job) return;
      const until = performance.now() + (get().playing ? 4 : 12);
      let step = it.next();
      while (!step.done && performance.now() < until) step = it.next();
      set({ odds: { ...step.value } });
      if (!step.done) setTimeout(slice, 8);
    };
    setTimeout(slice, 250);
  };
  return {
    config: { floors: 6, quality: "typical", ground: "parking", soil: "firm", quake: "fault", pga: 0.2, seed: 11 },
    result: null, odds: null, playing: false, time: 0, rebuild: 0, speed: 1, view: "shake", floor: 5,
    set: (patch) => {
      const config = { ...get().config, ...patch };
      set({ config, playing: false, floor: Math.min(get().floor, config.floors - 1) });
      recompute();
    },
    start: () => {
      if (!get().result) recompute();
    },
    play: () => set((s) => ({ playing: true, view: s.view === "rooms" ? "shake" : s.view })),
    pause: () => set({ playing: false }),
    reset: () => set((s) => ({ playing: false, time: 0, rebuild: s.rebuild + 1 })),
    seek: (t) => set((s) => ({ time: t, playing: false, rebuild: s.rebuild + 1 })),
    show: (view) => {
      const s = get();
      if (view === "rooms" && (s.time > 0 || s.playing)) set({ view, playing: false, time: 0, rebuild: s.rebuild + 1 });
      else set({ view });
    },
    pick: (floor) => set({ floor }),
  };
});
