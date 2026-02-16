import React, { useState, useCallback } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { GlassCard } from "../../components/web/GlassCard";
import { WebColors, WebSpacing, WebTypography } from "../../constants/webTheme";
import { getTransactions } from "../../lib/storage";
import { Transaction, getCurrencySymbol } from "../../types/transaction";

type Props = {
  onNavigate?: (screen: string) => void;
};

export default function WebCashTransactionsScreen({ onNavigate }: Props) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    const txns = await getTransactions();
    setTransactions(txns.filter(t => t.type === "receipt" || t.type === "payment"));
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const types = [
    { key: null, label: "الكل" },
    { key: "receipt", label: "قبض" },
    { key: "payment", label: "صرف" },
  ];

  const filteredTransactions = selectedType 
    ? transactions.filter(t => t.type === selectedType)
    : transactions;

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={WebColors.primary} />
      </View>
    );
  }

  return (
    <ScrollView 
      style={styles.container} 
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.pageTitle}>القبض والصرف</Text>

      <View style={styles.filterRow}>
        {types.map((type) => (
          <FilterChip
            key={type.key || "all"}
            label={type.label}
            isActive={selectedType === type.key}
            onPress={() => setSelectedType(type.key)}
          />
        ))}
      </View>

      <GlassCard style={styles.tableCard}>
        {filteredTransactions.length > 0 ? (
          filteredTransactions.map((txn, index) => (
            <CashRowWeb
              key={txn.id}
              transaction={txn}
              isLast={index === filteredTransactions.length - 1}
            />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Feather name="dollar-sign" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>لا توجد معاملات نقدية</Text>
          </View>
        )}
      </GlassCard>
    </ScrollView>
  );
}

function FilterChip({ label, isActive, onPress }: { label: string; isActive: boolean; onPress: () => void }) {
  const [isHovered, setIsHovered] = useState(false);
  return (
    <Pressable
      style={[styles.filterChip, isActive && styles.filterChipActive, isHovered && !isActive && styles.filterChipHovered]}
      onPress={onPress}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function CashRowWeb({ transaction, isLast }: { transaction: Transaction; isLast: boolean }) {
  const [isHovered, setIsHovered] = useState(false);
  const isReceipt = transaction.type === "receipt";
  const color = isReceipt ? WebColors.accent.success : WebColors.accent.error;

  return (
    <Pressable
      style={[styles.row, !isLast && styles.rowBorder, isHovered && styles.rowHovered]}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <View style={[styles.rowIcon, { backgroundColor: `${color}15` }]}>
        <Feather name={isReceipt ? "arrow-down-left" : "arrow-up-right"} size={20} color={color} />
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowTitle}>{isReceipt ? "قبض" : "صرف"}</Text>
        <Text style={styles.rowSubtitle}>{transaction.notes || "بدون وصف"}</Text>
      </View>
      <View style={styles.rowAmount}>
        <Text style={[styles.amountText, { color }]}>
          {getCurrencySymbol(transaction.currency)} {transaction.amount.toLocaleString("en-US")}
        </Text>
        <Text style={styles.rowDate}>{new Date(transaction.createdAt).toLocaleDateString("en-GB")}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: WebSpacing.pageHorizontalPadding, paddingTop: WebSpacing.pageVerticalPadding },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  pageTitle: { ...WebTypography.pageTitle, color: WebColors.text.primary, marginBottom: WebSpacing.cardGap, textAlign: "right" },
  filterRow: { flexDirection: "row", gap: 12, marginBottom: WebSpacing.cardGap, flexWrap: "wrap" },
  filterChip: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 24, backgroundColor: WebColors.glass.background, borderWidth: 1, borderColor: WebColors.glass.border },
  filterChipActive: { backgroundColor: WebColors.primary, borderColor: WebColors.primary },
  filterChipHovered: { backgroundColor: "rgba(30, 58, 138, 0.1)" },
  filterChipText: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "500" },
  filterChipTextActive: { color: "#FFFFFF" },
  tableCard: { padding: 0, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", padding: 20, gap: 16 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: "rgba(0, 0, 0, 0.06)" },
  rowHovered: { backgroundColor: "rgba(59, 130, 246, 0.05)" },
  rowIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  rowInfo: { flex: 1 },
  rowTitle: { ...WebTypography.body, color: WebColors.text.primary, fontWeight: "600", marginBottom: 2 },
  rowSubtitle: { ...WebTypography.caption, color: WebColors.text.secondary },
  rowAmount: { alignItems: "flex-end" },
  amountText: { ...WebTypography.body, fontWeight: "700", marginBottom: 2 },
  rowDate: { ...WebTypography.caption, color: WebColors.text.muted },
  emptyState: { alignItems: "center", justifyContent: "center", padding: 60 },
  emptyText: { ...WebTypography.body, color: WebColors.text.muted, marginTop: 16 },
});
