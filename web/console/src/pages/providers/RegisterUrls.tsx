import { translate, useLocale } from "../../lib/i18n";
import type { AdminProvider } from "../../api/types";
import { Card } from "../../ui/Card";
import { CopyButton } from "../../ui/CopyButton";

function UrlRow({ label, url }: { label: string; url: string }) {
  useLocale();
  return (
    <div className="url-row">
      <div className="url-label">{translate(label)}</div>
      <code className="mono url-value">{url}</code>
      <CopyButton text={url} label={translate("Copy")} />
    </div>
  );
}

/** The addresses to enter in the provider's developer portal. Nothing for a provider that registers none. */
export function RegisterUrls({ provider }: { provider: AdminProvider }) {
  useLocale();
  const { redirect, inbound } = provider.urls;
  if (!redirect && !inbound) return null;
  return (
    <Card title={translate("URLs to register")}>
      <p className="muted">{translate("In ")}{provider.name}{translate("'s developer portal, create an app and enter ")}{redirect && inbound ? translate("these addresses") : translate("this address")}.</p>
      {redirect ? <UrlRow label={translate("Redirect URL")} url={redirect} /> : null}
      {inbound ? <UrlRow label={translate("Notification URL")} url={inbound} /> : null}
    </Card>
  );
}
