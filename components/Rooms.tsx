"use client";
import { useMemo } from "react";
import { BALCONIES, COLUMNS, DEPTH, FLAT_WALLS, WIDTH } from "@/lib/building";
import { BAND_COLOR } from "@/lib/colors";
import { roomRisks, RUNS } from "@/lib/risk";
import { useSim } from "@/lib/store";
import { Text, useText } from "@/lib/text";

export default function Rooms() {
  const t = useText();
  const config = useSim((s) => s.config), odds = useSim((s) => s.odds), floor = useSim((s) => s.floor), pick = useSim((s) => s.pick);
  const risks = useMemo(() => (odds?.ready && floor > 0 ? roomRisks(config, odds, floor) : []), [odds, config, floor]);
  const best = risks[0];
  const level = floor + 1;
  return (
    <section className="rooms" id="rooms">
      <div className="wrap">
        <h2>{t.roomsTitle}</h2>
        <p className="lead">
          {t.roomsLead}
        </p>
        <div className="grid">
          <div className="tower" role="group" aria-label={t.levelLabel}>
            {Array.from({ length: config.floors }, (_, i) => config.floors - 1 - i).map((f) => {
              const n = Math.round((odds?.crushed[f] ?? 0) * RUNS);
              return (
                <button key={f} disabled={f === 0} aria-pressed={f === floor} onClick={() => pick(f)}>
                  <b>{t.level(f + 1, f === config.floors - 1)}</b>
                  <span>{t.crushed(odds?.ready ? String(n) : "…", RUNS, f === 0 ? t.groundUse[config.ground] : "")}</span>
                  <i style={{ width: `${(n / RUNS) * 100}%` }} />
                </button>
              );
            })}
          </div>
          <Plan risks={risks} t={t} />
          <div className="verdict">
            {best ? (
              <>
                <h3>{best.band === "higher" ? t.noneTitle : t.bestTitle(t.rooms[best.room.id][0], level)}</h3>
                <p>{best.band === "higher" ? t.noneBody(t.rooms[best.room.id][0]) : t.rooms[best.room.id][1]} {t.onlyIf}</p>
                <ol>
                  {risks.map((r) => (
                    <li key={r.room.id}>
                      <i style={{ background: BAND_COLOR[r.band] }} />
                      <span><b>{t.rooms[r.room.id][0]}</b> {t.band[r.band]}<small>{t.rooms[r.room.id][1]}</small></span>
                    </li>
                  ))}
                </ol>
              </>
            ) : <p>{t.running(RUNS)}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

function Plan({ risks, t }: { risks: ReturnType<typeof roomRisks>; t: Text }) {
  const y = (z: number) => DEPTH - z;
  return (
    <svg viewBox="-0.6 -0.6 15.6 14" className="plan" role="img" aria-label={t.planLabel}>
      {BALCONIES.map((b, i) => <rect key={i} x={b.x1} y={y(b.z2)} width={b.x2 - b.x1} height={b.z2 - b.z1} fill="#fff" stroke="#12302a" strokeWidth={0.06} />)}
      {risks.map(({ room: r, band }) => {
        const w = r.x2 - r.x1, h = r.z2 - r.z1;
        const dark = band === "medium";
        return (
          <g key={r.id}>
            <rect x={r.x1} y={y(r.z2)} width={w} height={h} fill={BAND_COLOR[band]} />
            <text x={r.x1 + w / 2} y={y(r.z2) + 0.75} textAnchor="middle" fontSize={0.48} fontWeight={600} fill={dark ? "#12302a" : "#fff"}>{t.rooms[r.id][2] ?? t.rooms[r.id][0]}</text>
          </g>
        );
      })}
      {FLAT_WALLS.map((w) => {
        const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1), ux = (w.x2 - w.x1) / len, uz = (w.z2 - w.z1) / len;
        return (
          <g key={w.id}>
            <line x1={w.x1} y1={y(w.z1)} x2={w.x2} y2={y(w.z2)} stroke="#12302a" strokeWidth={w.thickness} strokeLinecap="square" />
            {w.openings.map((o, i) => {
              const a = o.at - o.width / 2, b = o.at + o.width / 2;
              return <line key={i} x1={w.x1 + ux * a} y1={y(w.z1 + uz * a)} x2={w.x1 + ux * b} y2={y(w.z1 + uz * b)} stroke={o.kind === "window" ? "#cfe6de" : "#fff"} strokeWidth={w.thickness * (o.kind === "window" ? 0.5 : 1.05)} />;
            })}
          </g>
        );
      })}
      {COLUMNS.map((c) => <rect key={c.id} x={c.x - c.bx / 2 - 0.05} y={y(c.z) - c.bz / 2 - 0.05} width={c.bx + 0.1} height={c.bz + 0.1} fill="#12302a" />)}
      {risks.filter((r) => r.room.id !== "stairs").map(({ room, spot }) => <circle key={room.id} cx={spot.x} cy={y(spot.z)} r={0.24} fill="none" stroke="#fff" strokeWidth={0.11} />)}
      <text x={WIDTH / 2} y={12.95} textAnchor="middle" fontSize={0.48} fill="#12302a">{t.road}</text>
    </svg>
  );
}
