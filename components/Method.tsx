"use client";
import { useSim } from "@/lib/store";
import { useText } from "@/lib/text";

/** In the same order as `sourceNames` in lib/text.ts. */
const LINKS = [
  "https://iisee.kenken.go.jp/syndb/data/MEE24709_Shariar_Synopsis-edb.pdf",
  "https://www.wcee.nicee.org/wcee/article/16WCEE/WCEE2017-540.pdf",
  "https://bulletin.nzsee.org.nz/index.php/bnzsee/article/view/1718/1522",
  "https://www.conservation.ca.gov/cgs/documents/program-smi/seminar/smip12/P1_Paper_Fathali_Lizundia.pdf",
  "https://link.springer.com/article/10.1007/s10518-020-00904-1",
  "https://www.mdpi.com/2075-5309/16/6/1140",
  "https://arxiv.org/abs/1712.06183",
  "https://iisee.kenken.go.jp/syndb/data/200810201ddd4884.pdf",
  "https://en.prothomalo.com/bangladesh/fuou5hewiu",
  "https://en.wikipedia.org/wiki/2025_Bangladesh_earthquake",
  "https://www.nist.gov/publications/movement-stairs-during-building-evacuations",
  "https://nist.gov/publications/stair-evacuation-older-adults-and-people-mobility-impairments",
  "https://www.cdc.gov/earthquakes/safety/stay-safe-during-an-earthquake.html",
  "https://www.ifrc.org/sites/default/files/2021-06/13-EARTHQUAKE-HR.pdf",
];

export default function Method() {
  const t = useText(), own = useSim((s) => s.own);
  const method = own ? [t.ownLead, ...t.method.slice(1)] : t.method;
  const lines = (from: number, to: number) => method.slice(from, to).map(([lead, rest]) => <p key={lead}><b>{lead}</b> {rest}</p>);
  return (
    <footer className="method" id="method">
      <div className="wrap">
        <h2>{t.methodTitle}</h2>
        <div className="cols">
          <div>{lines(0, 3)}</div>
          <div>{lines(3, 5)}</div>
          <div>
            <h3>{t.sources}</h3>
            <ul>{LINKS.map((href, i) => <li key={href}><a href={href}>{t.sourceNames[i]}</a></li>)}</ul>
          </div>
        </div>
        <p className="maker">{t.madeBy} <a href="https://studio.sudeeptobose.com" target="_blank" rel="noopener" lang="en" translate="no">Sudeepto Bose, Really Tired Studios</a></p>
      </div>
    </footer>
  );
}
