import { translate, useLocale } from "../lib/i18n";
import { THEME_CHOICES, useTheme, type ThemeChoice } from "./theme";

const LABEL: Record<ThemeChoice, string> = { light: "Light", dark: "Dark", auto: "Auto" };

export function ThemeControl() {
  useLocale();
  const [choice, setChoice] = useTheme();
  return (
    <div className="segmented" role="group" aria-label={translate("Theme")}>
      {THEME_CHOICES.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={choice === c}
          className={choice === c ? "on" : undefined}
          onClick={() => {
            setChoice(c);
          }}
        >
          {translate(LABEL[c])}
        </button>
      ))}
    </div>
  );
}
