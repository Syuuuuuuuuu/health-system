import { translate, useLocale } from "../../lib/i18n";
import { useState } from "react";

import type { AdminProvider } from "../../api/types";
import { useCanWrite, useSession } from "../../session/SessionProvider";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { ErrorPanel } from "../../ui/ErrorPanel";
import { useToast } from "../../ui/Toast";
import { useTenantProvidersQuery, useUpdateTenantProvider } from "./api";

/** The switch of the acting tenant alone: the instance and the other tenants are untouched. */
export function TenantProviderSwitch({ provider }: { provider: AdminProvider }) {
  useLocale();
  const { session } = useSession();
  const tenant = session?.acting_tenant;
  const tenantId = tenant?.id ?? "";
  const canWrite = useCanWrite();
  const toast = useToast();
  const list = useTenantProvidersQuery(tenantId, tenantId !== "");
  const update = useUpdateTenantProvider(tenantId, provider.slug);
  const [asking, setAsking] = useState<boolean | null>(null);

  const row = list.data?.data.find((t) => t.slug === provider.slug);
  const name = tenant?.name ?? translate("this tenant");

  let text = translate("Loading");
  if (list.isError) text = "";
  else if (row) {
    text = row.enabled
      ? translate("{0} is on for {1}.", [provider.name, name])
      : translate("{0} is off for {1}. Its connections and data are kept.", [provider.name, name]);
  }

  return (
    <Card title={translate("This tenant")}>
      {list.isError ? <ErrorPanel error={list.error} retry /> : null}
      <div className="switch-row">
        <p className="switch-text">{text}</p>
        {canWrite && row ? (
          <Button
            kind={row.enabled ? "danger" : "primary"}
            onClick={() => {
              setAsking(!row.enabled);
            }}
          >
            {row.enabled ? translate("Turn off for this tenant") : translate("Turn on for this tenant")}
          </Button>
        ) : null}
      </div>
      {asking !== null ? (
        <ConfirmDialog
          title={asking ? translate("Turn {0} on for {1}?", [provider.name, name]) : translate("Turn {0} off for {1}?", [provider.name, name])}
          body={
            asking
              ? translate("The tenant's users can connect it again and pulls resume.")
              : translate("Starting a connection, uploads and pulls stop for this tenant only. Connections and data are kept.")
          }
          confirmLabel={asking ? translate("Turn on") : translate("Turn off")}
          danger={!asking}
          onConfirm={async () => {
            await update.mutateAsync({ enabled: asking });
            toast(translate("{0} is {1} for {2}.", [provider.name, translate(asking ? "on" : "off"), name]));
          }}
          onClose={() => {
            setAsking(null);
          }}
        />
      ) : null}
    </Card>
  );
}
