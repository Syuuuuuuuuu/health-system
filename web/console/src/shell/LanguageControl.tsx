import { setLocale, translate, useLocale } from "../lib/i18n";

export function LanguageControl() {
  const locale = useLocale();
  return (
    <label className="language-control">
      <span>{translate("Language")}</span>
      <select
        className="input"
        value={locale}
        onChange={(event) => { setLocale(event.target.value === "zh-CN" ? "zh-CN" : "en"); }}
      >
        <option value="zh-CN" lang="zh-CN">中文</option>
        <option value="en" lang="en">English</option>
      </select>
    </label>
  );
}
