import { useState } from "react";
import { Link } from "react-router";
import type { UserListItem } from "../../api/types";
import { translate, useLocale } from "../../lib/i18n";
import { usePreviewMode, useSession } from "../../session/SessionProvider";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { ErrorPanel } from "../../ui/ErrorPanel";
import { useUsersQuery } from "../users/api";
import { HealthPanel } from "./HealthPanel";
import { SourceBinding } from "./SourceBinding";
import { AISettingsPanel } from "./AISettingsPanel";

export function HealthOverview() {
  const {session}=useSession();
  return <HealthSelector key={session?.acting_tenant.id}/>;
}

function HealthSelector() {
  useLocale();
  const preview=usePreviewMode();
  const [userId,setUserId]=useState(preview ? "preview-person-one" : "");
  const [cursor,setCursor]=useState<string|undefined>();
  const [search,setSearch]=useState("");
  const users=useUsersQuery(cursor,search);
  const people: readonly UserListItem[]=users.data?.data ?? [];
  return <Card title="Health overview">
    <p>{translate("Choose a person before viewing health data or binding a source. Device access and AI services are separate.")}</p>
    <div className="wellness-controls">
      <label>{translate("Find exact external ID")}<input className="input" value={search} onChange={e=>{setSearch(e.target.value);setCursor(undefined);setUserId("");}}/></label>
      <label>{translate("Health user")}<select className="input" value={userId} disabled={users.isFetching} onChange={e=>{ setUserId(e.target.value); }}>
        <option value="">{translate("Choose a person")}</option>
        {!users.isPlaceholderData ? people.filter(u=>u.status==="active").map(u=><option key={u.id} value={u.id}>{u.external_ref ?? u.id}</option>) : null}
      </select></label>
      {cursor ? <Button onClick={()=>{setCursor(undefined);setUserId("");}}>{translate("First page")}</Button> : null}
      {users.data?.next_cursor ? <Button disabled={users.isFetching} onClick={()=>{setCursor(users.data.next_cursor ?? undefined);setUserId("");}}>{translate("Next page")}</Button> : null}
    </div>
    {users.error ? <ErrorPanel error={users.error}/> : null}
    <AISettingsPanel/>
    {userId ? <div key={userId}>
      <Link to={`/users/${encodeURIComponent(userId)}/health`}>{translate("Open health profile")}</Link>
      <SourceBinding userId={userId}/>
      <HealthPanel userId={userId}/>
    </div> : null}
  </Card>;
}
