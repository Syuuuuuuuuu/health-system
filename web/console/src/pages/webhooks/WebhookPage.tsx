import { translate, useLocale } from "../../lib/i18n";
import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { ApiError } from "../../api/client";
import type { Delivery, Webhook } from "../../api/types";
import { useInspect, type InspectorEntry } from "../../inspector/InspectorProvider";
import { classifyWebhook, webhookLabel } from "../../lib/classify";
import { absTime, relTime } from "../../lib/format";
import { useCanWrite } from "../../session/SessionProvider";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { EmptyState } from "../../ui/EmptyState";
import { ErrorPanel } from "../../ui/ErrorPanel";
import { Mono } from "../../ui/Mono";
import { Pill } from "../../ui/Pill";
import { SecretOnce } from "../../ui/SecretOnce";
import { useToast } from "../../ui/Toast";
import {
  DELIVERIES_QUERY,
  useDeleteWebhook,
  useDeliveriesQuery,
  useRedeliver,
  useRotateWebhookSecret,
  useTestWebhook,
  useUpdateWebhook,
  useWebhookQuery,
  webhookPath,
} from "./api";
import { DeliveriesTable } from "./DeliveriesTable";
import { EndpointFields, changedFields, valuesOf, type EndpointValues } from "./EndpointForm";
import { eventsLabel } from "./EndpointsTable";
import { Skeleton } from "../../ui/Skeleton";

function Crumbs() {
  useLocale();
  return (
    <nav className="crumbs" aria-label={translate("Breadcrumb")}>
      <Link to="/webhooks">{translate("Webhooks")}</Link>
    </nav>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  useLocale();
  return (
    <div className="fact">
      <dt>{translate(label)}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function when(iso: string | null, none: string): ReactNode {
  return iso ? <span title={absTime(iso)}>{relTime(iso)}</span> : <span className="muted">{none}</span>;
}

/** Another endpoint is a fresh page: nothing local carries over. */
export function WebhookPage() {
  useLocale();
  const { webhookId = "" } = useParams();
  return <WebhookView key={webhookId} />;
}

function WebhookView() {
  useLocale();
  const { webhookId = "" } = useParams();
  const query = useWebhookQuery(webhookId);
  const hook = query.data;
  const error = query.error;

  const entry = useMemo<InspectorEntry | null>(() => {
    const base = {
      kind: "webhook" as const,
      title: hook ? hook.description || hook.url : webhookId,
      id: webhookId,
      request: { method: "GET" as const, path: webhookPath(webhookId) },
    };
    if (hook !== undefined) return { ...base, response: hook };
    return error instanceof ApiError ? { ...base, response: undefined, error } : null;
  }, [hook, error, webhookId]);
  useInspect(entry);

  if (query.isPending) {
    return (
      <div className="page">
        <Skeleton kind="page" />
      </div>
    );
  }
  if (hook === undefined) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <div className="page">
          <EmptyState title={translate("Not found")}>
            {translate("No webhook endpoint with this id. Back to ")}<Link to="/webhooks">{translate("Webhooks")}</Link>.
          </EmptyState>
        </div>
      );
    }
    return (
      <div className="page">
        <ErrorPanel error={error} retry />
      </div>
    );
  }
  return <Detail hook={hook} />;
}

type Action =
  | { kind: "test" | "rotate" | "toggle" | "delete" }
  | { kind: "retry" | "replay"; delivery: Delivery };

function Detail({ hook }: { hook: Webhook }) {
  useLocale();
  const canWrite = useCanWrite();
  const toast = useToast();
  const navigate = useNavigate();
  const deliveries = useDeliveriesQuery(hook.id);
  const update = useUpdateWebhook(hook.id);
  const remove = useDeleteWebhook(hook.id);
  const test = useTestWebhook(hook.id);
  const rotate = useRotateWebhookSecret(hook.id);
  const retry = useRedeliver(hook.id, "retry");
  const replay = useRedeliver(hook.id, "replay");
  const [action, setAction] = useState<Action | null>(null);
  const [secret, setSecret] = useState<{ value: string; until: string | null } | null>(null);
  const [expireNow, setExpireNow] = useState(false);

  const close = () => {
    rotate.reset();
    setAction(null);
    setExpireNow(false);
  };
  const title = hook.description || "Endpoint";
  const on = hook.status === "active";
  const rows = deliveries.data?.data ?? [];

  return (
    <div className="page">
      <Crumbs />
      <header className="page-head">
        <div>
          <div className="user-title">
            <h1 className="page-title">{translate(title)}</h1>
            <Pill tone={classifyWebhook(hook)}>{webhookLabel(hook)}</Pill>
          </div>
          <p className="page-sub">
            <Mono>{hook.url}</Mono>
          </p>
        </div>
        {canWrite ? (
          <div className="page-actions">
            <Button
              onClick={() => {
                setAction({ kind: "test" });
              }}
            >
              {translate("Send test")}</Button>
            <Button
              onClick={() => {
                setAction({ kind: "rotate" });
              }}
            >
              {translate("Rotate secret")}</Button>
            <Button
              {...(on ? {} : { kind: "primary" as const })}
              onClick={() => {
                setAction({ kind: "toggle" });
              }}
            >
              {on ? translate("Pause") : translate("Resume")}
            </Button>
          </div>
        ) : null}
      </header>
      {hook.disabled_reason ? <p className="notice warn">{translate("Turned off: ")}{hook.disabled_reason}</p> : null}
      <div className="stack">
        <Card title={translate("Status")}>
          <dl className="facts">
            <Fact label={translate("Last success")}>{when(hook.last_success_at, "Never")}</Fact>
            <Fact label={translate("Failing since")}>{hook.failing_since ? <span className="err" title={absTime(hook.failing_since)}>{relTime(hook.failing_since)}</span> : <span className="muted">{translate("Not failing")}</span>}</Fact>
            {hook.consecutive_failures > 0 ? <Fact label={translate("Failed attempts in a row")}>{String(hook.consecutive_failures)}</Fact> : null}
            {hook.paused_until ? <Fact label={translate("Retries again")}>{when(hook.paused_until, "-")}</Fact> : null}
            {hook.previous_secret_expires_at ? <Fact label={translate("Previous secret also signs until")}>{when(hook.previous_secret_expires_at, "-")}</Fact> : null}
            <Fact label={translate("Event types")}>{hook.event_types.length === 0 ? eventsLabel(hook) : <span className="mono">{hook.event_types.join(", ")}</span>}</Fact>
          </dl>
        </Card>
        <Card title={translate("Recent deliveries")}>
          <p className="muted">{translate("The last 30 days, newest first. Retry sends a delivery again; Replay sends its event as a new delivery.")}</p>
          {deliveries.isPending ? <Skeleton count={3} /> : null}
          {deliveries.error !== null && deliveries.data === undefined ? <ErrorPanel error={deliveries.error} retry /> : null}
          {deliveries.data ? (
            <DeliveriesTable
              rows={rows}
              onAgain={
                canWrite
                  ? (delivery, how) => {
                      setAction({ kind: how, delivery });
                    }
                  : undefined
              }
            />
          ) : null}
          {deliveries.data?.next_cursor ? <p className="muted">{translate("Showing the latest {0}.", [String(DELIVERIES_QUERY.limit)])}</p> : null}
        </Card>
        {canWrite ? <EditEndpoint hook={hook} /> : null}
        {canWrite ? (
          // Apart from the everyday actions, at the bottom: the one that cannot be undone.
          <Card title={translate("Delete this endpoint")}>
            <p className="muted">{translate("It stops receiving events and its delivery history is deleted. To stop deliveries for a while, Pause it instead.")}</p>
            <div className="button-row">
              <Button
                kind="danger"
                onClick={() => {
                  setAction({ kind: "delete" });
                }}
              >
                {translate("Delete")}</Button>
            </div>
          </Card>
        ) : null}
      </div>

      {action?.kind === "test" ? (
        <ConfirmDialog
          title={translate("Send a test event?")}
          body={translate("A test event is queued for this endpoint alone, whatever its event types. It shows up in the deliveries below.")}
          confirmLabel={translate("Send test")}
          onConfirm={async () => {
            await test.mutateAsync();
            toast(translate("A test event is queued for delivery."));
          }}
          onClose={close}
        />
      ) : null}
      {action?.kind === "rotate" ? (
        <ConfirmDialog
          title={translate("Rotate the signing secret?")}
          body={
            <>
              <p>{translate("Deliveries are signed with the new secret at once. The old one also signs for a grace period, so you can update your receiver without refusing a request.")}</p>
              <label className="check">
                <input
                  type="checkbox"
                  checked={expireNow}
                  onChange={(e) => {
                    setExpireNow(e.target.checked);
                  }}
                />
                <span>{translate("End the old secret now (after a leak)")}</span>
              </label>
            </>
          }
          confirmLabel={translate("Rotate")}
          onConfirm={async () => {
            const answer = await rotate.mutateAsync(expireNow);
            const value = answer.secret;
            const until = answer.previous_secret_expires_at;
            // The secret now lives in this component's state only, not in the mutation.
            rotate.reset();
            setSecret({ value, until });
          }}
          onClose={close}
        />
      ) : null}
      {action?.kind === "toggle" ? (
        <ConfirmDialog
          title={on ? translate("Pause this endpoint?") : translate("Resume this endpoint?")}
          body={
            on
              ? translate("Nothing is sent to it while it is paused, and its pending deliveries are parked. Resume it when the receiver is ready.")
              : translate("The endpoint receives events again and its failure state is cleared.")
          }
          confirmLabel={on ? translate("Pause") : translate("Resume")}
          danger={on}
          onConfirm={async () => {
            await update.mutateAsync({ enabled: !on });
            toast(on ? translate("Endpoint paused.") : translate("Endpoint resumed."));
          }}
          onClose={close}
        />
      ) : null}
      {action?.kind === "delete" ? (
        <ConfirmDialog
          title={translate("Delete this endpoint?")}
          body={translate("It stops receiving events and its delivery history is deleted. This cannot be undone.")}
          confirmLabel={translate("Delete endpoint")}
          danger
          typed={hook.url}
          onConfirm={async () => {
            await remove.mutateAsync();
            toast(translate("Endpoint deleted."));
            void navigate("/webhooks");
          }}
          onClose={close}
        />
      ) : null}
      {action?.kind === "retry" || action?.kind === "replay" ? (
        <ConfirmDialog
          title={translate("{0} delivery #{1}?", [action.kind === "retry" ? "Retry" : "Replay", String(action.delivery.id)])}
          body={
            action.kind === "retry"
              ? translate("The delivery is sent again from its first attempt, with its original id and payload.")
              : translate("The event is sent again as a new delivery, with the same event id and payload. The original keeps its history.")
          }
          confirmLabel={action.kind === "retry" ? translate("Retry") : translate("Replay")}
          onConfirm={async () => {
            const id = action.delivery.id;
            if (action.kind === "retry") {
              await retry.mutateAsync(id);
              toast(translate("Delivery #{0} queued again.", [String(id)]));
            } else {
              await replay.mutateAsync(id);
              toast(translate("The event of delivery #{0} is sent again as a new delivery.", [String(id)]));
            }
          }}
          onClose={close}
        />
      ) : null}
      {secret !== null ? (
        <SecretOnce
          title={translate("New signing secret")}
          intro={
            secret.until
              ? translate("Update your receiver with it now. The old secret also signs until {0}.", [absTime(secret.until)])
              : translate("Update your receiver with it now. The old secret stopped signing.")
          }
          value={secret.value}
          onDone={() => {
            setSecret(null);
          }}
        />
      ) : null}
    </div>
  );
}

/** URL, description and event types; Save sends only what changed, after a confirmation. */
function EditEndpoint({ hook }: { hook: Webhook }) {
  useLocale();
  const toast = useToast();
  const update = useUpdateWebhook(hook.id);
  const [values, setValues] = useState<EndpointValues>(() => valuesOf(hook));
  const [asking, setAsking] = useState(false);
  // The endpoint changes under the form (pause, resume, a test, a refresh): the
  // form follows it only while nothing is being edited, so typed changes stay.
  const [base, setBase] = useState(hook);
  if (hook !== base) {
    if (hook.updated_at !== base.updated_at && Object.keys(changedFields(base, values)).length === 0) setValues(valuesOf(hook));
    setBase(hook);
  }
  const body = changedFields(hook, values);
  const names = Object.keys(body).map((k) => (k === "event_types" ? "event types" : k));
  const dirty = names.length > 0;

  return (
    <Card title={translate("Settings")}>
      <form
        className="confirm-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (dirty) setAsking(true);
        }}
      >
        <EndpointFields values={values} onChange={setValues} />
        <div className="row-actions">
          <Button type="submit" kind="primary" disabled={!dirty}>
            {translate("Save changes")}</Button>
        </div>
      </form>
      {asking ? (
        <ConfirmDialog
          title={translate("Save these changes?")}
          body={translate("Changes: {0}. They apply to the next delivery.", [names.join(", ")])}
          confirmLabel={translate("Save")}
          onConfirm={async () => {
            await update.mutateAsync(body);
            toast(translate("Endpoint saved."));
          }}
          onClose={() => {
            setAsking(false);
          }}
        />
      ) : null}
    </Card>
  );
}
