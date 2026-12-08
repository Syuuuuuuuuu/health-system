import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fakeApi } from "../../test/fake-api";
import { renderWithApp } from "../../test/render";

const token="ohs_ut_"+"a".repeat(43);
it("uses only a personal token and requires specific opt-in before AI sharing",async()=>{
  const api=fakeApi({"GET /v1/me/wellness":{body:{generated_at:"2026-12-08T12:00:00Z",timezone:"UTC",start:"2026-11-09",end:"2026-12-09",metrics:[],forecasts:[],limitations:[]}},
    "GET /v1/me/wellness/ai":{body:{enabled:true,configured:true,provider:"openai",model:"test-model",revision:"revision-one"}},
    "POST /v1/me/wellness/analysis":{body:{text:"Synthetic AI report",provider:"openai",model:"test-model",generated_at:"2026-12-08T12:00:00Z",evidence_generated_at:"2026-12-08T12:00:00Z",limitations:[]}}});
  renderWithApp(null,{session:null,api,route:"/console/health"});
  await userEvent.type(await screen.findByLabelText("Personal access token"),token);
  await userEvent.click(screen.getByRole("button",{name:"View my health"}));
  await screen.findByText("test-model");
  const analyze=screen.getByRole("button",{name:"Generate AI wellness report"});
  expect(analyze).toBeDisabled();
  expect(api.callsTo("POST /v1/me/wellness/analysis")).toHaveLength(0);
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(analyze);
  expect(await screen.findByText("Synthetic AI report")).toBeInTheDocument();
  const call=api.callsTo("POST /v1/me/wellness/analysis")[0];
  expect(call?.body).toEqual({consent:true,revision:"revision-one"});
  expect(call?.headers.authorization).toBe(`Bearer ${token}`);
  expect(call?.credentials).toBe("omit");
  expect(window.localStorage.getItem("health-token")).toBeNull();
  await userEvent.click(screen.getByRole("button",{name:"Leave personal health"}));
  await waitFor(()=>{ expect(screen.queryByText("Synthetic AI report")).not.toBeInTheDocument(); });
});

it("rejects a tenant admin key in the personal health entry",async()=>{
  const api=fakeApi({});
  renderWithApp(null,{session:null,api,route:"/console/health"});
  await userEvent.type(await screen.findByLabelText("Personal access token"),"ohs_sk_"+"b".repeat(43));
  await userEvent.click(screen.getByRole("button",{name:"View my health"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("Use a user read token");
  expect(api.callsTo("GET /v1/me/wellness")).toHaveLength(0);
});
