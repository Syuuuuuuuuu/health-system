import { translate, useLocale } from "../../lib/i18n";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { ErrorPanel } from "../../ui/ErrorPanel";
import { ApplyBadge } from "./FieldMeta";
import { restartCount, type DiffRow } from "./model";

export interface ReviewDialogProps {
  rows: readonly DiffRow[];
  /** Said above the rows: changes that delete data for good. Apply stays allowed. */
  warnings: readonly string[];
  /** Said above the rows, after a reload. */
  note: string | null;
  error: unknown;
  busy: boolean;
  onApply: () => void;
  onClose: () => void;
}

/** The diff the PATCH will make. A secret shows as set or not set, then new value: never the typed text. */
export function ReviewDialog({ rows, warnings, note, error, busy, onApply, onClose }: ReviewDialogProps) {
  useLocale();
  const restarts = restartCount(rows);
  return (
    <Dialog
      title={translate("Review changes")}
      open
      onClose={onClose}
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            {translate("Cancel")}</Button>
          <Button kind="primary" disabled={busy || rows.length === 0} onClick={onApply}>
            {translate("Apply")}</Button>
        </>
      }
    >
      {note ? <p className="notice">{translate(note)}</p> : null}
      {warnings.map((w) => (
        <p key={w} className="notice warn set-warning">
          {w}
        </p>
      ))}
      {rows.length === 0 ? (
        <p className="muted">{translate("Nothing left to apply.")}</p>
      ) : (
        <table className="set-table set-diff">
          <thead>
            <tr>
              <th scope="col">{translate("Setting")}</th>
              <th scope="col">{translate("Now")}</th>
              <th scope="col">{translate("After")}</th>
              <th scope="col">{translate("Applies")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td>
                  <span>{translate(r.label)}</span> <code className="mono small">{r.name}</code>
                </td>
                <td className="mono">{r.secret ? translate(r.before) : r.before}</td>
                <td className="mono">{r.secret ? translate(r.after) : r.after}</td>
                <td>
                  <ApplyBadge apply={r.apply} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {restarts > 0 ? (
        <p className="muted small">
          {restarts === 1 ? translate("1 change applies") : translate("{0} changes apply", [String(restarts)])} {translate("when each process next starts. Nothing is restarted for you.")}</p>
      ) : null}
      {error ? <ErrorPanel error={error} /> : null}
    </Dialog>
  );
}
