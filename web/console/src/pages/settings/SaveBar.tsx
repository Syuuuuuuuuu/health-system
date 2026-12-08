import { translate, useLocale } from "../../lib/i18n";
import { Button } from "../../ui/Button";

export interface SaveBarProps {
  count: number;
  restarts: number;
  blocked: boolean;
  onDiscard: () => void;
  onReview: () => void;
}

/** What the draft holds, Discard and Review. Rendered only for a session that can write, with a draft. */
export function SaveBar({ count, restarts, blocked, onDiscard, onReview }: SaveBarProps) {
  useLocale();
  return (
    <section className="set-savebar" aria-label={translate("Unsaved changes")}>
      <p>
        <strong>{count === 1 ? translate("1 unsaved change") : translate("{0} unsaved changes", [String(count)])}</strong>
        {restarts > 0 ? <span className="set-badge set-apply restart">{restarts === 1 ? translate("1 needs a restart") : translate("{0} need a restart", [String(restarts)])}</span> : null}
        {blocked ? <span className="set-error">{translate("Fix the marked fields first.")}</span> : null}
      </p>
      <div className="set-savebar-r">
        <Button kind="ghost" onClick={onDiscard}>
          {translate("Discard")}</Button>
        <Button kind="primary" disabled={blocked} onClick={onReview}>
          {translate("Review")}</Button>
      </div>
    </section>
  );
}
