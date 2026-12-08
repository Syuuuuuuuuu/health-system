import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { HealthSummary } from "./types";
import { translate, useLocale } from "../../lib/i18n";
import { useApi } from "../../session/SessionProvider";
import { Button } from "../../ui/Button";
import { ErrorPanel } from "../../ui/ErrorPanel";
import { Skeleton } from "../../ui/Skeleton";
import { userPath } from "../user/api";
import "./wellness.css";

const metricLabels: Record<string,string> = {step_count:"Steps",active_energy_kcal:"Active energy",sleep_hours:"Main sleep",resting_heart_rate:"Resting heart rate",hrv_sdnn:"HRV (SDNN)",logged_energy_kcal:"Recorded food energy",logged_protein_g:"Recorded protein"};
const number = (value:number|null) => value===null ? "—" : Number(value.toFixed(1)).toLocaleString();

export function HealthPanel({userId}:{userId:string}) {
  useLocale();
  const api=useApi();
  const [days,setDays]=useState(30);
  const summary=useQuery({queryKey:["user",userId,"wellness",days],queryFn:()=>api.get<HealthSummary>(userPath(userId,"wellness"),{days}),gcTime:0,refetchInterval:60000,retry:false});
  return <section aria-label={translate("Health trends")}>
    <div className="wellness-controls">
      <label>{translate("Observation window")} <select className="input" value={days} onChange={e=>{ setDays(Number(e.target.value)); }}>
        <option value={7}>{translate("7 days")}</option><option value={30}>{translate("30 days")}</option>
      </select></label>
      <Button disabled={summary.isFetching} onClick={()=>{void summary.refetch();}}>{translate("Refresh health data")}</Button>
    </div>
    {summary.isPending ? <Skeleton count={3}/> : null}
    {summary.error ? <ErrorPanel error={summary.error}/> : null}
    {summary.data ? <HealthReadings summary={summary.data} stale={summary.isError}/> : null}
  </section>;
}

export function HealthReadings({summary,stale=false}:{summary:HealthSummary;stale?:boolean}) {
  useLocale();
  return <div className="wellness-summary">
    <p role="note">{translate("Wellness trends only. Not medical diagnosis, disease prediction or emergency monitoring.")}</p>
    {stale ? <p role="alert">{translate("Refresh failed. The readings below may be outdated.")}</p> : null}
    <p className="muted">{translate("Summary generated")}: <time>{summary.generated_at}</time> · <span>{summary.timezone}</span></p>
    <p className="muted">{translate("Generation time is not measurement time. Today's readings may be incomplete; missing is not zero.")}</p>
    <div className="wellness-grid">
      {summary.metrics.map(m=><article className="wellness-metric" key={m.name}>
        <h3>{translate(metricLabels[m.name] ?? m.name)}</h3>
        <p className="wellness-value">{m.latest_value===null ? translate("No observations") : `${number(m.latest_value)} ${m.unit}`}</p>
        <p>{translate("Latest observation day")}: {m.latest_date || "—"}</p>
        <p>{translate("Observed days")}: {m.days} · {translate("Coverage")}: {Math.round(m.coverage*100)}%</p>
        <p>{translate("Recent completed-week average")}: {number(m.recent_mean)} {m.unit}</p>
        <p>{translate("Week-on-week change")}: {m.change_percent===null ? translate("Insufficient history") : `${number(m.change_percent)}%`}</p>
        <details><summary>{translate("Daily observations and sources")}</summary><table className="wellness-table"><thead><tr><th>{translate("Date")}</th><th>{translate("Value")}</th><th>{translate("Source")}</th></tr></thead><tbody>
          {m.points.map(p=><tr key={p.date}><td>{p.date}</td><td>{number(p.value)} {m.unit}</td><td>{p.source}</td></tr>)}
        </tbody></table></details>
      </article>)}
    </div>
    <h3>{translate("Exploratory activity outlook")}</h3>
    <p>{translate("A mathematical extension of recorded steps, not a health outcome prediction. Ranges are heuristic, not confidence intervals.")}</p>
    {summary.forecasts.length===0 ? <p>{translate("No estimate: at least 14 consecutive completed days are required; choose the 30-day view.")}</p> : <table className="wellness-table"><thead><tr><th>{translate("Date")}</th><th>{translate("Estimated steps")}</th><th>{translate("Exploratory range")}</th></tr></thead><tbody>
      {summary.forecasts.flatMap(f=>f.points.map(p=><tr key={`${f.metric}-${p.date}`}><td>{p.date}</td><td>{number(p.value)}</td><td>{number(p.lower)}–{number(p.upper)}</td></tr>))}
    </tbody></table>}
    <details><summary>{translate("Data limitations")}</summary><ul>{summary.limitations.map(l=><li key={l}>{translate(l)}</li>)}</ul></details>
  </div>;
}
