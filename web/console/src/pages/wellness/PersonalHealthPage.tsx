import { useEffect, useState } from "react";
import type { ApiClient } from "../../api/client";
import { translate, useLocale } from "../../lib/i18n";
import { useApi, usePreviewMode } from "../../session/SessionProvider";
import { PreviewNotice } from "../../session/PreviewNotice";
import { BASENAME } from "../../lib/basename";
import { Button } from "../../ui/Button";
import { ErrorPanel } from "../../ui/ErrorPanel";
import { HealthReadings } from "./HealthPanel";
import type { AISettings, HealthReport, HealthSummary } from "./types";

// Credentials and reports live only in the mounted page, never in URLs,
// browser storage, the console session or the shared query/mutation cache.
export function PersonalHealthPage() {
  useLocale();
  const preview=usePreviewMode();
  const [draft,setDraft]=useState("");
  const [token,setToken]=useState("");
  const [invalid,setInvalid]=useState(false);
  return <main className="page">
    {preview ? <PreviewNotice/> : null}
    <h1>{translate("Personal health")}</h1>
    {preview || token ? <PersonalSession key={token} token={token} leave={()=>{ setToken(""); }}/> : <form autoComplete="off" onSubmit={e=>{
      e.preventDefault();
      const value=draft.trim();setDraft("");
      if (!/^ohs_ut_[A-Za-z0-9]{43}$/.test(value)) {setInvalid(true);return;}
      setInvalid(false);setToken(value);
    }}>
      <p>{translate("Use your own short-lived read token. This entry does not accept administrator keys and does not yet provide password registration.")}</p>
      {import.meta.env.DEV ? <p><a href={`${BASENAME}/health?preview=1`}>跳过令牌，预览个人健康（演示数据）</a></p> : null}
      <label>{translate("Personal access token")}<input className="input" type="password" autoComplete="off" value={draft} onChange={e=>{ setDraft(e.target.value); }}/></label>
      <Button type="submit">{translate("View my health")}</Button>
      {invalid ? <p role="alert">{translate("Use a user read token, not a tenant administrator key.")}</p> : null}
    </form>}
  </main>;
}

async function personalRequest<T>(api:ApiClient,token:string,path:string,body?:unknown):Promise<T> {
  return (await api.request<T>(body===undefined ? "GET" : "POST",path,{anonymous:true,headers:token ? {Authorization:`Bearer ${token}`} : {},body})).data;
}

function PersonalSession({token,leave}:{token:string;leave:()=>void}) {
  useLocale();
  const api=useApi();
  const preview=usePreviewMode();
  const [summary,setSummary]=useState<HealthSummary|null>(null);
  const [settings,setSettings]=useState<AISettings|null>(null);
  const [error,setError]=useState<unknown>(null);
  const [aiError,setAIError]=useState<unknown>(null);
  const [consent,setConsent]=useState(false);
  const [report,setReport]=useState<HealthReport|null>(null);
  const [busy,setBusy]=useState(false);
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    let active=true;
    void personalRequest<HealthSummary>(api,token,"/v1/me/wellness").then(v=>{if(active){setSummary(v);setError(null);}}).catch((err:unknown)=>{if(active)setError(err);});
    void personalRequest<AISettings>(api,token,"/v1/me/wellness/ai").then(v=>{if(active){setSettings(v);setConsent(false);setAIError(null);}}).catch((err:unknown)=>{if(active){setSettings(null);setAIError(err);}});
    if (preview && import.meta.env.DEV) {
      void import("../../session/preview-data").then(({PREVIEW_REPORT})=>{if(active)setReport(PREVIEW_REPORT);}).catch((err:unknown)=>{if(active)setAIError(err);});
    }
    return ()=>{active=false;};
  },[api,token,refresh,preview]);
  async function analyze() {
    if (!consent || !settings?.enabled || !summary || busy) return;
    setBusy(true);setReport(null);setAIError(null);setConsent(false);
    try { setReport(await personalRequest<HealthReport>(api,token,"/v1/me/wellness/analysis",{consent:true,revision:settings.revision})); }
    catch(err) { setAIError(err); }
    finally { setBusy(false); }
  }
  return <>
    <div className="wellness-controls">{!preview ? <Button onClick={leave}>{translate("Leave personal health")}</Button> : null}<Button disabled={busy} onClick={()=>{setConsent(false);setSettings(null);setReport(null);setRefresh(v=>v+1);}}>{translate("Refresh health data")}</Button></div>
    {error ? <ErrorPanel error={error}/> : null}
    {summary ? <HealthReadings summary={summary} stale={error!==null}/> : null}
    <section>
      <h2>{translate("AI wellness analysis")}</h2>
      {aiError ? <ErrorPanel error={aiError}/> : null}
      {settings?.enabled && settings.configured ? <>
        <p>{translate("AI provider")}: <span>{settings.provider}</span> · {translate("Model")}: <span>{settings.model}</span></p>
        <p>{translate("Only this person's bounded health summary is shared. No names, device identifiers or raw time series are sent. Reports are not saved here. Provider retention policies still apply.")}</p>
        <label className="check"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>{ setConsent(e.target.checked); }}/>{translate("I authorize sending my health summary to the displayed AI provider for this report only.")}</label>
        <Button disabled={!consent || !summary || busy} onClick={()=>{void analyze();}}>{translate("Generate AI wellness report")}</Button>
      </> : <p>{translate("AI is not enabled. Your health readings remain available without AI.")}</p>}
      {report ? <article><p role="note">{translate("AI output may be wrong. Discuss persistent concerns with a clinician; do not wait for this system in an emergency.")}</p><p>{report.generated_at} · {report.model}</p><div className="wellness-report">{report.text}</div><details><summary>{translate("Data limitations")}</summary><ul>{report.limitations.map(l=><li key={l}>{translate(l)}</li>)}</ul></details></article> : null}
    </section>
  </>;
}
