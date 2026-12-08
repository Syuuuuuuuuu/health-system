import { translate, useLocale } from "../../lib/i18n";
import type { ProcessHeartbeat } from "../../api/types";

/** The processes that run on older settings: behind (restart) or stale (live). None: nothing. */
export function ProcessesBanner({ processes }: { processes: readonly ProcessHeartbeat[] }) {
  useLocale();
  const late = processes.filter((p) => p.behind || p.stale);
  if (late.length === 0) return null;
  return (
    <section className="notice warn set-banner" aria-labelledby="set-banner-h">
      <h2 id="set-banner-h" className="set-banner-h">
        {translate("Processes not on the current settings")}</h2>
      <p className="muted small">
        {translate("Behind: started before the last change to a restart setting. Stale: has not picked up the last live change for over a minute.")}</p>
      <table className="set-table">
        <thead>
          <tr>
            <th scope="col">{translate("Host")}</th>
            <th scope="col">{translate("Roles")}</th>
            <th scope="col">{translate("Version")}</th>
            <th scope="col">{translate("State")}</th>
            <th scope="col">{translate("Skipped")}</th>
            <th scope="col">{translate("Reload error")}</th>
          </tr>
        </thead>
        <tbody>
          {late.map((p) => (
            <tr key={p.id}>
              <td className="mono">{p.host}</td>
              <td>{p.roles.join(", ")}</td>
              <td className="mono">{p.version}</td>
              <td>
                {p.behind ? <span className="set-badge set-apply restart">{translate("behind")}</span> : null}
                {p.stale ? <span className="set-badge set-apply restart">{translate("stale")}</span> : null}
              </td>
              <td>
                {p.skipped.map((n, i) => (
                  <span key={n}>
                    {i > 0 ? ", " : null}
                    <code className="mono">{n}</code>
                  </span>
                ))}
              </td>
              <td>{p.reload_error ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
