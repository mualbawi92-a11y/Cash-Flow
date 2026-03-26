import React from "react";
import { reloadAppAsync } from "expo";
import {
  StyleSheet,
  View,
  Pressable,
  Text,
} from "react-native";

export type ErrorFallbackProps = {
  error: Error;
  resetError: () => void;
};

export function ErrorFallback({ error, resetError }: ErrorFallbackProps) {
  const handleRestart = async () => {
    try {
      await reloadAppAsync();
    } catch (restartError) {
      console.error("Failed to restart app:", restartError);
      resetError();
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>
          حدث خطأ غير متوقع
        </Text>

        <Text style={styles.message}>
          يرجى إعادة تشغيل التطبيق للمتابعة
        </Text>

        <View style={styles.errorBox}>
          <Text style={styles.errorText} selectable>
            {error.message}
          </Text>
        </View>

        <Pressable
          onPress={handleRestart}
          style={({ pressed }) => [
            styles.button,
            { opacity: pressed ? 0.9 : 1 },
          ]}
        >
          <Text style={styles.buttonText}>
            إعادة التشغيل
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: "#002920",
  },
  content: {
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    width: "100%",
    maxWidth: 600,
  },
  title: {
    textAlign: "center",
    fontSize: 24,
    fontWeight: "bold",
    color: "#ffffff",
    lineHeight: 40,
  },
  message: {
    textAlign: "center",
    fontSize: 16,
    color: "rgba(255,255,255,0.7)",
    lineHeight: 24,
  },
  errorBox: {
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 8,
    padding: 12,
    width: "100%",
    marginTop: 8,
  },
  errorText: {
    color: "rgba(255,255,255,0.5)",
    fontSize: 12,
    textAlign: "left",
    lineHeight: 18,
  },
  button: {
    paddingVertical: 16,
    borderRadius: 12,
    paddingHorizontal: 32,
    minWidth: 200,
    backgroundColor: "#00A68A",
    marginTop: 8,
  },
  buttonText: {
    fontWeight: "600",
    textAlign: "center",
    fontSize: 16,
    color: "#ffffff",
  },
});
