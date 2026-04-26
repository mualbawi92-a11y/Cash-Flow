import React, { useState } from "react";
import { View, Pressable, Modal, Platform, StyleSheet, TextInput } from "react-native";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";

let DateTimePicker: any = null;
if (Platform.OS !== "web") {
  DateTimePicker = require("@react-native-community/datetimepicker").default;
}

interface DatePickerFieldProps {
  value: Date;
  onChange: (date: Date) => void;
  label: string;
}

export function DatePickerField({ value, onChange, label }: DatePickerFieldProps) {
  const { theme } = useTheme();
  const [showPicker, setShowPicker] = useState(false);

  const formatDateShort = (date: Date) => {
    return date.toLocaleDateString("en-GB", { year: "numeric", month: "2-digit", day: "2-digit" });
  };

  const formatDateForInput = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  if (Platform.OS === "web") {
    return (
      <View style={[styles.webContainer, { backgroundColor: theme.primary, borderColor: theme.border }]}>
        <Feather name="calendar" size={14} color="#FFFFFF" />
        <TextInput
          style={styles.webDateInput}
          value={formatDateForInput(value)}
          onChangeText={(text) => {
            const parsed = new Date(text + "T00:00:00");
            if (!isNaN(parsed.getTime())) {
              onChange(parsed);
            }
          }}
          placeholder={label}
          placeholderTextColor="rgba(255,255,255,0.7)"
          {...({ type: "date" } as any)}
        />
      </View>
    );
  }

  return (
    <>
      <Pressable
        onPress={() => setShowPicker(true)}
        style={[styles.nativeButton, { backgroundColor: theme.primary, borderColor: theme.border }]}
      >
        <Feather name="calendar" size={14} color="#FFFFFF" />
        <ThemedText type="small" style={{ color: "#FFFFFF", marginRight: Spacing.xs }}>
          {formatDateShort(value)}
        </ThemedText>
      </Pressable>

      {showPicker && DateTimePicker ? (
        <Modal transparent animationType="fade" visible>
          <Pressable style={styles.modalOverlay} onPress={() => setShowPicker(false)}>
            <View style={[styles.modalContent, { backgroundColor: theme.backgroundDefault }]}>
              <ThemedText type="h4" style={styles.modalTitle}>{label}</ThemedText>
              <DateTimePicker
                value={value}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                onChange={(_event: any, selectedDate?: Date) => {
                  if (Platform.OS === "android") setShowPicker(false);
                  if (selectedDate) onChange(selectedDate);
                }}
                themeVariant="light"
                textColor="#000000"
              />
              {Platform.OS === "ios" ? (
                <Pressable onPress={() => setShowPicker(false)} style={[styles.doneButton, { backgroundColor: theme.primary }]}>
                  <ThemedText type="body" style={{ color: "#FFFFFF" }}>تم</ThemedText>
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  webContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: Spacing.xs,
  },
  webDateInput: {
    color: "#FFFFFF",
    fontSize: 13,
    textAlign: "center",
    flex: 1,
    padding: 0,
    margin: 0,
  },
  nativeButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: Spacing.xs,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  modalContent: {
    width: "100%",
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    alignItems: "center",
  },
  modalTitle: {
    marginBottom: Spacing.md,
    textAlign: "center",
  },
  doneButton: {
    marginTop: Spacing.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing["3xl"],
    borderRadius: BorderRadius.lg,
    alignItems: "center",
  },
});
