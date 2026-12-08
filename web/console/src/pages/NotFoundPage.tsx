import { translate, useLocale } from "../lib/i18n";
import { Link } from "react-router";

import { Card } from "../ui/Card";
import { EmptyState } from "../ui/EmptyState";

export function NotFoundPage() {
  useLocale();
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">{translate("Page not found")}</h1>
          <p className="page-sub">{translate("There is nothing at this address in the console.")}</p>
        </div>
      </header>
      <Card>
        <EmptyState title={translate("Nothing here")}>
          {translate("The link may be old or mistyped. ")}<Link to="/overview">{translate("Go to the overview")}</Link>.
        </EmptyState>
      </Card>
    </div>
  );
}
