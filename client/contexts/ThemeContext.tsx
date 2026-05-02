import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Colors, ThemeName } from "@/constants/theme";

const THEME_STORAGE_KEY = "@app_theme";

type ThemeContextType = {
  themeName: ThemeName;
  theme: typeof Colors.dark;
  isDark: boolean;
  setThemeName: (name: ThemeName) => void;
};

const defaultThemeValue: ThemeContextType = {
  themeName: "light",
  theme: Colors.light,
  isDark: false,
  setThemeName: () => {},
};

const ThemeContext = createContext<ThemeContextType>(defaultThemeValue);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeName, setThemeNameState] = useState<ThemeName>("light");
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    loadTheme();
  }, []);

  const loadTheme = async () => {
    try {
      const savedTheme = await AsyncStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme && (savedTheme === "dark" || savedTheme === "light")) {
        setThemeNameState(savedTheme as ThemeName);
      }
    } catch (e) {
      console.error("Failed to load theme:", e);
    } finally {
      setIsLoaded(true);
    }
  };

  const setThemeName = async (name: ThemeName) => {
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, name);
      setThemeNameState(name);
    } catch (e) {
      console.error("Failed to save theme:", e);
    }
  };

  const theme = Colors[themeName];
  const isDark = themeName !== "light";

  if (!isLoaded) {
    return null;
  }

  return (
    <ThemeContext.Provider value={{ themeName, theme, isDark, setThemeName }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeContext() {
  return useContext(ThemeContext);
}
