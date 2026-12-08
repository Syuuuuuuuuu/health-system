import { translate, useLocale } from "../../lib/i18n";
import { useMemo, useState } from "react";

import type { UserConnection } from "../../api/types";
import { classifyConnection, classifyFreshness } from "../../lib/classify";
import { absTime, humanize, providerLabel, relTime } from "../../lib/format";
import { useCanWrite } from "../../session/SessionProvider";
import { Button } from "../../ui/Button";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { DataTable, type Column } from "../../ui/DataTable";
import { EmptyState } from "../../ui/EmptyState";
import { ErrorPanel } from "../../ui/ErrorPanel";
import { Pill } from "../../ui/Pill";
import { useToast } from "../../ui/Toast";
import { useConnectionsQuery, useDisconnect, useFreshnessQuery, useSyncNow, userPath } from "./api";
import { useTabInspect } from "./inspect";
import { Skeleton } from "../../ui/Skeleton";

type Action = { kind: "sync" | "disconnect"; provider: string };

export function ConnectionsTab({ userId }: { userId: string }) {
  useLocale();
  const canWrite = useCanWrite();
  const toast = useToast();
  const connections = useConnectionsQuery(userId, true);
  const freshness = useFreshnessQuery(userId, true);
  const sync = useSyncNow(userId);
  const disconnect = useDisconnect(userId);
  const [action, setAction] = useState<Action | null>(null);
  const [deleteData, setDeleteData] = useState(false);
  useTabInspect("Connections", userId, userPath(userId, "connections"), undefined, connections.data, connections.error);

  const states = useMemo(() => new Map((freshness.data?.data ?? []).map((s) => [s.provider, s])), [freshness.data]);

  const columns: Column<UserConnection>[] = [
    { key: "provider", header: "Provider", cell: (c) => providerLabel(null, c.provider) },
    { key: "status", header: "Status", cell: (c) => <Pill tone={classifyConnection(c)}>{humanize(c.status)}</Pill> },
    {
      key: "freshness",
      header: "Freshness",
      cell: (c) => {
        const f = states.get(c.provider);
        return f ? <Pill tone={classifyFreshness(f)}>{humanize(f.state)}</Pill> : <span className="muted">-</span>;
      },
    },
    { key: "last", header: "Last sync", cell: (c) => <span title={absTime(c.last_sync_at)}>{relTime(c.last_sync_at)}</span> },
  ];
  if (canWrite) {
    columns.push({
      key: "actions",
      header: "Actions",
      actions: true,
      cell: (c) => (
        <div className="row-actions">
          {c.status === "active" ? (
            <Button
              size="sm"
              onClick={() => {
                setAction({ kind: "sync", provider: c.provider });
              }}
            >
              {translate("Sync now")}</Button>
          ) : null}
          {c.status !== "disconnected" ? (
            <Button
              size="sm"
              kind="danger"
              onClick={() => {
                setDeleteData(false);
                setAction({ kind: "disconnect", provider: c.provider });
              }}
            >
              {translate("Disconnect")}</Button>
          ) : null}
        </div>
      ),
    });
  }

  const close = () => {
    setAction(null);
  };
  const name = action ? providerLabel(null, action.provider) : "";

  return (
    <>
      {connections.isPending ? <Skeleton count={3} /> : null}
      {connections.error !== null && connections.data === undefined ? <ErrorPanel error={connections.error} retry /> : null}
      {connections.data ? (
        <DataTable
          columns={columns}
          rows={connections.data.data}
          rowKey={(c) => c.provider}
          empty={<EmptyState title={translate("No provider connected yet")}>{canWrite ? translate("Create a connection link and send it to the user.") : undefined}</EmptyState>}
        />
      ) : null}
      {action?.kind === "sync" ? (
        <ConfirmDialog
          title={translate("Sync {0} now?", [name])}
          body={translate("A pull of this provider is queued now, outside its usual schedule.")}
          confirmLabel={translate("Sync now")}
          onConfirm={async () => {
            await sync.mutateAsync(action.provider);
            toast(translate("A sync of {0} is queued.", [name]));
          }}
          onClose={close}
        />
      ) : null}
      {action?.kind === "disconnect" ? (
        <ConfirmDialog
          title={translate("Disconnect {0}?", [name])}
          body={
            <>
              <p>{translate("Access is revoked at the provider and pulls stop. The user can connect again later.")}</p>
              <label className="check">
                <input
                  type="checkbox"
                  checked={deleteData}
                  onChange={(e) => {
                    setDeleteData(e.target.checked);
                  }}
                />
                {translate("Also delete its data")}</label>
            </>
          }
          confirmLabel={translate("Disconnect")}
          danger
          onConfirm={async () => {
            await disconnect.mutateAsync({ provider: action.provider, deleteData });
            toast(deleteData ? translate("{0} disconnected; its data is being erased.", [name]) : translate("{0} disconnected.", [name]));
          }}
          onClose={close}
        />
      ) : null}
    </>
  );
}
