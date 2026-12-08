import { translate, useLocale } from "../../lib/i18n";
import { useState } from "react";

import type { AdminProvider } from "../../api/types";
import { providerStatusLabel } from "../../lib/classify";
import { useCanWrite } from "../../session/SessionProvider";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { useToast } from "../../ui/Toast";
import { useUpdateProvider } from "./api";

/** Whether the provider runs on the instance. */
export function ProviderSwitch({ provider }: { provider: AdminProvider }) {
  useLocale();
  const canWrite = useCanWrite();
  const toast = useToast();
  const update = useUpdateProvider(provider.slug);
  const [asking, setAsking] = useState<boolean | null>(null);

  const on = provider.status === "active";
  let text: string;
  let target: boolean | null = null;
  if (on) {
    text = translate("{0} is on. Users can pick it on their connection link, and pulls run on schedule.", [provider.name]);
    target = false;
  } else if (!provider.enabled) {
    text = translate("{0} is off. Its connections are kept and resume when it is on.", [provider.name]);
    target = true;
  } else if (provider.status === "error") {
    text = translate("Fix the error, then save the keys again: it turns on as soon as they are accepted.");
  } else {
    text = translate("Save the required keys first: {0} turns on as soon as they are accepted.", [provider.name]);
  }

  return (
    <Card title={translate("Instance switch")}>
      <div className="switch-row">
        <p className="switch-text">{text}</p>
        {canWrite && target !== null ? (
          <Button
            kind={target ? "primary" : "danger"}
            onClick={() => {
              setAsking(target);
            }}
          >
            {target ? translate("Turn on") : translate("Turn off")}
          </Button>
        ) : null}
      </div>
      {asking !== null ? (
        <ConfirmDialog
          title={asking ? translate("Turn {0} on?", [provider.name]) : translate("Turn {0} off?", [provider.name])}
          body={
            asking
              ? translate("New connections, pulls and notifications resume on every process within 30 seconds.")
              : translate("New connections, pulls and notifications stop on every process within 30 seconds. Connections and the data already collected are kept: turning it on again resumes them.")
          }
          confirmLabel={asking ? translate("Turn on") : translate("Turn off")}
          danger={!asking}
          onConfirm={async () => {
            const next = await update.mutateAsync({ enabled: asking });
            toast(translate("{0} is {1}.", [provider.name, providerStatusLabel(next.status).toLowerCase()]));
          }}
          onClose={() => {
            setAsking(null);
          }}
        />
      ) : null}
    </Card>
  );
}
