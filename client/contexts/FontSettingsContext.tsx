import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type FontFamily = "Tajawal" | "Cairo";
export type FontSizeLevel = "sm" | "md" | "lg" | "xl";
export type FontWeightLevel = "normal" | "medium" | "bold";

const FONT_FAMILY_KEY = "@font_family";
const FONT_SIZE_KEY = "@font_size_level";
const FONT_WEIGHT_KEY = "@font_weight_level";

export const FONT_SIZE_SCALES: Record<FontSizeLevel, number> = {
  sm: 0.85,
  md: 1.0,
  lg: 1.2,
  xl: 1.4,
};

export const FONT_SIZE_LABELS: Record<FontSizeLevel, string> = {
  sm: "صغير",
  md: "عادي",
  lg: "كبير",
  xl: "كبير جداً",
};

export const FONT_WEIGHT_LABELS: Record<FontWeightLevel, string> = {
  normal: "عادي",
  medium: "متوسط",
  bold: "ثقيل",
};

export const FONT_FAMILY_LABELS: Record<FontFamily, string> = {
  Tajawal: "تجوال",
  Cairo: "كايرو",
};

export function getFontName(
  family: FontFamily,
  isBold: boolean
): string {
  if (family === "Cairo") return isBold ? "Cairo_700Bold" : "Cairo_400Regular";
  return isBold ? "Tajawal_700Bold" : "Tajawal_400Regular";
}

export function getFontWeightStyle(level: FontWeightLevel): "400" | "600" | "700" {
  if (level === "bold") return "700";
  if (level === "medium") return "600";
  return "400";
}

interface FontSettingsContextType {
  fontFamily: FontFamily;
  fontSizeLevel: FontSizeLevel;
  fontWeightLevel: FontWeightLevel;
  setFontFamily: (f: FontFamily) => void;
  setFontSizeLevel: (s: FontSizeLevel) => void;
  setFontWeightLevel: (w: FontWeightLevel) => void;
}

const FontSettingsContext = createContext<FontSettingsContextType>({
  fontFamily: "Tajawal",
  fontSizeLevel: "md",
  fontWeightLevel: "normal",
  setFontFamily: () => {},
  setFontSizeLevel: () => {},
  setFontWeightLevel: () => {},
});

export function FontSettingsProvider({ children }: { children: ReactNode }) {
  const [fontFamily, setFontFamilyState] = useState<FontFamily>("Tajawal");
  const [fontSizeLevel, setFontSizeLevelState] = useState<FontSizeLevel>("md");
  const [fontWeightLevel, setFontWeightLevelState] = useState<FontWeightLevel>("normal");

  useEffect(() => {
    AsyncStorage.multiGet([FONT_FAMILY_KEY, FONT_SIZE_KEY, FONT_WEIGHT_KEY]).then((results) => {
      const savedFamily = results[0][1];
      const savedSize = results[1][1];
      const savedWeight = results[2][1];
      if (savedFamily === "Tajawal" || savedFamily === "Cairo") setFontFamilyState(savedFamily);
      if (savedSize === "sm" || savedSize === "md" || savedSize === "lg" || savedSize === "xl") setFontSizeLevelState(savedSize);
      if (savedWeight === "normal" || savedWeight === "medium" || savedWeight === "bold") setFontWeightLevelState(savedWeight);
    });
  }, []);

  const setFontFamily = useCallback(async (f: FontFamily) => {
    setFontFamilyState(f);
    await AsyncStorage.setItem(FONT_FAMILY_KEY, f);
  }, []);

  const setFontSizeLevel = useCallback(async (s: FontSizeLevel) => {
    setFontSizeLevelState(s);
    await AsyncStorage.setItem(FONT_SIZE_KEY, s);
  }, []);

  const setFontWeightLevel = useCallback(async (w: FontWeightLevel) => {
    setFontWeightLevelState(w);
    await AsyncStorage.setItem(FONT_WEIGHT_KEY, w);
  }, []);

  return (
    <FontSettingsContext.Provider value={{ fontFamily, fontSizeLevel, fontWeightLevel, setFontFamily, setFontSizeLevel, setFontWeightLevel }}>
      {children}
    </FontSettingsContext.Provider>
  );
}

export function useFontSettings() {
  return useContext(FontSettingsContext);
}
