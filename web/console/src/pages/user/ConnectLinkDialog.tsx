import { translate, useLocale } from "../../lib/i18n";
import type { ConnectSession } from "../../api/types";
import { absTime, relTime } from "../../lib/format";
import { Button } from "../../ui/Button";
import { CopyButton } from "../../ui/CopyButton";
import { Dialog } from "../../ui/Dialog";

/** Shows a created link once. The caller holds it in state and drops it when this closes. */
export function ConnectLinkDialog({ session, onClose }: { session: ConnectSession; onClose: () => void }) {
  useLocale();
  return (
    <Dialog
      title={translate("Connection link")}
      open
      onClose={onClose}
      footer={
        <Button kind="primary" onClick={onClose}>
          {translate("Close")}</Button>
      }
    >
      <div className="field">
        <p>{translate("Send this link to the user. They pick their provider and consent with their own account. It is shown once.")}</p>
        <label htmlFor="connect-link">{translate("Link")}</label>
        <div className="secret-row">
          <input
            id="connect-link"
            className="input mono"
            readOnly
            value={session.url}
            onFocus={(e) => {
              e.currentTarget.select();
            }}
          />
          <CopyButton text={session.url} />
        </div>
        <p className="muted">
          {translate("It expires ")}{relTime(session.expires_at)} ({absTime(session.expires_at)}{translate("). Anyone holding it can connect accounts to this user until then.")}</p>
      </div>
    </Dialog>
  );
}
