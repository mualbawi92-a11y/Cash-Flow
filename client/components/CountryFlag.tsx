import React from "react";
import { Text, View, StyleSheet } from "react-native";

const FLAG_EMOJIS: Record<string, string> = {
  us: "\u{1F1FA}\u{1F1F8}",
  eu: "\u{1F1EA}\u{1F1FA}",
  gb: "\u{1F1EC}\u{1F1E7}",
  sa: "\u{1F1F8}\u{1F1E6}",
  ae: "\u{1F1E6}\u{1F1EA}",
  kw: "\u{1F1F0}\u{1F1FC}",
  iq: "\u{1F1EE}\u{1F1F6}",
  jo: "\u{1F1EF}\u{1F1F4}",
  eg: "\u{1F1EA}\u{1F1EC}",
  tr: "\u{1F1F9}\u{1F1F7}",
};

interface CountryFlagProps {
  countryCode: string;
  size?: number;
}

export function CountryFlag({ countryCode, size = 20 }: CountryFlagProps) {
  if (!countryCode) return null;

  const emoji = FLAG_EMOJIS[countryCode.toLowerCase()];
  if (!emoji) return null;

  return (
    <View style={styles.container}>
      <Text style={{ fontSize: size, lineHeight: size * 1.2 }}>{emoji}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
  },
});
