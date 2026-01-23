import { useThemeContext } from "@/contexts/ThemeContext";

export function useTheme() {
  const { theme, isDark, themeName, setThemeName } = useThemeContext();

  return {
    theme,
    isDark,
    themeName,
    setThemeName,
  };
}
