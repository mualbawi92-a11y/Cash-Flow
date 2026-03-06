import React from "react";
import { Image, StyleSheet, View } from "react-native";
import { getFlagUrl } from "@/types/transaction";

interface CountryFlagProps {
  countryCode: string;
  size?: number;
}

export function CountryFlag({ countryCode, size = 20 }: CountryFlagProps) {
  if (!countryCode) return null;

  return (
    <View style={[styles.container, { width: size * 1.5, height: size, borderRadius: 3 }]}>
      <Image
        source={{ uri: getFlagUrl(countryCode, Math.ceil(size * 2)) }}
        style={[styles.flag, { width: size * 1.5, height: size, borderRadius: 3 }]}
        resizeMode="cover"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
  },
  flag: {
    backgroundColor: "#E0E0E0",
  },
});
