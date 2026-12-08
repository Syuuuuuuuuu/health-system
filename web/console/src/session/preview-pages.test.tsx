import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { fakeApi } from "../test/fake-api";
import { renderWithApp } from "../test/render";

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

it("previews the health overview without credentials or backend requests", async () => {
  window.history.replaceState(null, "", "/console/overview?preview=1");
  const api = fakeApi({});
  const view = renderWithApp(null, { api, route: "/console/overview?preview=1" });
  expect(await screen.findByRole("heading", { name: "Health overview" })).toBeInTheDocument();
  expect(await screen.findByText("8,240 count", { selector: ".wellness-value" })).toBeInTheDocument();
  expect(screen.getByText(/全部为虚构演示数据/)).toBeInTheDocument();
  expect(screen.queryByLabelText("Tenant API key")).not.toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText("Health data source"), "apple_health");
  expect(screen.getByText(/HealthKit permission on the iPhone/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Load AI settings" }));
  expect(await screen.findByLabelText("AI model identifier")).toBeDisabled();
  expect(screen.queryByLabelText("AI API key")).not.toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText("Health user"), "preview-person-two");
  expect(await screen.findByText("7,416 count", { selector: ".wellness-value" })).toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText("Observation window"), "7");
  expect(await screen.findByText(/14 consecutive completed days/)).toBeInTheDocument();
  await act(() => view.go("/health"));
  expect(await screen.findByText(/固定演示报告/)).toBeInTheDocument();
  expect(view.path()).toBe("/console/health?preview=1");
  expect(screen.queryByLabelText("Personal access token")).not.toBeInTheDocument();
  expect(api.calls).toHaveLength(0);
});

it("opens personal preview directly and refreshes only synthetic readings", async () => {
  window.history.replaceState(null, "", "/console/health?preview=1");
  const api = fakeApi({});
  renderWithApp(null, { api, route: "/console/health?preview=1" });
  expect(await screen.findByText("8,240 count", { selector: ".wellness-value" })).toBeInTheDocument();
  expect(await screen.findByText(/固定演示报告/)).toBeInTheDocument();
  expect(screen.queryByLabelText("Personal access token")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Generate AI wellness report" })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Refresh health data" }));
  await waitFor(() => { expect(screen.getByText(/固定演示报告/)).toBeInTheDocument(); });
  expect(api.calls).toHaveLength(0);
});

it("keeps both real login gates when preview is absent", async () => {
  const view = renderWithApp(null, { session: null, route: "/console/overview" });
  expect(await screen.findByLabelText("Tenant API key")).toBeInTheDocument();
  await act(() => view.go("/health"));
  expect(await screen.findByLabelText("Personal access token")).toBeInTheDocument();
  expect(screen.queryByText(/固定演示报告/)).not.toBeInTheDocument();
});
