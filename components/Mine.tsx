"use client";
import { KeyboardEvent, PointerEvent, ReactNode, useEffect, useRef, useState } from "react";
import type { Ground, RoomKind, Soil } from "@/lib/building";
import { FormText, useFormText } from "@/lib/form-text";
import {
  at, Divider, Draft, FOOT, guessQuality, guessSize, INCH, isCut, layout, LAYOUTS, LIMITS, lines, newDraft, Path, Placed, problems, put, Tree,
} from "@/lib/plan";
import { useSim } from "@/lib/store";
import { roomName, Text, useText } from "@/lib/text";

type Change = (patch: Partial<Draft>) => void;
const clamp = (v: number, [low, high]: readonly [number, number] | readonly number[]) => Math.min(high, Math.max(low, v));

/** Buttons in the page header, and the form they open. */
export default function Mine() {
  const f = useFormText();
  const draft = useSim((s) => s.draft), own = useSim((s) => s.own);
  const { useOwn: show, useSample: example } = useSim.getState();
  const [open, setOpen] = useState(false);
  // Answers from a form that was closed before the end.
  const [kept, setKept] = useState<Draft | null>(null);
  return (
    <div className="mine">
      {own && <p>{f.yours}</p>}
      <div>
        <button className="go" onClick={() => setOpen(true)}>{draft ? f.edit : f.open}</button>
        {draft && <button onClick={() => (own ? example() : show(draft))}>{own ? f.sample : f.mine}</button>}
      </div>
      {open && <Form first={kept ?? draft ?? newDraft()} close={(d) => { setKept(d); setOpen(false); }} done={(d) => { setKept(null); setOpen(false); show(d); scrollTo({ top: 0 }); }} />}
    </div>
  );
}

function Form({ first, close, done }: { first: Draft; close: (d: Draft) => void; done: (d: Draft) => void }) {
  const f = useFormText(), t = useText();
  const [d, setDraft] = useState(first), [step, setStep] = useState(0), [picked, setPicked] = useState<Path | null>(null);
  const dialog = useRef<HTMLDialogElement>(null), body = useRef<HTMLDivElement>(null);
  const change: Change = (patch) => setDraft((old) => ({ ...old, ...patch }));
  const wrong = problems(d);
  useEffect(() => {
    const el = dialog.current!;
    if (!el.open) el.showModal();
    document.documentElement.style.overflow = "hidden";
    return () => void (document.documentElement.style.overflow = "");
  }, []);
  const go = (n: number) => {
    setStep(n);
    body.current?.scrollTo({ top: 0 });
  };
  const props = { d, change, f, t };
  return (
    <dialog ref={dialog} className="form" aria-labelledby="form-title" onClose={() => close(d)}>
      <div className="form-top">
        <h2 id="form-title">{f.title}</h2>
        <nav aria-label={f.title}>
          {f.steps.map((name, i) => <button key={name} aria-current={i === step ? "step" : undefined} onClick={() => go(i)}><i>{t.num(i + 1)}</i>{name}</button>)}
        </nav>
        <button className="close" aria-label={f.close} onClick={() => dialog.current!.close()}>×</button>
      </div>
      <div className="form-plan"><Drawing {...props} step={step} picked={picked} pick={(p) => { setPicked(p); setTimeout(() => body.current?.querySelector(".picked")?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 50); }} /></div>
      <div className="form-body" ref={body}>
        <p className="form-lead">{f.lead[step]}</p>
        {step === 0 && <Size {...props} />}
        {step === 1 && <Columns {...props} />}
        {step === 2 && <RoomStep {...props} picked={picked} pick={setPicked} />}
        {step === 3 && <Condition {...props} />}
      </div>
      <div className="form-foot">
        <p role="status" className={wrong.length ? "wrong" : ""}>{wrong.length ? f.problems[wrong[0]] : f.privacy}</p>
        <button onClick={() => go(step - 1)} disabled={step === 0}>{f.back}</button>
        {step < 3
          ? <button className="go" onClick={() => go(step + 1)}>{f.next}</button>
          : <button className="go" disabled={wrong.length > 0} onClick={() => done(d)}>{f.finish}</button>}
      </div>
    </dialog>
  );
}

/* Small inputs */

function Pick<T extends string | number | boolean>({ label, value, options, onPick, tip }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void; tip?: string }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="choice wrap-choice">
        {options.map(([v, text]) => <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}
      </div>
      {tip && <p className="tip">{tip}</p>}
    </fieldset>
  );
}

function Count({ label, value, range, onChange, f, t }: { label: string; value: number; range: readonly number[]; onChange: (v: number) => void; f: FormText; t: Text }) {
  return (
    <div className="count" role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        <button type="button" aria-label={f.less} disabled={value <= range[0]} onClick={() => onChange(value - 1)}>−</button>
        <output>{t.num(value)}</output>
        <button type="button" aria-label={f.more} disabled={value >= range[1]} onClick={() => onChange(value + 1)}>+</button>
      </div>
    </div>
  );
}

/** Bangla digits typed on a Bangla keyboard count too. */
const read = (s: string) => parseFloat(s.replace(/[০-৯]/g, (c) => String("০১২৩৪৫৬৭৮৯".indexOf(c))).replace(",", "."));

function NumberBox({ value, unit, name, onCommit }: { value: string; unit: string; name: string; onCommit: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text !== null && Number.isFinite(read(text))) onCommit(read(text));
    setText(null);
  };
  return (
    <span className="box">
      <input inputMode="decimal" aria-label={name} value={text ?? value} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()} />
      {unit}
    </span>
  );
}

const inches = (m: number) => Math.round(m / INCH);
const trim = (v: number, places: number) => String(+v.toFixed(places));

/** Feet and inches, or metres. Small sizes use inches or centimetres only. */
function Length({ label, value, range, onChange, d, f, small, tip }: { label: string; value: number; range: readonly number[]; onChange: (v: number) => void; d: Draft; f: FormText; small?: boolean; tip?: string }) {
  const save = (v: number) => onChange(clamp(v, range));
  const t = useText();
  const total = inches(value), ft = Math.floor(total / 12), rest = total % 12;
  return (
    <div className="length">
      <span>{label}</span>
      <div>
        {d.unit === "m"
          ? small
            ? <NumberBox value={t.num(trim(value * 100, 0))} unit={f.cm} name={`${label}, ${f.cmName}`} onCommit={(v) => save(v / 100)} />
            : <NumberBox value={t.num(trim(value, 2))} unit={f.m} name={`${label}, ${f.mName}`} onCommit={save} />
          : small
            ? <NumberBox value={t.num(trim(value / INCH, 1))} unit={f.inch} name={`${label}, ${f.inName}`} onCommit={(v) => save(v * INCH)} />
            : <>
              <NumberBox value={t.num(ft)} unit={f.ft} name={`${label}, ${f.ftName}`} onCommit={(v) => save(v % 1 ? v * FOOT : v * FOOT + rest * INCH)} />
              <NumberBox value={t.num(rest)} unit={f.inch} name={`${label}, ${f.inName}`} onCommit={(v) => save(ft * FOOT + v * INCH)} />
            </>}
      </div>
      {tip && <p className="tip">{tip}</p>}
    </div>
  );
}

function show(v: number, d: Draft, f: FormText, t: Text, small = false) {
  if (d.unit === "m") return small ? `${t.num(Math.round(v * 100))} ${f.cm}` : `${t.num(trim(v, 1))} ${f.m}`;
  if (small) return `${t.num(inches(v))} ${f.inch}`;
  const n = inches(v);
  return `${t.num(Math.floor(n / 12))}′${n % 12 ? ` ${t.num(n % 12)}″` : ""}`;
}

/* The four steps */

interface StepProps { d: Draft; change: Change; f: FormText; t: Text }

function Size({ d, change, f, t }: StepProps) {
  const common = { d, f };
  return (
    <>
      <Pick label={f.units} value={d.unit} options={[["ft", f.unit.ft], ["m", f.unit.m]]} onPick={(unit) => change({ unit })} />
      <div className="two">
        <Length {...common} label={f.width} value={d.width} range={LIMITS.width} onChange={(width) => change({ width })} />
        <Length {...common} label={f.depth} value={d.depth} range={LIMITS.depth} onChange={(depth) => change({ depth })} />
      </div>
      <details>
        <summary>{f.tipsTitle}</summary>
        <ul>{f.tips.map((x) => <li key={x}>{x}</li>)}</ul>
      </details>
      <Count f={f} t={t} label={f.floors} value={d.floors} range={LIMITS.floors}
        onChange={(floors) => change({ floors, level: d.level === d.floors ? floors : Math.min(d.level, floors) })} />
      <Count f={f} t={t} label={f.level} value={d.level} range={[1, d.floors]} onChange={(level) => change({ level })} />
      <Pick<Ground> label={f.ground} value={d.ground} options={(["parking", "shops", "walled"] as Ground[]).map((g) => [g, t.ground[g]])} onPick={(ground) => change({ ground })} />
      <Length {...common} label={f.storey} value={d.storey} range={LIMITS.storey} onChange={(storey) => change({ storey })} tip={f.storeyTip} />
      <Pick label={f.outer} value={d.outer > 0.2 ? 10 : 5} options={[[5, f.outers[0]], [10, f.outers[1]]]} onPick={(n) => change({ outer: n * INCH })} tip={f.outerTip} />
    </>
  );
}

function Columns({ d, change, f, t }: StepProps) {
  const uneven = !!(d.gapsAcross || d.gapsBack);
  const guess = guessSize(d.floors);
  const gapsOf = (count: number, gaps: number[] | null, length: number) => lines(count, gaps, length).slice(1).map((v, i, a) => v - (i ? a[i - 1] : 0));
  const rows = [
    { key: "gapsAcross" as const, label: f.gapsAcross, gaps: gapsOf(d.across, d.gapsAcross, d.width) },
    { key: "gapsBack" as const, label: f.gapsBack, gaps: gapsOf(d.back, d.gapsBack, d.depth) },
  ];
  // Gaps are entered in order: earlier ones stay as typed and the later ones share what is left.
  const setGap = (key: "gapsAcross" | "gapsBack", gaps: number[], i: number, v: number) => {
    const after = gaps.length - i - 1, before = gaps.slice(0, i).reduce((a, b) => a + b, 0), total = gaps.reduce((a, b) => a + b, 0);
    const own = Math.max(0.5, Math.min(v, total - before - after * 0.5)), left = (total - before - own) / after;
    change({ [key]: gaps.map((g, k) => (k < i ? g : k === i ? own : left)) });
  };
  return (
    <>
      <Count f={f} t={t} label={f.across} value={d.across} range={LIMITS.lines} onChange={(across) => change({ across, gapsAcross: null, missing: [] })} />
      <Count f={f} t={t} label={f.back2} value={d.back} range={LIMITS.lines} onChange={(back) => change({ back, gapsBack: null, missing: [] })} />
      <p className="tip">{f.tapColumn}</p>
      <label className="check">
        <input type="checkbox" checked={uneven} onChange={(e) => change(e.target.checked ? { gapsAcross: rows[0].gaps, gapsBack: rows[1].gaps } : { gapsAcross: null, gapsBack: null })} />
        {f.uneven}
      </label>
      {uneven && rows.map(({ key, label, gaps }) => gaps.length > 1 && (
        <fieldset key={key}>
          <legend>{label}</legend>
          <div className="gaps">
            {gaps.slice(0, -1).map((g, i) => <Length key={i} d={d} f={f} label={t.num(i + 1)} value={g} range={LIMITS.gap} onChange={(v) => setGap(key, gaps, i, v)} />)}
          </div>
          <p className="tip">{f.rest} {show(gaps[gaps.length - 1], d, f, t)}</p>
        </fieldset>
      ))}
      <Pick label={f.sizeTitle} value={!!d.size} options={[[false, f.unknown], [true, f.known]]} onPick={(yes) => change({ size: yes ? guess : null })} />
      {d.size
        ? (
          <>
            <div className="two">
              <Length small d={d} f={f} label={f.sizeA} value={d.size[0]} range={LIMITS.side} onChange={(v) => change({ size: [v, d.size![1]] })} />
              <Length small d={d} f={f} label={f.sizeB} value={d.size[1]} range={LIMITS.side} onChange={(v) => change({ size: [d.size![0], v] })} />
            </div>
            <p className="tip">{f.sizeTip}</p>
          </>
        )
        : <p className="tip strong">{f.guess(show(guess[0], d, f, t, true), show(guess[1], d, f, t, true))}</p>}
    </>
  );
}

const KINDS: RoomKind[] = ["bed", "living", "dining", "kitchen", "bath", "store", "stairs", "other"];

/** Rooms may not shrink below a usable size, unless they were already too small. */
const fits = (d: Draft, rooms: Tree) => !problems({ ...d, rooms }).includes("small") || problems(d).includes("small");

function RoomStep({ d, change, f, t, picked, pick }: StepProps & { picked: Path | null; pick: (p: Path | null) => void }) {
  const room = layout(d.rooms, d.width, d.depth).rooms.find((r) => r.path === picked);
  const save = (rooms: Tree) => fits(d, rooms) && change({ rooms });
  const split = (cut: "x" | "z") => {
    if (!room) return;
    save(put(d.rooms, room.path, { cut, at: 0.5, a: { kind: room.kind }, b: { kind: room.kind === "stairs" ? "other" : room.kind } }));
    pick(room.path + "a");
  };
  const parent = room && room.path ? at(d.rooms, room.path.slice(0, -1)) : null;
  // A room's side on one axis is set by the nearest cut across that axis.
  const resize = (axis: "x" | "z", v: number) => {
    if (!room) return;
    for (let n = room.path.length - 1; n >= 0; n--) {
      const path = room.path.slice(0, n), node = at(d.rooms, path);
      if (!isCut(node) || node.cut !== axis) continue;
      const line = layout(d.rooms, d.width, d.depth).dividers.find((x) => x.path === path)!;
      const share = clamp(v / (line.high - line.low), [0.05, 0.95]);
      return save(put(d.rooms, path, { ...node, at: room.path[n] === "a" ? share : 1 - share }));
    }
  };
  const room4 = (axis: "x" | "z") => !!room && [...room.path].some((_, n) => {
    const node = at(d.rooms, room.path.slice(0, n));
    return isCut(node) && node.cut === axis;
  });
  const can = (cut: "x" | "z") => !!room && fits(d, put(d.rooms, room.path, { cut, at: 0.5, a: { kind: room.kind }, b: { kind: "other" } })) && !problems(d).includes("small");
  return (
    <>
      <Pick label={f.startFrom} value={(Object.keys(LAYOUTS) as (keyof typeof LAYOUTS)[]).find((k) => LAYOUTS[k] === d.rooms) ?? ""} tip={f.replace}
        options={(Object.keys(LAYOUTS) as (keyof typeof LAYOUTS)[]).map((k) => [k as string, f.layouts[k]])}
        onPick={(k) => { change({ rooms: LAYOUTS[k as keyof typeof LAYOUTS] }); pick(null); }} />
      {room ? (
        <div className="picked">
          <h3>{f.room}: {t.kinds[room.kind]}</h3>
          <Pick<RoomKind> label={f.use} value={room.kind} options={KINDS.map((k) => [k, t.kinds[k]])} onPick={(kind) => change({ rooms: put(d.rooms, room.path, { kind }) })} />
          <div className="two">
            {room4("x") && <Length d={d} f={f} label={f.roomWidth} value={room.x2 - room.x1} range={[LIMITS.room, 30]} onChange={(v) => resize("x", v)} />}
            {room4("z") && <Length d={d} f={f} label={f.roomDepth} value={room.z2 - room.z1} range={[LIMITS.room, 30]} onChange={(v) => resize("z", v)} />}
          </div>
          <div className="acts">
            <button type="button" disabled={!can("x")} onClick={() => split("x")}>{f.splitX}</button>
            <button type="button" disabled={!can("z")} onClick={() => split("z")}>{f.splitZ}</button>
            {parent && isCut(parent) && (
              <button type="button" onClick={() => { change({ rooms: put(d.rooms, room.path.slice(0, -1), room.path.endsWith("a") ? parent.b : parent.a) }); pick(null); }}>{f.remove}</button>
            )}
          </div>
          {parent && isCut(parent) && (
            <label className="check">
              <input type="checkbox" checked={!!parent.open} onChange={(e) => change({ rooms: put(d.rooms, room.path.slice(0, -1), { ...parent, open: e.target.checked }) })} />
              {f.openTo}
            </label>
          )}
        </div>
      ) : <p className="tip strong">{f.pickRoom}</p>}
      <p className="tip">{f.autos}</p>
    </>
  );
}

function Condition({ d, change, f, t }: StepProps) {
  const q = guessQuality(d);
  const answers: ["yes" | "no" | "unknown", string][] = [["yes", f.yes], ["no", f.no], ["unknown", f.dunno]];
  return (
    <>
      <Pick label={f.built} value={d.built} options={(["old", "middle", "new", "unknown"] as const).map((b) => [b, f.builts[b]])} onPick={(built) => change({ built })} />
      <Pick label={f.engineer} value={d.engineer} options={answers} onPick={(engineer) => change({ engineer })} />
      <Pick label={f.damage} value={d.damage} options={answers} onPick={(damage) => change({ damage })} />
      {d.damage === "yes" && <p className="urgent">{f.urgent}</p>}
      <Pick label={f.added} value={d.added} options={answers} onPick={(added) => change({ added })} />
      <Pick<Soil> label={f.land} value={d.soil} options={(["firm", "filled"] as Soil[]).map((s) => [s, t.soil[s]])} onPick={(soil) => change({ soil })} />
      <div className="picked">
        <h3>{f.verdict(t.quality[q])}</h3>
        <p>{f.why[q]} {f.caution}</p>
      </div>
    </>
  );
}

/* The live plan */

const FILL: Record<RoomKind, string> = {
  bed: "#cfe6de", living: "#fbe3a6", dining: "#f7d27c", kitchen: "#f0b8a4", bath: "#b7d5e2", store: "#e2d8c4", stairs: "#c3ccc7", other: "#ffffff",
};

function Drawing({ d, change, f, t, step, picked, pick }: StepProps & { step: number; picked: Path | null; pick: (p: Path) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<Divider | null>(null);
  const { width: W, depth: D } = d, big = Math.max(W, D), u = big / 30;
  const { rooms, dividers } = layout(d.rooms, W, D);
  const y = (z: number) => D - z;
  const xs = lines(d.across, d.gapsAcross, W), zs = lines(d.back, d.gapsBack, D), size = d.size ?? guessSize(d.floors);
  const faint = step < 2, type = u * (innerWidth <= 900 ? 1.4 : 1);

  const move = (v: Divider, pos: number) => {
    const node = at(d.rooms, v.path);
    if (!isCut(node)) return;
    const rooms = put(d.rooms, v.path, { ...node, at: clamp((pos - v.low) / (v.high - v.low), [0.05, 0.95]) });
    if (fits(d, rooms)) change({ rooms });
  };
  const onMove = (e: PointerEvent) => {
    const v = drag.current;
    if (!v) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    move(v, v.cut === "x" ? p.x : D - p.y);
  };
  const onKey = (e: KeyboardEvent, v: Divider) => {
    const n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!n) return;
    e.preventDefault();
    move(v, v.pos + n * 0.1);
  };
  const toggle = (key: string) => change({ missing: d.missing.includes(key) ? d.missing.filter((k) => k !== key) : [...d.missing, key] });
  const press = (act: () => void) => ({
    role: "button", tabIndex: 0, onClick: act,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      act();
    },
  });
  const count: Partial<Record<RoomKind, number>> = {}, total = (k: RoomKind) => rooms.filter((r) => r.kind === k).length;
  const named = rooms.map((r) => ({ ...r, number: total(r.kind) > 1 ? (count[r.kind] = (count[r.kind] ?? 0) + 1) : 0 }));
  const active = rooms.find((r) => r.path === picked);

  return (
    <svg ref={svg} viewBox={`${-u * 4.2} ${-u * 1.6} ${W + u * 5.8} ${D + u * 7}`} role="group" aria-label={f.planLabel} onPointerMove={onMove}
      onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
      {named.map((r) => <RoomShape key={r.path} r={r} y={y} u={type} faint={faint} label={roomName(t, r, true)} size={`${show(r.x2 - r.x1, d, f, t)} × ${show(r.z2 - r.z1, d, f, t)}`}
        press={step === 2 ? { ...press(() => pick(r.path)), "aria-pressed": r.path === picked, "aria-label": roomName(t, r) } : {}} />)}
      {dividers.map((v) => {
        const [x1, y1, x2, y2] = v.cut === "x" ? [v.pos, y(v.from), v.pos, y(v.to)] : [v.from, y(v.pos), v.to, y(v.pos)];
        return <line key={v.path} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#12302a" strokeOpacity={faint ? 0.18 : 1} strokeWidth={0.125} strokeDasharray={v.open ? `${u * 0.6} ${u * 0.6}` : undefined} />;
      })}
      <rect x={0} y={0} width={W} height={D} fill="none" stroke="#12302a" strokeWidth={d.outer} pointerEvents="none" />
      {active && step === 2 && <rect x={active.x1} y={y(active.z2)} width={active.x2 - active.x1} height={active.z2 - active.z1} fill="none" stroke="#b23c22" strokeWidth={u * 0.35} pointerEvents="none" />}
      {step === 2 && dividers.map((v) => {
        const x = v.cut === "x", mid = (v.from + v.to) / 2;
        return (
          <g key={v.path} className="drag" style={{ cursor: x ? "ew-resize" : "ns-resize" }} role="slider" tabIndex={0} aria-label={f.divider} aria-orientation={x ? "horizontal" : "vertical"}
            aria-valuemin={Math.round(v.low * 10) / 10} aria-valuemax={Math.round(v.high * 10) / 10} aria-valuenow={Math.round(v.pos * 10) / 10} aria-valuetext={show(v.pos - v.low, d, f, t)}
            onKeyDown={(e) => onKey(e, v)} onPointerDown={(e) => { drag.current = v; svg.current!.setPointerCapture(e.pointerId); e.preventDefault(); }}>
            {x
              ? <rect x={v.pos - u} y={y(v.to) + u * 0.8} width={u * 2} height={Math.max(u, v.to - v.from - u * 1.6)} fill="transparent" />
              : <rect x={v.from + u * 0.8} y={y(v.pos) - u} width={Math.max(u, v.to - v.from - u * 1.6)} height={u * 2} fill="transparent" />}
            <rect x={(x ? v.pos : mid) - u * (x ? 0.32 : 0.9)} y={(x ? y(mid) : y(v.pos)) - u * (x ? 0.9 : 0.32)} width={u * (x ? 0.64 : 1.8)} height={u * (x ? 1.8 : 0.64)} rx={u * 0.3} fill="#b23c22" stroke="#fff" strokeWidth={u * 0.12} />
          </g>
        );
      })}
      {step > 0 && zs.map((z, j) => xs.map((x, i) => {
        const key = `${i},${j}`, gone = d.missing.includes(key);
        if (gone && step !== 1) return null;
        return (
          <g key={key} {...(step === 1 ? { ...press(() => toggle(key)), "aria-pressed": !gone, "aria-label": f.column(j + 1, i + 1), className: "col" } : { pointerEvents: "none" })}>
            {step === 1 && <circle cx={x} cy={y(z)} r={Math.min(u * 1.9, (big / Math.max(d.across, d.back)) * 0.45)} fill="transparent" />}
            {gone
              ? <circle cx={x} cy={y(z)} r={u * 0.55} fill="#fff" stroke="#12302a" strokeWidth={u * 0.12} strokeDasharray={`${u * 0.3} ${u * 0.25}`} />
              : <rect x={x - Math.max(size[0], u * 0.5) / 2} y={y(z) - Math.max(size[1], u * 0.5) / 2} width={Math.max(size[0], u * 0.5)} height={Math.max(size[1], u * 0.5)} fill={step === 1 ? "#b23c22" : "#12302a"} />}
          </g>
        );
      }))}
      <Measure a={0} b={W} at={D + u * 1.5} u={type} label={show(W, d, f, t)} />
      <Measure a={0} b={D} at={-u * 1.5} u={type} label={show(D, d, f, t)} upright />
      <rect x={-u * 0.6} y={D + u * 3.1} width={W + u * 1.2} height={u * 1.9} rx={u * 0.3} fill="#12302a" />
      <text x={W / 2} y={D + u * 4.42} textAnchor="middle" fontSize={u * 1.15} fontWeight={600} fill="#fff">{t.road}</text>
    </svg>
  );
}

function RoomShape({ r, y, u, faint, label, size, press }: { r: Placed; y: (z: number) => number; u: number; faint: boolean; label: string; size: string; press: object }): ReactNode {
  const w = r.x2 - r.x1, h = r.z2 - r.z1, cx = r.x1 + w / 2, cy = y(r.z1 + h / 2);
  const upright = h > w * 1.4 && label.length * u * 0.6 > w, along = upright ? h : w, font = Math.min(u * 1.05, (along / label.length) * 1.6);
  const roomy = !upright && h > u * 4.2 && w > u * 5.5;
  return (
    <g {...press} className="room">
      <rect x={r.x1} y={y(r.z2)} width={w} height={h} fill={faint ? "#fff" : FILL[r.kind]} />
      {!faint && (
        <text x={cx} y={cy - (roomy ? u * 0.9 : -font * 0.3)} transform={upright ? `rotate(-90 ${cx} ${cy})` : undefined} textAnchor="middle" fontSize={font} fontWeight={600} fill="#12302a" pointerEvents="none">
          {label}
          {roomy && <tspan x={cx} dy={u * 2.6} fontWeight={400} fontSize={u * 0.85}>{size}</tspan>}
        </text>
      )}
    </g>
  );
}

function Measure({ a, b, at: pos, u, label, upright }: { a: number; b: number; at: number; u: number; label: string; upright?: boolean }) {
  const tick = u * 0.45, mid = (a + b) / 2;
  const line = upright ? { x1: pos, y1: a, x2: pos, y2: b } : { x1: a, y1: pos, x2: b, y2: pos };
  return (
    <g stroke="#12302a" strokeWidth={u * 0.09}>
      <line {...line} />
      {[a, b].map((v) => <line key={v} {...(upright ? { x1: pos - tick, x2: pos + tick, y1: v, y2: v } : { x1: v, x2: v, y1: pos - tick, y2: pos + tick })} />)}
      <text stroke="#eef5ef" strokeWidth={u * 0.7} paintOrder="stroke" fill="#12302a" fontSize={u * 1.15} fontWeight={700} textAnchor="middle" x={upright ? pos : mid} y={(upright ? mid : pos) + u * 0.4}
        transform={upright ? `rotate(-90 ${pos} ${mid})` : undefined}>{label}</text>
    </g>
  );
}
