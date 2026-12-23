import { create } from "zustand";
import { Config, SAMPLE } from "./building";
import type { Result } from "./engine";
import { run } from "./engine";
import { Draft, loadDraft, saveDraft, toConfig } from "./plan";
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
  /** The visitor's own building, kept on their device. */
  draft: Draft | null;
  /** True while their building is on the stage instead of the sample. */
  own: boolean;
  set: (patch: Partial<Config>) => void;
  start: () => void;
  play: () => void;
  pause: () => void;
  reset: () => void;
  seek: (t: number) => void;
  show: (view: View) => void;
  pick: (floor: number) => void;
  useOwn: (draft: Draft) => void;
  useSample: () => void;
  /** Brings back a building entered on an earlier visit. */
  restore: () => void;
}

/** Peak ground accelerations for the Modified Mercalli steps, within the ranges of Wald et al. (1999). */
export const LEVELS = [0.06, 0.12, 0.2, 0.34, 0.5].map((pga) => ({ pga }));

const SAMPLE_BUILDING = { floors: 6, quality: "typical", ground: "parking", soil: "firm", plan: SAMPLE } as const;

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
    config: { ...SAMPLE_BUILDING, quake: "fault", pga: 0.2, seed: 11 },
    result: null, odds: null, playing: false, time: 0, rebuild: 0, speed: 1, view: "shake", floor: 5, draft: null, own: false,
    set: (patch) => {
      const { own, draft } = get();
      const config = { ...get().config, ...patch };
      if (own && draft && (patch.floors || patch.ground || patch.soil)) {
        const next = { ...draft, floors: config.floors, ground: config.ground, soil: config.soil, level: Math.min(draft.level, config.floors) };
        config.plan = toConfig(next).plan;
        saveDraft(next);
        set({ draft: next });
      }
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
    useOwn: (draft) => {
      saveDraft(draft);
      set((s) => ({ draft, own: true, config: { ...s.config, ...toConfig(draft) }, floor: Math.max(1, draft.level - 1), playing: false, view: "shake" }));
      recompute();
    },
    useSample: () => {
      set((s) => ({ own: false, config: { ...s.config, ...SAMPLE_BUILDING }, floor: 5, playing: false, view: "shake" }));
      recompute();
    },
    restore: () => {
      const draft = loadDraft();
      if (draft && !get().draft) get().useOwn(draft);
    },
  };
});
