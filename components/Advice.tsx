"use client";
import { useText } from "@/lib/text";

export default function Advice() {
  const t = useText();
  return (
    <section className="advice" id="plan">
      <div className="wrap">
        <h2>{t.planTitle}</h2>
        <div className="steps">
          {t.steps.map(([title, items]) => (
            <div key={title}>
              <h3>{title}</h3>
              <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
