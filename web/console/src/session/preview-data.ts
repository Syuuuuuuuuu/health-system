import type { Pipeline, Provider, UserListItem } from "../api/types";
import type { AISettings, HealthReport, HealthSummary } from "../pages/wellness/types";
import { PREVIEW_SESSION } from "./preview";

// Synthetic snapshot, loaded only by the explicit development preview. Never calls fetch.
const timestamp = "2026-12-08T06:00:00Z";
const users: UserListItem[] = ["preview-person-one", "preview-person-two"].map((id, index) => ({
  id, external_ref: index === 0 ? "演示用户 A · Apple Watch" : "演示用户 B · iPhone",
  status: "active", created_at: "2026-11-01T00:00:00Z", timezone: "Asia/Shanghai",
  timezone_source: "explicit", sources: 1, last_data_at: timestamp,
}));
const providers: Provider[] = [
  { slug: "apple_health", name: "Apple Health · iPhone / Apple Watch", kinds: ["device"], data_types: ["daily", "sleep", "step_count", "heart_rate"] },
  { slug: "health_connect", name: "Health Connect · Android", kinds: ["device"], data_types: ["daily", "sleep"] },
  { slug: "oura", name: "Oura", kinds: ["oauth"], data_types: ["daily", "sleep"] },
];
const settings: AISettings = { provider: "openai", model: "preview-only (未连接模型)", revision: "preview", enabled: false, configured: false };
const pipeline: Pipeline = {
  generated_at: timestamp,
  users: { active: 2, deleting: 0 },
  sources: [{ slug: "apple_health", name: "Apple Health（演示）", kinds: ["device"], enabled: true, connections: {}, broken: 0, records: 420, paused_until: null }],
  sync: { queued: 0, running: 0, retrying: 0, rate_limited: 0, failed_24h: 0, succeeded_24h: 0 },
  processing: { pending: 0, running: 0, parked: 0, rejected_records: 0 },
  storage: { raw_objects_24h: 0, raw_bytes_24h: 0 },
  delivery: { endpoints: 0, endpoints_failing: 0, endpoints_disabled: 0, pending: 0, parked: 0 },
  data: { records: 420, users: 2, sources: 1, last_synced_at: timestamp },
};

const metrics: [string, string, number][] = [
  ["step_count", "count", 8240], ["active_energy_kcal", "kcal", 420],
  ["sleep_hours", "h", 7.5], ["resting_heart_rate", "bpm", 62],
  ["hrv_sdnn", "ms", 48], ["logged_energy_kcal", "kcal", 1850], ["logged_protein_g", "g", 78],
];
const date = (offset: number) => new Date(Date.UTC(2026, 11, 8 + offset)).toISOString().slice(0, 10);

function summary(days: number, secondPerson = false): HealthSummary {
  return {
    generated_at: timestamp, timezone: "Asia/Shanghai", start: date(1 - days), end: date(1),
    metrics: metrics.map(([name, unit, base]) => {
      const value = secondPerson ? Math.round(base * 0.9 * 10) / 10 : base;
      return {
        name, unit, days, coverage: 1, latest_date: date(0), latest_value: value,
        recent_mean: value, previous_mean: days === 30 ? value : null,
        change_percent: days === 30 ? 0 : null, trend: days === 30 ? "stable" : "insufficient_data",
        points: Array.from({ length: days }, (_, i) => ({ metric: name, date: date(i + 1 - days), value, source: "apple_health (演示)" })),
      };
    }),
    forecasts: days === 30 ? [{ metric: "step_count", status: "available", method: "preview-only",
      points: [1, 2, 3].map(day => ({ date: date(day), value: secondPerson ? 7416 : 8240, lower: secondPerson ? 6000 : 7000, upper: secondPerson ? 9000 : 9500 })) }] : [],
    limitations: ["固定的虚构演示快照，并非真实设备读数或已验证预测。", "饮食仅展示手动记录示例，不代表完整摄入。"],
  };
}

export const PREVIEW_REPORT: HealthReport = {
  provider: "preview", model: "固定示例 · 未调用 AI", generated_at: timestamp, evidence_generated_at: timestamp,
  text: "固定演示报告（非 AI 生成、非真实健康分析）\n\n活动：示例中最近记录为 8,240 步。正式接入后，这里会围绕已授权的个人历史记录总结变化。\n\n睡眠：示例主睡眠为 7.5 小时；仅凭这一记录不能判断睡眠质量。\n\n饮食与起居：展示已记录的能量和蛋白质，并提示遗漏记录；日常建议可包含规律作息、适量活动和均衡饮食。\n\n趋势展望：这里只展示活动趋势的界面效果，不预测疾病，也不是实时医疗监护。",
  limitations: ["此报告是预先写好的界面示例，未发送任何健康数据，未调用模型。"],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const previewFetch: typeof fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost");
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  if (method !== "GET") return Promise.resolve(json({ detail: "预览不会执行保存、绑定、令牌签发或 AI 调用。" }, 403));
  const path = url.pathname;
  let body: unknown;
  if (path === "/console/session") body = PREVIEW_SESSION;
  else if (path === "/v1/pipeline") body = pipeline;
  else if (path === "/v1/users") {
    const ref = url.searchParams.get("external_ref");
    body = { data: ref ? users.filter(user => user.external_ref === ref) : users, next_cursor: null };
  } else if (path === "/v1/providers") body = { data: providers };
  else if (path === "/v1/admin/tenants") body = { data: [{ ...PREVIEW_SESSION.tenant, created_at: timestamp, users: 2 }], next_cursor: null };
  else if (path === "/v1/me/wellness/ai" || path === "/v1/wellness/ai") body = settings;
  else if (path === "/v1/me/wellness") body = summary(30);
  else if (path === "/healthz" || path === "/readyz") return Promise.resolve(json({ detail: "本地前端预览未连接后端，服务状态不可用。" }, 503));
  else if (["/v1/keys", "/v1/webhooks", "/v1/audit"].includes(path)) body = { data: [], next_cursor: null };
  else {
    const person = users.find(user => path === `/v1/users/${user.id}` || path === `/v1/users/${user.id}/wellness`);
    if (person) body = path.endsWith("/wellness") ? summary(url.searchParams.get("days") === "7" ? 7 : 30, person.id === "preview-person-two") : person;
    else return Promise.resolve(json({ detail: "此页面或操作未提供演示数据；预览不会请求真实后端。" }, 501));
  }
  return Promise.resolve(json(body));
};
