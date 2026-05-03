import React, { useState } from "react";
import { View, Pressable, Modal, Platform, StyleSheet, TextInput, ViewStyle, StyleProp } from "react-native";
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
  showTime?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

export function DatePickerField({ value, onChange, label, showTime = false, containerStyle }: DatePickerFieldProps) {
  const { theme } = useTheme();
  const [pickerStep, setPickerStep] = useState<"none" | "date" | "time">("none");
  const [tempDate, setTempDate] = useState<Date>(value);

  const formatDateForInput = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  const formatTimeForInput = (date: Date) => {
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  };

  // ── Web ──────────────────────────────────────────────────────
  if (Platform.OS === "web") {
    return (
      <View style={[{ flexDirection: "row", gap: Spacing.sm }, containerStyle]}>
        <View style={[styles.nativeButton, { backgroundColor: theme.primary, borderColor: theme.border, flex: 1 }]}>
          <Feather name="calendar" size={14} color="#FFFFFF" />
          <TextInput
            style={styles.webInput}
            value={formatDateForInput(value)}
            onChangeText={(text) => {
              const parsed = new Date(text + "T" + formatTimeForInput(value) + ":00");
              if (!isNaN(parsed.getTime())) onChange(parsed);
            }}
            placeholder={label}
            placeholderTextColor="rgba(255,255,255,0.7)"
            {...({ type: "date" } as any)}
          />
        </View>
        {showTime ? (
          <View style={[styles.nativeButton, { backgroundColor: theme.warning, borderColor: theme.border }]}>
            <Feather name="clock" size={14} color="#FFFFFF" />
            <TextInput
              style={styles.webInput}
              value={formatTimeForInput(value)}
              onChangeText={(text) => {
                const [h, m] = text.split(":").map(Number);
                const d = new Date(value);
                d.setHours(h || 0, m || 0, 0, 0);
                if (!isNaN(d.getTime())) onChange(d);
              }}
              placeholder="الوقت"
              placeholderTextColor="rgba(255,255,255,0.7)"
              {...({ type: "time" } as any)}
            />
          </View>
        ) : null}
      </View>
    );
  }

  // ── Native ───────────────────────────────────────────────────
  const handleDateChange = (_: any, selected?: Date) => {
    if (!selected) {
      setPickerStep("none");
      return;
    }
    const merged = new Date(selected);
    merged.setHours(value.getHours(), value.getMinutes(), 0, 0);
    setTempDate(merged);

    if (Platform.OS === "android") {
      if (showTime) {
        setPickerStep("time");
      } else {
        onChange(merged);
        setPickerStep("none");
      }
    }
  };

  const handleTimeChange = (_: any, selected?: Date) => {
    if (!selected) {
      setPickerStep("none");
      return;
    }
    const merged = new Date(tempDate);
    merged.setHours(selected.getHours(), selected.getMinutes(), 0, 0);

    if (Platform.OS === "android") {
      onChange(merged);
      setPickerStep("none");
    } else {
      setTempDate(merged);
    }
  };

  const confirmIOS = () => {
    onChange(tempDate);
    setPickerStep("none");
  };

  return (
    <View style={containerStyle}>
      {/* صف الأزرار */}
      <View style={{ flexDirection: "row", gap: Spacing.sm }}>
        <Pressable
          onPress={() => { setTempDate(value); setPickerStep("date"); }}
          style={[styles.nativeButton, { backgroundColor: theme.primary, borderColor: theme.border, flex: 1 }]}
        >
          <Feather name="calendar" size={14} color="#FFFFFF" />
          <ThemedText type="small" style={{ color: "#FFFFFF" }}>
            {value.toLocaleDateString("en-GB", { year: "numeric", month: "2-digit", day: "2-digit" })}
          </ThemedText>
        </Pressable>

        {showTime ? (
          <Pressable
            onPress={() => { setTempDate(value); setPickerStep("time"); }}
            style={[styles.nativeButton, { backgroundColor: theme.warning, borderColor: theme.border }]}
          >
            <Feather name="clock" size={14} color="#FFFFFF" />
            <ThemedText type="small" style={{ color: "#FFFFFF" }}>
              {String(value.getHours()).padStart(2, "0")}:{String(value.getMinutes()).padStart(2, "0")}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>

      {/* Picker التاريخ — Modal على iOS (لا يؤثر على layout) */}
      {pickerStep === "date" && DateTimePicker ? (
        Platform.OS === "ios" ? (
          <Modal transparent animationType="fade" visible>
            <Pressable style={styles.overlay} onPress={() => setPickerStep("none")}>
              <View style={[styles.sheet, { backgroundColor: theme.backgroundDefault }]}>
                <ThemedText type="h4" style={styles.title}>{label}</ThemedText>
                <DateTimePicker
                  value={tempDate}
                  mode="date"
                  display="spinner"
                  onChange={handleDateChange}
                  themeVariant="light"
                  textColor="#000000"
                />
                {showTime ? (
                  <Pressable
                    onPress={() => setPickerStep("time")}
                    style={[styles.doneBtn, { backgroundColor: theme.warning }]}
                  >
                    <Feather name="clock" size={16} color="#fff" />
                    <ThemedText type="body" style={{ color: "#fff" }}>اختر الوقت</ThemedText>
                  </Pressable>
                ) : (
                  <Pressable onPress={confirmIOS} style={[styles.doneBtn, { backgroundColor: theme.primary }]}>
                    <ThemedText type="body" style={{ color: "#fff" }}>تم</ThemedText>
                  </Pressable>
                )}
              </View>
            </Pressable>
          </Modal>
        ) : (
          <DateTimePicker
            value={tempDate}
            mode="date"
            display="default"
            onChange={handleDateChange}
          />
        )
      ) : null}

      {/* Picker الوقت — Modal على iOS */}
      {pickerStep === "time" && DateTimePicker ? (
        Platform.OS === "ios" ? (
          <Modal transparent animationType="fade" visible>
            <Pressable style={styles.overlay} onPress={() => setPickerStep("none")}>
              <View style={[styles.sheet, { backgroundColor: theme.backgroundDefault }]}>
                <ThemedText type="h4" style={styles.title}>اختر الوقت</ThemedText>
                <DateTimePicker
                  value={tempDate}
                  mode="time"
                  display="spinner"
                  onChange={handleTimeChange}
                  themeVariant="light"
                  textColor="#000000"
                  is24Hour
                />
                <Pressable onPress={confirmIOS} style={[styles.doneBtn, { backgroundColor: theme.primary }]}>
                  <ThemedText type="body" style={{ color: "#fff" }}>تم</ThemedText>
                </Pressable>
              </View>
            </Pressable>
          </Modal>
        ) : (
          <DateTimePicker
            value={tempDate}
            mode="time"
            display="default"
            onChange={handleTimeChange}
            is24Hour
          />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  webInput: {
    color: "#FFFFFF",
    fontSize: 13,
    textAlign: "center",
    flex: 1,
    padding: 0,
    margin: 0,
  },
  nativeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: Spacing.xs,
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  sheet: {
    width: "100%",
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    alignItems: "center",
  },
  title: {
    marginBottom: Spacing.md,
    textAlign: "center",
  },
  doneBtn: {
    marginTop: Spacing.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing["3xl"],
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.sm,
  },
});
