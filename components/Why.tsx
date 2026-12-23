"use client";
import type { Quake } from "@/lib/building";
import { G } from "@/lib/motion";
import { useSim } from "@/lib/store";
import { useText } from "@/lib/text";

/** Shaking and load on every floor, side by side, for the quake shown above. */
export default function Why() {
  const t = useText();
  const r = useSim((s) => s.result), quake = useSim((s) => s.config.quake);
  if (!r) return null;
  const n = r.config.floors, ratio = r.shake[n] / r.shake[0];
  const most = Math.max(...r.shake), heaviest = Math.max(...r.shear);
  const tonnes = (v: number) => Math.round(v / G / 1000 / 5) * 5;
  return (
    <section className="why" id="why">
      <div className="wrap">
        <h2>{t.whyTitle}</h2>
        <p className="lead">{t.whyLead}</p>
        <div className="pair">
          <div>
            <table className="floors">
              <thead><tr><th scope="col">{t.whyShake}</th><th scope="col"><span className="sr">{t.levelLabel}</span></th><th scope="col">{t.whyLoad}</th></tr></thead>
              <tbody>
                {Array.from({ length: n + 1 }, (_, k) => n - k).map((f) => (
                  <tr key={f}>
                    <td><span className="left"><b>{t.pga(+r.shake[f].toFixed(2))}</b><i style={{ width: `${(r.shake[f] / most) * 70}%` }} /></span></td>
                    <th scope="row">{f === n ? t.roof : t.level(f + 1, false)}</th>
                    <td>{f < n && <span><i style={{ width: `${(r.shear[f] / heaviest) * 70}%` }} /><b>{t.tonnes(tonnes(r.shear[f]))}</b></span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>{ratio >= 1.2 ? t.whyRoofMore(ratio.toFixed(1)) : `${t.whyRoofLess}${r.collapse ? ` ${t.whyThenFalls}` : ""}`}</p>
          </div>
          <dl>
            {(["near", "fault", "far"] as Quake[]).map((q) => (
              <div key={q} className={q === quake ? "on" : ""}><dt>{t.quakeLong[q][0]}</dt><dd>{t.quakeLong[q][1]}</dd></div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
