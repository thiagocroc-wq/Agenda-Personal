export type AppTheme = "classic" | "fitness" | "premium";

const THEME_STORAGE_KEY = "eu_personal_theme_v1";

export function getAppTheme(): AppTheme {
  if (typeof window === "undefined") return "classic";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "fitness" || saved === "premium") {
      return saved;
    }
    return "classic";
  } catch {
    return "classic";
  }
}

export function setAppTheme(theme: AppTheme): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (theme === "fitness") {
    themeColor?.setAttribute("content", "#EDF1F6");
  } else if (theme === "premium") {
    themeColor?.setAttribute("content", "#F5F6F8");
  } else {
    themeColor?.setAttribute("content", "#123B2D");
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // O tema continua aplicado até a página ser fechada.
  }
}

export const THEME_CHANGE_EVENT = "eu-personal-theme-change";
