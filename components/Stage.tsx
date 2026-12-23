"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef } from "react";
import { Column, Ground, Quake, Quality, Soil } from "@/lib/building";
import { FailureEvent } from "@/lib/engine";
import { RUNS } from "@/lib/risk";
import { LEVELS, useSim, View } from "@/lib/store";
import { restoreLang, Text, useLang, useText } from "@/lib/text";
import { exaggerationOf } from "@/lib/sway";
import Mine from "./Mine";

const Scene = dynamic(() => import("./Scene"), { ssr: false, loading: Loading });

function Loading() {
  return <p className="loading">{useText().loading}</p>;
}

export default function Stage() {
  const t = useText();
  const lang = useLang((s) => s.lang), setLang = useLang((s) => s.setLang);
  useEffect(() => {
    restoreLang();
    useSim.getState().restore();
  }, []);
  return (
    <section className="stage" aria-label={t.title}>
      <div className="canvas"><Scene /></div>
      <header>
        <div className="brand">
          <p>Kapon <span lang="bn">কাঁপন</span></p>
          <button lang={lang === "en" ? "bn" : "en"} aria-label={t.switchLabel} onClick={() => setLang(lang === "en" ? "bn" : "en")}>{t.switchTo}</button>
        </div>
        <h1>{t.title}</h1>
        <Mine />
      </header>
      <Views />
      <Panel />
      <Timeline />
    </section>
  );
}

const VIEWS: View[] = ["shake", "strain", "rooms"];
const STRAIN = ["#176b5c", "#f0b429", "#c2371f"], RISK = ["#2f8f83", "#f0b429", "#c2371f"];

function Views() {
  const t = useText();
  const view = useSim((s) => s.view), show = useSim((s) => s.show);
  const zoom = (n: number) => dispatchEvent(new CustomEvent("kapon-zoom", { detail: n }));
  return (
    <div className="views">
      <div role="group" aria-label={t.viewLabel} className="tabs">
        {VIEWS.map((v) => <button key={v} aria-pressed={view === v} onClick={() => show(v)}>{t.views[v]}</button>)}
      </div>
      <div className="zoom">
        <button aria-label={t.zoomIn} onClick={() => zoom(7)}>+</button>
        <button aria-label={t.zoomOut} onClick={() => zoom(-7)}>−</button>
      </div>
      {view === "strain" && <p className="key">{t.strainKey.map((k, i) => <span key={k}><i style={{ background: STRAIN[i] }} />{k}</span>)}</p>}
      {view === "rooms" && <p className="key">{t.roomKey.map((k, i) => <span key={k}><i style={{ background: RISK[i] }} />{k}</span>)}</p>}
    </div>
  );
}

function Choice<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="choice">
        {options.map(([v, text]) => <button key={v} aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}
      </div>
    </fieldset>
  );
}

function Panel() {
  const t = useText();
  const c = useSim((s) => s.config), set = useSim((s) => s.set);
  // Five choices that include the present height.
  const lowest = c.floors < 4 ? 2 : c.floors > 8 ? 8 : 4, storeys = [0, 1, 2, 3, 4].map((n) => n + lowest);
  const level = LEVELS.findIndex((l) => l.pga === c.pga);
  return (
    <aside className="panel" aria-label={t.settings}>
      <fieldset>
        <legend id="shaking">{t.shaking}</legend>
        <input type="range" id="level" aria-labelledby="shaking" aria-valuetext={t.levels[level][0]} min={0} max={LEVELS.length - 1} step={1} value={level} onChange={(e) => set({ pga: LEVELS[+e.target.value].pga })} />
        <p className="level"><b>{t.levels[level][0]}</b> {t.intensity[level]}, {t.pga(c.pga)}<br />{t.levels[level][1]}</p>
      </fieldset>
      <Choice<Quake> label={t.quakeType} value={c.quake} onPick={(quake) => set({ quake })} options={(["near", "fault", "far"] as Quake[]).map((q) => [q, t.quake[q]])} />
      <Choice<Ground> label={t.groundFloor} value={c.ground} onPick={(ground) => set({ ground })} options={(["parking", "shops", "walled"] as Ground[]).map((g) => [g, t.ground[g]])} />
      <Choice<Quality> label={t.construction} value={c.quality} onPick={(quality) => set({ quality })} options={(["weak", "typical", "strong"] as Quality[]).map((q) => [q, t.quality[q]])} />
      <Choice<Soil> label={t.land} value={c.soil} onPick={(soil) => set({ soil })} options={(["firm", "filled"] as Soil[]).map((g) => [g, t.soil[g]])} />
      <Choice<number> label={t.storeys} value={c.floors} onPick={(floors) => set({ floors })} options={storeys.map((n) => [n, t.num(n)])} />
      <Odds />
    </aside>
  );
}

function Odds() {
  const t = useText();
  const odds = useSim((s) => s.odds), quality = useSim((s) => s.config.quality);
  return (
    <div className="odds" aria-live="polite">
      <h2>{t.odds(RUNS)}</h2>
      {(["weak", "typical", "strong"] as Quality[]).map((q) => {
        const n = odds?.collapses[q] ?? null;
        return (
          <div key={q} className={q === quality ? "on" : ""}>
            <span>{t.quality[q]}</span>
            <span className="bar"><i style={{ width: `${((n ?? 0) / RUNS) * 100}%` }} /></span>
            <b>{n === null ? "…" : t.num(n)}</b>
          </div>
        );
      })}
    </div>
  );
}

function describe(x: Text, columns: Column[], events: FailureEvent[], t: number, playing: boolean, over: boolean, collapsed: boolean) {
  if (t <= 0 && !playing) return x.still;
  const past = events.filter((e) => e.t <= t);
  const big = past.find((e) => e.kind === "collapse");
  if (big) return x.gaveWay(big.storey + 1, big.t.toFixed(0));
  if (over && !collapsed) return past.length ? x.standingDamaged : x.standingFine;
  const last = past[past.length - 1];
  if (!last) return x.swaying;
  if (last.kind === "column") return x.columnGoing(last.storey + 1, columns[+last.id]);
  if (last.kind === "parapet") return x.railing;
  if (last.kind === "tank") return x.tank;
  if (last.kind === "head") return x.head;
  if (last.thrown) return x.wallsThrown(last.storey + 1);
  return x.wallsGoing(last.storey + 1);
}

function Timeline() {
  const t = useText();
  const result = useSim((s) => s.result), playing = useSim((s) => s.playing), speed = useSim((s) => s.speed);
  const time = useSim((s) => Math.round(s.time * 10) / 10);
  const { play, pause, reset, seek, set } = useSim.getState();
  const canvas = useRef<HTMLCanvasElement>(null);
  const total = result ? result.frames!.ground.length * result.frames!.dt : 26;
  const sway = useMemo(() => (result ? exaggerationOf(result) : 1), [result]);
  const limit = result?.collapse ? result.collapse.t - 0.02 : total;
  const over = !playing && time >= total - 0.2;
  const finished = time > 0 && !playing && (over || (!!result?.collapse && time > result.collapse.t + 5));

  useEffect(() => {
    const el = canvas.current;
    if (!el || !result) return;
    const draw = () => {
      const w = el.clientWidth, h = el.clientHeight, r = Math.min(2, devicePixelRatio);
      if (!w) return;
      el.width = w * r;
      el.height = h * r;
      const g = el.getContext("2d")!;
      g.scale(r, r);
      const a = result.frames!.ground;
      const top = a.reduce((m, v) => Math.max(m, Math.abs(v)), 0.001);
      const now = (time / total) * w;
      for (let x = 0; x < w; x += 2) {
        const from = Math.floor((x / w) * a.length), to = Math.max(from + 1, Math.floor(((x + 2) / w) * a.length));
        let lo = 0, hi = 0;
        for (let i = from; i < to; i++) {
          lo = Math.min(lo, a[i]);
          hi = Math.max(hi, a[i]);
        }
        g.fillStyle = x <= now ? "#b23c22" : "#12302a";
        g.globalAlpha = x <= now ? 1 : 0.45;
        g.fillRect(x, h / 2 - (hi / top) * h * 0.46, 1.3, Math.max(1, ((hi - lo) / top) * h * 0.46));
      }
      g.globalAlpha = 1;
      if (result.collapse) {
        g.fillStyle = "#b23c22";
        g.fillRect((result.collapse.t / total) * w - 1, 0, 2, h);
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [result, time, total]);

  return (
    <div className="timeline">
      <p className="status" aria-live="polite">{result && describe(t, result.config.plan.columns, result.events, time, playing, over, !!result.collapse)}</p>
      <div className="track">
        <canvas ref={canvas} aria-hidden />
        <input type="range" id="time" aria-label={t.timeLabel} aria-valuetext={t.seconds(time)} min={0} max={total} step={0.1} value={Math.min(time, total)} onChange={(e) => seek(Math.min(+e.target.value, limit))} />
      </div>
      <div className="actions">
        {finished
          ? <button className="go" onClick={() => { reset(); play(); }}>{t.again}</button>
          : <button className="go" onClick={playing ? pause : play} disabled={!result}>{playing ? t.pause : time > 0 ? t.resume : t.start}</button>}
        <button onClick={reset} disabled={time === 0}>{t.rebuild}</button>
        <button onClick={() => useSim.setState({ speed: speed === 1 ? 0.25 : 1 })} aria-pressed={speed !== 1}>{t.slow}</button>
        <button onClick={() => set({ seed: (useSim.getState().config.seed % 500) + 1 })}>{t.other}</button>
        <span>{t.clock(time.toFixed(1), sway)}</span>
      </div>
    </div>
  );
}
