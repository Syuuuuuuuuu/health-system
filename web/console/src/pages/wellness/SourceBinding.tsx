import { useState } from "react";
import { Link } from "react-router";
import { translate, useLocale } from "../../lib/i18n";
import { useApi, useCanWrite } from "../../session/SessionProvider";
import { Button } from "../../ui/Button";
import { CopyButton } from "../../ui/CopyButton";
import { ErrorPanel } from "../../ui/ErrorPanel";
import { useProvidersQuery } from "../providers/api";
import { userPath } from "../user/api";
import { PersonalAccess } from "./PersonalAccess";

export function SourceBinding({userId}:{userId:string}) {
  useLocale();
  const api=useApi();
  const canWrite=useCanWrite();
  const providers=useProvidersQuery(true);
  const [source,setSource]=useState("");
  const [url,setURL]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<unknown>(null);
  const selected=providers.data?.data.find(p=>p.slug===source);
  const oauth=selected?.kinds.includes("oauth");
  async function authorize() {
    if (!source || !oauth || !canWrite || busy) return;
    setBusy(true);setError(null);setURL("");
    try { const result=await api.send<{authorize_url:string}>("POST",userPath(userId,"connections",source),{});setURL(result.authorize_url); }
    catch(err) { setError(err); }
    finally { setBusy(false); }
  }
  return <section className="wellness-binding" aria-label={translate("Source binding")}>
    <label>{translate("Health data source")}<select className="input" value={source} disabled={busy} onChange={e=>{setSource(e.target.value);setURL("");setError(null);}}>
      <option value="">{translate("Choose a source")}</option>
      {providers.data?.data.map(p=><option key={p.slug} value={p.slug}>{p.name}</option>)}
    </select></label>
    {providers.error ? <ErrorPanel error={providers.error}/> : null}
    {selected && !oauth ? <p>{source==="apple_health" ? translate("Apple Health requires HealthKit permission on the iPhone and uploads from your app using this person's user token. A web API key cannot read the Health app.") : translate("This source requires a device upload or import. Use this person's scoped user token in the corresponding client; no cloud authorization is created here.")}</p> : null}
    {oauth && canWrite ? <Button disabled={busy} onClick={()=>{void authorize();}}>{translate("Create source authorization")}</Button> : null}
    {error ? <ErrorPanel error={error}/> : null}
    {url ? <div><p>{translate("Send this authorization link to the selected person. Creating a link does not mean the source is connected.")}</p><input className="input" aria-label={translate("Authorization link")} value={url} readOnly/><CopyButton text={url}/><Button onClick={()=>{ setURL(""); }}>{translate("Close")}</Button></div> : null}
    <Link to={`/users/${encodeURIComponent(userId)}/connections`}>{translate("View connections and sync freshness")}</Link>
    <PersonalAccess userId={userId}/>
  </section>;
}
