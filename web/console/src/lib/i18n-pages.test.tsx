import { act, cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { ConsoleSession, Setting } from "../api/types";
import { paletteItems, searchPalette } from "../palette/search";
import sessionJson from "../test/fixtures/session.json";
import { fakeApi } from "../test/fake-api";
import { renderWithApp } from "../test/render";
import { formatAgo, humanize, relTime } from "./format";
import { setLocale } from "./i18n";

const session = sessionJson as ConsoleSession;

afterEach(() => {
  cleanup();
  act(() => { setLocale("en"); });
  window.localStorage.clear();
});

it("switches the sign-in form, preserves input and localizes validation", async () => {
  const user = userEvent.setup();
  setLocale("en");
  renderWithApp(null, {
    session: null,
    route: "/console/sign-in",
    api: fakeApi({ "GET /v1/setup": { body: { needed: true } } }),
  });
  await user.type(await screen.findByLabelText("Tenant API key"), "not-a-valid-key");
  await user.selectOptions(screen.getByRole("combobox", { name: "Language" }), "zh-CN");
  expect(screen.getByLabelText("租户 API 密钥")).toHaveValue("not-a-valid-key");
  expect(screen.getByRole("heading", { name: "登录" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "登录" }));
  expect(screen.getByRole("alert")).toHaveTextContent("这不是有效的租户 API 密钥。");
  await user.selectOptions(screen.getByRole("combobox", { name: "语言" }), "en");
  expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
});

it("keeps setup token and tenant name while changing language", async () => {
  const user = userEvent.setup();
  setLocale("zh-CN");
  renderWithApp(null, {
    session: null,
    route: "/console/setup",
    api: fakeApi({ "GET /v1/setup": { body: { needed: true } } }),
  });
  await user.type(await screen.findByLabelText("初始化令牌"), "synthetic-setup-token");
  await user.type(screen.getByLabelText("租户名称（可选）"), "测试租户");
  await user.selectOptions(screen.getByRole("combobox", { name: "语言" }), "en");
  expect(screen.getByLabelText("Setup token")).toHaveValue("synthetic-setup-token");
  expect(screen.getByLabelText("Tenant name (optional)")).toHaveValue("测试租户");
  expect(window.localStorage).toHaveLength(1);
});

it("translates navigation and a create dialog without changing the tenant name or draft", async () => {
  const user = userEvent.setup();
  setLocale("zh-CN");
  const named = { ...session, tenant: { ...session.tenant, name: "Overview" }, acting_tenant: { ...session.acting_tenant, name: "Overview" } };
  renderWithApp(null, {
    session: named,
    route: "/console/users",
    api: fakeApi({ "GET /v1/users": { body: { data: [], next_cursor: null } } }),
  });
  expect(await screen.findByRole("heading", { name: "用户", level: 1 })).toBeInTheDocument();
  expect(within(screen.getByRole("navigation", { name: "控制台" })).getByText("Overview")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "新建用户" }));
  await user.type(screen.getByRole("textbox", { name: "外部 ID" }), "literal-Users-123");
  act(() => { setLocale("en"); });
  expect(screen.getByRole("dialog", { name: "New user" })).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "External id" })).toHaveValue("literal-Users-123");
});

it("translates server setting metadata and preserves raw values and paths", async () => {
  const user = userEvent.setup();
  setLocale("zh-CN");
  const setting: Setting = {
    name: "OHS_PUBLIC_URL", label: "Public URL", section: "Server", help: "Public base URL of this server. OAuth callbacks are built by adding a path to it.",
    type: "url", min: null, max: null, values: null, default: "http://localhost:8080", default_note: null,
    secret: false, apply: "restart", source: "console", value: "https://example.test", stored_value: "https://example.test", invalid: null,
  };
  const view = renderWithApp(null, {
    session: { ...session, tenant: { ...session.tenant, admin: true } },
    route: "/console/settings",
    api: fakeApi({
      "GET /v1/admin/settings": { body: { revision: 1, data: [setting] }, headers: { ETag: '"1"' } },
      "GET /v1/admin/processes": { body: { revision: 1, data: [] } },
      "GET /v1/admin/tenants": { body: { data: [], next_cursor: null } },
    }),
  });
  const field = await screen.findByRole("textbox", { name: "公开访问地址" });
  expect(field).toHaveValue("https://example.test");
  await user.clear(field);
  await user.type(field, "https://changed.example.test");
  act(() => { setLocale("en"); });
  expect(screen.getByRole("textbox", { name: "Public URL" })).toHaveValue("https://changed.example.test");
  expect(view.path()).toBe("/console/settings");
});

it("finds pages by Chinese or English and formats Chinese status and time", () => {
  setLocale("zh-CN");
  const items = paletteItems({ admin: true, canWrite: true, settings: [] });
  expect(searchPalette(items, "用户")[0]?.to).toBe("/console/users");
  expect(searchPalette(items, "Users")[0]?.to).toBe("/console/users");
  expect(searchPalette(items, "不存在的页面")).toEqual([]);
  expect(formatAgo(3660)).toBe("1 小时 1 分钟");
  expect(relTime("2026-01-01T00:00:00Z", Date.parse("2026-01-01T00:03:00Z"))).toBe("3 分钟前");
  expect(humanize("needs_reauth")).toBe("需要重新连接");
});
