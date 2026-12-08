import { translate, useLocale } from "../../lib/i18n";
import { Link } from "react-router";

import type { Pipeline } from "../../api/types";
import type { Tone } from "../../lib/classify";
import { formatCount } from "../../lib/format";
import { Card } from "../../ui/Card";
import { EmptyState } from "../../ui/EmptyState";
import { Pill } from "../../ui/Pill";

type Source = Pipeline["sources"][number];

/** A source's state in a word: expired tokens and failing pulls first, then off, live or idle. */
export function sourceState(s: Source): { tone: Tone; text: string } {
  const reauth = s.connections["needs_reauth"] ?? 0;
  const active = s.connections["active"] ?? 0;
  if (reauth > 0) return { tone: "bad", text: translate("{0} expired", [formatCount(reauth)]) };
  if (s.broken > 0) return { tone: "warn", text: translate("{0} failing", [formatCount(s.broken)]) };
  if (s.paused_until) return { tone: "warn", text: translate("Paused") };
  if (!s.enabled) return { tone: "off", text: translate("Off") };
  if (active > 0) return { tone: "ok", text: translate("Live") };
  // Records with no connection: app uploads or an import.
  if (s.records > 0) return { tone: "ok", text: translate("Has data") };
  return { tone: "off", text: translate("No connection") };
}

/** Sources on this tenant: the ones turned on, any still holding connections, and any with records. */
export function SourcesCard({ sources }: { sources: readonly Source[] }) {
  useLocale();
  const shown = sources.filter((s) => s.enabled || s.records > 0 || Object.values(s.connections).some((n) => n > 0));
  return (
    <Card title={translate("Sources")} actions={<Link to="/providers">{translate("All providers")}</Link>}>
      {shown.length === 0 ? (
        <EmptyState title={translate("No source on yet")}>{translate("Turn on a provider so users can connect.")}</EmptyState>
      ) : (
        <div className="table-scroll">
          <table className="data-table sources-table" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col">{translate("Source")}</th>
                <th scope="col" className="num">
                  {translate("Connections")}</th>
                <th scope="col" className="num">
                  {translate("Records")}</th>
                <th scope="col">{translate("State")}</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {shown.map((s) => {
                const state = sourceState(s);
                return (
                  <tr key={s.slug} role="row">
                    <td role="cell">{s.name}</td>
                    <td role="cell" className="num" data-label="Connections">{formatCount(s.connections["active"] ?? 0)}</td>
                    <td role="cell" className="num" data-label="Records">{formatCount(s.records)}</td>
                    <td role="cell" data-label="State">
                      <Pill tone={state.tone}>{state.text}</Pill>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
