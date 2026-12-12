export type AppTheme = "classic" | "fitness";

const THEME_STORAGE_KEY = "eu_personal_theme_v1";

export function getAppTheme(): AppTheme {
  if (typeof window === "undefined") return "classic";
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "fitness"
      ? "fitness"
      : "classic";
  } catch {
    return "classic";
  }
}

export function setAppTheme(theme: AppTheme): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  themeColor?.setAttribute(
    "content",
    theme === "fitness" ? "#EDF1F6" : "#123B2D"
  );
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // O tema continua aplicado até a página ser fechada.
  }
}
