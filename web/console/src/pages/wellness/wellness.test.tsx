import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ConsoleSession } from "../../api/types";
import { fakeApi } from "../../test/fake-api";
import sessionJson from "../../test/fixtures/session.json";
import { renderWithApp } from "../../test/render";
import { HealthOverview } from "./HealthOverview";
import { HealthPanel } from "./HealthPanel";

const session = sessionJson as ConsoleSession;
const summary = {
  generated_at: "2026-12-08T08:00:00Z", timezone: "Asia/Shanghai", start: "2026-11-09", end: "2026-12-09",
  metrics: [{ name: "step_count", unit: "count", days: 1, coverage: 1/30, latest_date: "2026-12-08", latest_value: 0,
    recent_mean: null, previous_mean: null, change_percent: null, trend: "insufficient_data", points: [{metric:"step_count",date:"2026-12-08",value:0,source:"apple_health"}] }],
  forecasts: [], limitations: ["Synthetic test data"],
};

it("does not fetch anyone's health until a person is selected", async () => {
  const api=fakeApi({"GET /v1/users":{body:{data:[{id:"one",external_ref:"Person one",status:"active"},{id:"two",external_ref:"Person two",status:"active"}],next_cursor:null}},
    "GET /v1/users/one/wellness":{body:summary},"GET /v1/providers":{body:{data:[]}}});
  renderWithApp(<HealthOverview />, {session,api});
  await screen.findByRole("option",{name:"Person one"});
  expect(api.callsTo("GET /v1/users/one/wellness")).toHaveLength(0);
  await userEvent.selectOptions(screen.getByLabelText("Health user"),"one");
  await screen.findByText("Asia/Shanghai");
  await userEvent.selectOptions(screen.getByLabelText("Health user"),"two");
  await waitFor(()=>{ expect(screen.queryByText("Asia/Shanghai")).not.toBeInTheDocument(); });
});

it("shows zero as a reading and never calls insufficient history a forecast", async () => {
  renderWithApp(<HealthPanel userId="one" />, {session,api:fakeApi({"GET /v1/users/one/wellness":{body:summary}})});
  expect(await screen.findByText("0 count",{selector:"p"})).toBeInTheDocument();
  expect(screen.getByText(/14 consecutive completed days/)).toBeInTheDocument();
  expect(screen.getByText("Synthetic test data")).toBeInTheDocument();
});

it("explains device authorization instead of pretending a web binding reads HealthKit", async () => {
  const api=fakeApi({"GET /v1/users":{body:{data:[{id:"one",external_ref:"Person one",status:"active"}],next_cursor:null}},
    "GET /v1/users/one/wellness":{body:summary},"GET /v1/providers":{body:{data:[{slug:"apple_health",name:"Apple Health",kinds:["device"],data_types:[]}]}}});
  renderWithApp(<HealthOverview />, {session,api});
  await screen.findByRole("option",{name:"Person one"});
  await userEvent.selectOptions(screen.getByLabelText("Health user"),"one");
  await screen.findByRole("option",{name:"Apple Health"});
  await userEvent.selectOptions(screen.getByLabelText("Health data source"),"apple_health");
  expect(screen.getByText(/HealthKit permission on the iPhone/)).toBeInTheDocument();
  expect(screen.queryByRole("button",{name:"Create source authorization"})).not.toBeInTheDocument();
  expect(api.calls.filter(c=>c.method==="POST")).toHaveLength(0);
});
