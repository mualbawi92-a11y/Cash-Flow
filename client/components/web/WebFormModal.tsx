import React from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, TextInput } from "react-native";
import { Feather } from "@expo/vector-icons";
import { WebColors, WebTypography } from "../../constants/webTheme";

type Props = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
};

export function WebFormModal({ visible, title, onClose, children, width = 560 }: Props) {
  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.modal, { width }]}>
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Pressable style={styles.closeBtn} onPress={onClose}>
            <Feather name="x" size={20} color={WebColors.text.secondary} />
          </Pressable>
        </View>
        <ScrollView
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </View>
    </View>
  );
}

export function FormRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={rowStyles.container}>
      <Text style={rowStyles.label}>{label}</Text>
      {children}
    </View>
  );
}

export function FormInput({
  value,
  onChangeText,
  placeholder,
  keyboardType,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  keyboardType?: "default" | "numeric" | "decimal-pad";
}) {
  return (
    <TextInput
      style={inputStyles.input}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder || ""}
      placeholderTextColor={WebColors.text.muted}
      keyboardType={keyboardType || "default"}
      textAlign="right"
    />
  );
}

export function ToggleGroup({
  options,
  value,
  onChange,
  colorActive,
}: {
  options: { key: string; label: string }[];
  value: string;
  onChange: (k: string) => void;
  colorActive?: string;
}) {
  return (
    <View style={toggleStyles.group}>
      {options.map((opt) => {
        const isActive = opt.key === value;
        return (
          <Pressable
            key={opt.key}
            style={[
              toggleStyles.btn,
              isActive && { backgroundColor: colorActive || WebColors.primary, borderColor: colorActive || WebColors.primary },
            ]}
            onPress={() => onChange(opt.key)}
          >
            <Text style={[toggleStyles.btnText, isActive && toggleStyles.btnTextActive]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SaveButton({
  onPress,
  loading,
  label,
}: {
  onPress: () => void;
  loading?: boolean;
  label?: string;
}) {
  return (
    <Pressable style={saveStyles.btn} onPress={onPress} disabled={loading}>
      {loading ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={saveStyles.text}>جاري الحفظ...</Text>
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Feather name="check" size={18} color="#fff" />
          <Text style={saveStyles.text}>{label || "حفظ"}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function AccountPickerField({
  label,
  accounts,
  selectedId,
  onSelect,
  placeholder,
}: {
  label?: string;
  accounts: { id: string; name: string; type?: string }[];
  selectedId: string | null;
  onSelect: (id: string, name: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");

  const selected = accounts.find((a) => a.id === selectedId);
  const filtered = accounts.filter((a) =>
    a.name.toLowerCase().includes(search.toLowerCase())
  );

  const TYPE_LABELS: Record<string, string> = {
    client: "عميل", supplier: "مورد", bank: "بنك", cash: "صندوق", system: "نظام",
  };

  return (
    <View>
      <Pressable
        style={pickerStyles.trigger}
        onPress={() => { setOpen(!open); setSearch(""); }}
      >
        <Text style={[pickerStyles.triggerText, !selected && pickerStyles.placeholder]}>
          {selected ? selected.name : (placeholder || "اختر حساباً")}
        </Text>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={16} color={WebColors.text.muted} />
      </Pressable>
      {open && (
        <View style={pickerStyles.inlineDropdown}>
          <TextInput
            style={pickerStyles.searchInput}
            placeholder="بحث عن حساب..."
            placeholderTextColor={WebColors.text.muted}
            value={search}
            onChangeText={setSearch}
            autoFocus
            textAlign="right"
          />
          <View>
            {filtered.slice(0, 8).map((a) => (
              <Pressable
                key={a.id}
                style={[pickerStyles.option, a.id === selectedId && pickerStyles.optionActive]}
                onPress={() => {
                  onSelect(a.id, a.name);
                  setOpen(false);
                  setSearch("");
                }}
              >
                <View style={pickerStyles.optionRow}>
                  <View style={pickerStyles.optionTypeBadge}>
                    <Text style={pickerStyles.optionTypeBadgeText}>
                      {TYPE_LABELS[a.type || ""] || a.type || ""}
                    </Text>
                  </View>
                  <Text style={[pickerStyles.optionText, a.id === selectedId && pickerStyles.optionTextActive]}>
                    {a.name}
                  </Text>
                </View>
              </Pressable>
            ))}
            {filtered.length > 8 && (
              <Text style={pickerStyles.moreResults}>
                {filtered.length - 8} نتيجة أخرى... دقّق البحث
              </Text>
            )}
            {filtered.length === 0 && (
              <Text style={pickerStyles.noResults}>لا توجد نتائج</Text>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

export function CurrencySelect({
  value,
  onChange,
  currencies,
}: {
  value: string;
  onChange: (v: string) => void;
  currencies?: string[];
}) {
  const DEFAULT_CURRENCIES = ["USD", "EUR", "GBP", "SAR", "AED", "KWD", "IQD", "JOD", "EGP", "TRY"];
  const CURRENCIES = currencies || DEFAULT_CURRENCIES;
  const [open, setOpen] = React.useState(false);

  return (
    <View style={{ width: 140 }}>
      <Pressable
        style={pickerStyles.currencyTrigger}
        onPress={() => setOpen(!open)}
      >
        <Text style={pickerStyles.currencyText}>{value}</Text>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={14} color={WebColors.text.muted} />
      </Pressable>
      {open && (
        <View style={pickerStyles.inlineDropdown}>
          {CURRENCIES.map((c) => (
            <Pressable
              key={c}
              style={[pickerStyles.option, c === value && pickerStyles.optionActive]}
              onPress={() => { onChange(c); setOpen(false); }}
            >
              <Text style={[pickerStyles.optionText, c === value && pickerStyles.optionTextActive]}>{c}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "fixed" as any,
    top: 0, left: 0, right: 0, bottom: 0,
    zIndex: 1000,
    alignItems: "center",
    justifyContent: "center",
  },
  backdrop: {
    position: "absolute" as any,
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  modal: {
    backgroundColor: "#fff",
    borderRadius: 20,
    maxHeight: "85vh" as any,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 32,
    elevation: 20,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 28,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(12,122,102,0.10)",
    backgroundColor: "#fff",
  },
  title: {
    ...WebTypography.h2,
    color: WebColors.text.primary,
    fontWeight: "700",
  } as any,
  closeBtn: {
    width: 36, height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.05)",
    alignItems: "center", justifyContent: "center",
  },
  body: { flex: 1 },
  bodyContent: { padding: 28, gap: 20 },
});

const rowStyles = StyleSheet.create({
  container: { gap: 8 },
  label: {
    ...WebTypography.caption,
    color: WebColors.text.secondary,
    fontWeight: "600",
    textAlign: "right",
  } as any,
});

const inputStyles = StyleSheet.create({
  input: {
    height: 48,
    borderWidth: 1.5,
    borderColor: "rgba(12,122,102,0.15)",
    borderRadius: 12,
    paddingHorizontal: 16,
    ...WebTypography.body,
    color: WebColors.text.primary,
    backgroundColor: "#FAFCFB",
  } as any,
});

const toggleStyles = StyleSheet.create({
  group: {
    flexDirection: "row",
    borderWidth: 1.5,
    borderColor: "rgba(12,122,102,0.15)",
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#F5FAF8",
  },
  btn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: {
    ...WebTypography.caption,
    color: WebColors.text.secondary,
    fontWeight: "600",
  } as any,
  btnTextActive: { color: "#fff" },
});

const saveStyles = StyleSheet.create({
  btn: {
    backgroundColor: WebColors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  text: {
    ...WebTypography.body,
    color: "#fff",
    fontWeight: "700",
  } as any,
});

const pickerStyles = StyleSheet.create({
  trigger: {
    height: 48,
    borderWidth: 1.5,
    borderColor: "rgba(12,122,102,0.15)",
    borderRadius: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FAFCFB",
  },
  triggerText: {
    ...WebTypography.body,
    color: WebColors.text.primary,
    flex: 1,
    textAlign: "right",
  } as any,
  placeholder: { color: WebColors.text.muted },
  dropdown: {
    position: "absolute" as any,
    top: 52,
    left: 0, right: 0,
    backgroundColor: "#fff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(12,122,102,0.15)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 10,
    zIndex: 9999,
    overflow: "hidden",
  },
  inlineDropdown: {
    marginTop: 8,
    backgroundColor: "#FAFCFB",
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "rgba(12,122,102,0.15)",
    overflow: "hidden",
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 10,
  },
  optionTypeBadge: {
    backgroundColor: "rgba(12,122,102,0.08)",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  optionTypeBadgeText: {
    fontSize: 10,
    color: WebColors.primary,
    fontWeight: "600" as const,
  },
  moreResults: {
    padding: 12,
    fontSize: 12,
    color: WebColors.text.muted,
    textAlign: "center" as const,
    fontStyle: "italic" as const,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.04)",
  },
  searchInput: {
    height: 40,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.06)",
    ...WebTypography.caption,
    color: WebColors.text.primary,
  } as any,
  option: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.04)",
  },
  optionActive: { backgroundColor: WebColors.primarySoft },
  optionText: {
    ...WebTypography.caption,
    color: WebColors.text.primary,
    textAlign: "right",
  } as any,
  optionTextActive: { color: WebColors.primary, fontWeight: "700" },
  noResults: {
    padding: 16,
    ...WebTypography.caption,
    color: WebColors.text.muted,
    textAlign: "center",
  } as any,
  currencyTrigger: {
    height: 48,
    borderWidth: 1.5,
    borderColor: "rgba(12,122,102,0.15)",
    borderRadius: 12,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FAFCFB",
  },
  currencyText: {
    ...WebTypography.body,
    color: WebColors.text.primary,
    fontWeight: "700",
  } as any,
});
