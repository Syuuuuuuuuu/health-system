import { translate, useLocale } from "../../lib/i18n";
import type { Setting } from "../../api/types";

const SOURCE: Record<Setting["source"], string> = { env: "Environment", console: "Console", default: "Default" };
const APPLY: Record<Setting["apply"], string> = { live: "Live", restart: "Restart", bootstrap: "Bootstrap" };

export function SourceBadge({ source }: { source: Setting["source"] }) {
  useLocale();
  return <span className={`set-badge set-source ${source}`}>{translate(SOURCE[source])}</span>;
}

export function ApplyBadge({ apply }: { apply: Setting["apply"] }) {
  useLocale();
  return <span className={`set-badge set-apply ${apply}`}>{translate(APPLY[apply])}</span>;
}

function bounds(s: Setting): string | null {
  if (s.min !== null && s.max !== null) return translate("{0} to {1}", [s.min, s.max]);
  if (s.min !== null) return translate("at least {0}", [s.min]);
  if (s.max !== null) return translate("at most {0}", [s.max]);
  return null;
}

/** The variable, where its value comes from, when a change applies, and the default. */
export function FieldMeta({ setting: s, changed }: { setting: Setting; changed: boolean }) {
  useLocale();
  const range = s.type === "int" ? bounds(s) : null;
  return (
    <>
      <div className="set-meta">
        <code className="mono">{s.name}</code>
        <SourceBadge source={s.source} />
        <ApplyBadge apply={s.apply} />
        {changed ? <span className="set-badge set-edited">{translate("Edited")}</span> : null}
      </div>
      {s.help ? <p className="set-help">{translate(s.help)}</p> : null}
      <p className="set-default">
        {s.default !== "" ? (
          <>
            {translate("Default ")}<code className="mono">{s.default}</code>
          </>
        ) : s.default_note ? (
          <>
            {translate("Default: ")}<span>{translate(s.default_note)}</span>
          </>
        ) : (
          translate("No default")
        )}
        {range ? (
          <>
            {" "}
            <span className="set-sep">|</span> {translate("Range ")}<span className="mono">{range}</span>
          </>
        ) : null}
        {s.type === "list" ? <span className="set-sep"> {translate("| comma separated")}</span> : null}
      </p>
    </>
  );
}
