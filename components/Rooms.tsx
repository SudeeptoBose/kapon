"use client";
import { useMemo } from "react";
import { Plan as Floor } from "@/lib/building";
import { BAND_COLOR } from "@/lib/colors";
import { roomRisks, RUNS } from "@/lib/risk";
import { useSim } from "@/lib/store";
import { roomName, roomNote, Text, useText } from "@/lib/text";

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
          <Plan plan={config.plan} risks={risks} t={t} />
          <div className="verdict">
            {best ? (
              <>
                <h3>{best.band === "higher" ? t.noneTitle : t.bestTitle(roomName(t, best.room), level)}</h3>
                <p>{best.band === "higher" ? t.noneBody(roomName(t, best.room)) : roomNote(t, config.plan, best.room)} {t.onlyIf}</p>
                <ol>
                  {risks.map((r) => (
                    <li key={r.room.id}>
                      <i style={{ background: BAND_COLOR[r.band] }} />
                      <span><b>{roomName(t, r.room)}</b> {t.band[r.band]}<small>{roomNote(t, config.plan, r.room)}</small></span>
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

/** Seen from above with the road at the bottom, so x runs from right to left. */
function Plan({ plan, risks, t }: { plan: Floor; risks: ReturnType<typeof roomRisks>; t: Text }) {
  const { width, depth } = plan, font = Math.max(width, depth) / 30;
  const x = (v: number) => width - v, y = (z: number) => depth - z;
  return (
    <svg viewBox={`-0.6 -0.6 ${width + 1.2} ${depth + 2.9}`} className="plan" role="img" aria-label={t.planLabel}>
      {plan.balconies.map((b, i) => <rect key={i} x={x(b.x2)} y={y(b.z2)} width={b.x2 - b.x1} height={b.z2 - b.z1} fill="#fff" stroke="#12302a" strokeWidth={0.06} />)}
      {risks.map(({ room: r, band }) => {
        const w = r.x2 - r.x1, h = r.z2 - r.z1, name = roomName(t, r, true);
        const upright = h > w * 1.4 && name.length * font * 0.55 > w;
        const cx = x(r.x1 + w / 2), cy = upright ? y(r.z1 + h / 2) : y(r.z2) + Math.min(0.75, h / 2);
        return (
          <g key={r.id}>
            <rect x={x(r.x2)} y={y(r.z2)} width={w} height={h} fill={BAND_COLOR[band]} />
            <text x={cx} y={cy} transform={upright ? `rotate(-90 ${cx} ${cy})` : undefined} textAnchor="middle" fontSize={Math.min(font, ((upright ? h : w) / name.length) * 1.7)} fontWeight={600} fill={band === "medium" ? "#12302a" : "#fff"}>{name}</text>
          </g>
        );
      })}
      {plan.walls.walled.map((w) => {
        const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1), ux = (w.x2 - w.x1) / len, uz = (w.z2 - w.z1) / len;
        return (
          <g key={w.id}>
            <line x1={x(w.x1)} y1={y(w.z1)} x2={x(w.x2)} y2={y(w.z2)} stroke="#12302a" strokeWidth={w.thickness} strokeLinecap="square" />
            {w.openings.map((o, i) => {
              const a = o.at - o.width / 2, b = o.at + o.width / 2;
              return <line key={i} x1={x(w.x1 + ux * a)} y1={y(w.z1 + uz * a)} x2={x(w.x1 + ux * b)} y2={y(w.z1 + uz * b)} stroke={o.kind === "window" ? "#cfe6de" : "#fff"} strokeWidth={w.thickness * (o.kind === "window" ? 0.5 : 1.05)} />;
            })}
          </g>
        );
      })}
      {plan.columns.map((c) => <rect key={c.id} x={x(c.x) - c.bx / 2 - 0.05} y={y(c.z) - c.bz / 2 - 0.05} width={c.bx + 0.1} height={c.bz + 0.1} fill="#12302a" />)}
      {risks.filter((r) => r.room.kind !== "stairs").map(({ room, spot }) => <circle key={room.id} cx={x(spot.x)} cy={y(spot.z)} r={0.24} fill="none" stroke="#fff" strokeWidth={0.11} />)}
      <text x={width / 2} y={depth + 2} textAnchor="middle" fontSize={font} fill="#12302a">{t.road}</text>
    </svg>
  );
}
