import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ConsoleSession } from "../../api/types";
import { fakeApi } from "../../test/fake-api";
import sessionJson from "../../test/fixtures/session.json";
import { renderWithApp } from "../../test/render";
import { PersonalAccess } from "./PersonalAccess";

it("issues separate short-lived user read access and clears the one-time secret",async()=>{
  const api=fakeApi({"POST /v1/users/one/tokens":{body:{id:"test-id",token:"synthetic-personal-secret",expires_at:"2026-12-08T13:00:00Z",scopes:["read"]}}});
  const {queryClient}=renderWithApp(<PersonalAccess userId="one"/>,{session:sessionJson as ConsoleSession,api});
  await userEvent.click(screen.getByRole("button",{name:"Create one-hour read token"}));
  expect(await screen.findByLabelText("Personal access token",{selector:"textarea"})).toHaveValue("synthetic-personal-secret");
  expect(api.callsTo("POST /v1/users/one/tokens")[0]?.body).toEqual({scopes:["read"],ttl_seconds:3600});
  expect(queryClient.getMutationCache().getAll()).toHaveLength(0);
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(screen.getByRole("button",{name:"Done"}));
  await waitFor(()=>{expect(screen.queryByLabelText("Personal access token",{selector:"textarea"})).not.toBeInTheDocument();});
});
