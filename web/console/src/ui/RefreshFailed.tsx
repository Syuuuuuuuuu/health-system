import { translate, useLocale } from "../lib/i18n";
import { errorLine } from "../lib/errorText";
import { Button } from "./Button";
import { Icon } from "./Icon";

/**
 * A refresh that failed while the page still shows what it loaded before:
 * says so, and how old that is, instead of letting old figures pass as live.
 */
export function RefreshFailed({ error, updatedAt, onRetry, busy }: { error: unknown; updatedAt: number; onRetry: () => void; busy: boolean }) {
  useLocale();
  const when = updatedAt > 0 ? new Date(updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;
  return (
    <div className="notice-bar" role="status">
      <Icon name="alert" size="sm" />
      <p>
        {translate("Could not refresh: {0}", [errorLine(error, "the request failed.")])}
        {when ? translate(" What you see is from {0}.", [when]) : null}
      </p>
      <Button size="sm" onClick={onRetry} disabled={busy} aria-busy={busy}>
        {busy ? translate("Trying again") : translate("Try again")}
      </Button>
    </div>
  );
}
