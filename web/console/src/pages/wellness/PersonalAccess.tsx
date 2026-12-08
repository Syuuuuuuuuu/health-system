import { useState } from "react";
import { translate, useLocale } from "../../lib/i18n";
import { useApi, useCanWrite } from "../../session/SessionProvider";
import { Button } from "../../ui/Button";
import { ErrorPanel } from "../../ui/ErrorPanel";
import { SecretOnce } from "../../ui/SecretOnce";
import { userPath } from "../user/api";

export function PersonalAccess({ userId }: { userId: string }) {
  useLocale();
  const api = useApi();
  const canWrite = useCanWrite();
  const [issued, setIssued] = useState<{ token: string; expires_at: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function mint(scope: "read" | "upload") {
    if (!canWrite || busy) return;
    setBusy(true);
    setError(null);
    try {
      setIssued(await api.send<{ token: string; expires_at: string }>("POST", userPath(userId, "tokens"), { scopes: [scope], ttl_seconds: 3600 }));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (!canWrite) return null;
  return <section>
    <p>{translate("Issue access only for this person. Read access opens the personal health page; upload access belongs in the device app. Tokens expire after one hour and are not renewed automatically.")}</p>
    <div className="wellness-controls">
      <Button disabled={busy} onClick={() => { void mint("read"); }}>{translate("Create one-hour read token")}</Button>
      <Button disabled={busy} onClick={() => { void mint("upload"); }}>{translate("Create one-hour upload token")}</Button>
    </div>
    {error ? <ErrorPanel error={error}/> : null}
    {issued ? <SecretOnce title={translate("Personal access token")} label={translate("Personal access token")} value={issued.token}
      intro={translate("Give this secret only to the selected person through a secure channel. Expires at {0}.", [issued.expires_at])}
      onDone={() => { setIssued(null); }}/> : null}
  </section>;
}
