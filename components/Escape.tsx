"use client";
import { useState } from "react";
import { useSim } from "@/lib/store";
import { useText } from "@/lib/text";

const SHAKE = 26;
const PACES = [
  { id: "drill", speed: 0.47 },
  { id: "older", speed: 0.25 },
] as const;

export default function Escape() {
  const t = useText();
  const floors = useSim((s) => s.config.floors), storey = useSim((s) => s.config.plan.storey), home = useSim((s) => s.floor) + 1;
  /** Stair length per storey: 8 m for a 3.05 m rise with two short flights and a landing. */
  const PATH = (8 * storey) / 3.05;
  const [from, setFrom] = useState<number | null>(null);
  const [pace, setPace] = useState<(typeof PACES)[number]["id"]>("older");
  const level = Math.max(2, Math.min(from ?? home, floors));
  const speed = PACES.find((p) => p.id === pace)!.speed;
  const down = Math.round(((level - 1) * PATH) / speed);
  const up = Math.round(((floors - level + 1) * PATH) / speed);
  const max = Math.max(down, SHAKE, up) * 1.02;
  const passed = Math.floor((SHAKE * speed) / PATH);
  const rows = [
    { name: t.shakeRow[0], time: SHAKE, tone: "ink", note: t.shakeRow[1] },
    { name: t.downRow, time: down, tone: "brick", note: t.downNote(passed) },
    { name: t.upRow[0], time: up, tone: "brick", note: t.upRow[1] },
  ];
  return (
    <section className="escape" id="escape">
      <div className="wrap">
        <h2>{t.escapeTitle}</h2>
        <p className="lead">{t.escapeLead}</p>
        <div className="set">
          <label htmlFor="from">{t.from}
            <select id="from" value={level} onChange={(e) => setFrom(+e.target.value)}>
              {Array.from({ length: floors - 1 }, (_, i) => i + 2).map((l) => <option key={l} value={l}>{t.level(l, l === floors)}</option>)}
            </select>
          </label>
          <label htmlFor="pace">{t.pace}
            <select id="pace" value={pace} onChange={(e) => setPace(e.target.value as typeof pace)}>
              {PACES.map((p) => <option key={p.id} value={p.id}>{t.paces[p.id]}</option>)}
            </select>
          </label>
        </div>
        <div className="race">
          <div>
            <h3>{t.drop}</h3>
            <div className="lane"><i className="teal" style={{ width: `${(2 / max) * 100}%` }} /><b>{t.about(2)}</b></div>
          </div>
          {rows.map((r) => (
            <div key={r.name}>
              <h3>{r.name}</h3>
              <div className="lane"><i className={r.tone} style={{ width: `${(r.time / max) * 82}%` }} /><b>{t.secs(r.time)}</b></div>
              <p>{r.note}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
