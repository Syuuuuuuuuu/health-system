import { useState } from "react";
import { Link } from "react-router";
import { translate, useLocale } from "../../lib/i18n";
import { useApi, useCanWrite } from "../../session/SessionProvider";
import { Button } from "../../ui/Button";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { ErrorPanel } from "../../ui/ErrorPanel";
import type { AISettings } from "./types";

export function AISettingsPanel() {
  useLocale();
  const api=useApi();
  const canWrite=useCanWrite();
  const [settings,setSettings]=useState<AISettings|null>(null);
  const [model,setModel]=useState("");
  const [apiKey,setAPIKey]=useState("");
  const [enabled,setEnabled]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<unknown>(null);
  const [saved,setSaved]=useState(false);
  const [forget,setForget]=useState(false);
  async function load() {
    setBusy(true);setError(null);
    try { const v=await api.get<AISettings>("/v1/wellness/ai");setSettings(v);setModel(v.model);setEnabled(v.enabled); }
    catch(err) { setError(err); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!canWrite || busy) return;
    setBusy(true);setError(null);setSaved(false);
    const key=apiKey;setAPIKey("");
    try { setSettings(await api.send<AISettings>("PUT","/v1/wellness/ai",{provider:"openai",model:model.trim(),api_key:key,enabled}));setSaved(true); }
    catch(err) { setError(err); }
    finally { setBusy(false); }
  }
  return <section>
    <h3>{translate("AI service binding")}</h3>
    <p>{translate("AI credentials are separate from device connections. Saving a service does not authorize sharing anyone's health data.")}</p>
    <Link to="/health">{translate("Open personal health portal")}</Link>
    <Button disabled={busy} onClick={()=>{void load();}}>{translate("Load AI settings")}</Button>
    {error ? <ErrorPanel error={error}/> : null}
    {settings ? <form autoComplete="off" onSubmit={e=>{e.preventDefault();void save();}}>
      <p>{translate("AI provider")}: OpenAI</p>
      <div className="wellness-controls">
        <label>{translate("AI model identifier")}<input className="input" required maxLength={128} value={model} disabled={!canWrite || busy} onChange={e=>{ setModel(e.target.value); }}/></label>
        {canWrite ? <label>{translate("AI API key")}<input className="input" required type="password" autoComplete="off" maxLength={512} value={apiKey} disabled={busy} onChange={e=>{ setAPIKey(e.target.value); }}/></label> : null}
        <label className="check"><input type="checkbox" checked={enabled} disabled={!canWrite || busy} onChange={e=>{ setEnabled(e.target.checked); }}/>{translate("Allow user-requested AI reports")}</label>
        {canWrite ? <Button type="submit" disabled={busy || !apiKey || !model.trim()}>{translate("Save AI service")}</Button> : null}
        {canWrite && settings.configured ? <Button kind="danger" disabled={busy} onClick={()=>{ setForget(true); }}>{translate("Forget AI service")}</Button> : null}
      </div>
      {saved ? <p role="status">{translate("Saved encrypted. The API key and model have not been tested against the provider.")}</p> : null}
    </form> : null}
    {forget ? <ConfirmDialog title={translate("Forget AI service?")} body={translate("This removes the saved AI key and stops new reports. Existing health readings are unchanged.")} confirmLabel={translate("Forget AI service")} danger onClose={()=>{ setForget(false); }} onConfirm={async()=>{await api.send("DELETE","/v1/wellness/ai");setSettings(null);setAPIKey("");setSaved(false);}}/> : null}
  </section>;
}
