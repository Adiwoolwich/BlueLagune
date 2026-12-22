/** Konzept 1: Pro-Europa-Inhalt im Pro-Tab (miniHard).
 * BL-21: Pro-Chip oben rechts auf der Karte entfernt; Pro bleibt in der Tab-Leiste.
 * Texte/Varianten/Metrik unverändert aus pro-europa (b3cbeaa, nur DE/EN). Styles nur über var(--bl-*). */
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { proText } from "@/lib/pro-texts";
import { endDateLabel, variantForThisPage } from "@/lib/pro-test";
import { sendProMetric } from "@/lib/pro-metric";
import "@/theme/pro-k1.css";

export function K1ProContent() {
  const lang = useLang();
  const tx = proText(lang);
  const v = variantForThisPage();
  const [done, setDone] = useState(false);
  return (
    <div className="k1-pro-body" data-bl-pro-variant={v}>
      <h2 id="bl-pro-title" className="k1-pro-h">{tx.headline[v]}</h2>
      <ul className="k1-pro-list">{tx.benefits[v].map((b) => <li key={b}>{b}</li>)}</ul>
      <div data-bl-pro-price className="k1-pro-price">
        <p className="k1-pro-price-main">{tx.price}</p>
        <p className="k1-pro-price-note">{tx.preview}</p>
      </div>
      <p className="k1-pro-muted">{tx.honest}</p>
      <p className="k1-pro-muted">{tx.until.replace("{date}", endDateLabel(lang))}</p>
      {done ? (
        <p role="status" className="k1-pro-thanks">{tx.thanks}</p>
      ) : (
        <button type="button" data-bl-pro-cta className="k1-pro-cta" onClick={() => { setDone(true); sendProMetric("pro_interest", v); }}>{tx.cta}</button>
      )}
      <dl className="k1-pro-faq">
        {tx.faq.map(([q, a]) => (
          <div key={q}><dt>{q}</dt><dd>{a}</dd></div>
        ))}
      </dl>
    </div>
  );
}
