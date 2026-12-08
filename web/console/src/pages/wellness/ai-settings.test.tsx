import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ConsoleSession } from "../../api/types";
import { fakeApi } from "../../test/fake-api";
import sessionJson from "../../test/fixtures/session.json";
import { renderWithApp } from "../../test/render";
import { AISettingsPanel } from "./AISettingsPanel";

it("saves tenant AI configuration without retaining the key in a query or mutation cache",async()=>{
  const api=fakeApi({"GET /v1/wellness/ai":{body:{enabled:false,configured:false,provider:"",model:"",revision:""}},"PUT /v1/wellness/ai":{body:{enabled:true,configured:true,provider:"openai",model:"test-model",revision:"revision-two"}}});
  const {queryClient}=renderWithApp(<AISettingsPanel/>,{session:sessionJson as ConsoleSession,api});
  await userEvent.click(screen.getByRole("button",{name:"Load AI settings"}));
  await userEvent.type(await screen.findByLabelText("AI model identifier"),"test-model");
  await userEvent.type(screen.getByLabelText("AI API key"),"synthetic-key");
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(screen.getByRole("button",{name:"Save AI service"}));
  await waitFor(()=>{ expect(screen.getByLabelText("AI API key")).toHaveValue(""); });
  expect(api.callsTo("PUT /v1/wellness/ai")[0]?.body).toEqual({provider:"openai",model:"test-model",api_key:"synthetic-key",enabled:true});
  expect(JSON.stringify(queryClient.getQueryCache().getAll().map(q=>q.state))).not.toContain("synthetic-key");
  expect(queryClient.getMutationCache().getAll()).toHaveLength(0);
});
