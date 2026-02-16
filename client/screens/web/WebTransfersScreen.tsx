import React, { useState, useCallback } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { GlassCard } from "../../components/web/GlassCard";
import { WebColors, WebSpacing, WebTypography } from "../../constants/webTheme";
import { getTransactions } from "../../lib/storage";
import { Transaction, getCurrencySymbol } from "../../types/transaction";

type Props = {
  onNavigate?: (screen: string) => void;
};

export default function WebTransfersScreen({ onNavigate }: Props) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    const txns = await getTransactions();
    setTransactions(txns.filter(t => t.type === "transfer" || t.type === "outgoing_transfer"));
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const transferTypes = [
    { key: null, label: "الكل" },
    { key: "transfer", label: "واردة" },
    { key: "outgoing_transfer", label: "صادرة" },
  ];

  const filteredTransfers = transactions.filter((t) => {
    const matchesSearch = (t.notes || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = selectedType === null || t.type === selectedType;
    return matchesSearch && matchesType;
  });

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
      <Text style={styles.pageTitle}>الحوالات</Text>

      <View style={styles.topRow}>
        <GlassCard style={styles.searchCard}>
          <View style={styles.searchInputContainer}>
            <Feather name="search" size={20} color={WebColors.text.muted} />
            <TextInput
              style={styles.searchInput}
              placeholder="بحث..."
              placeholderTextColor={WebColors.text.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </GlassCard>
      </View>

      <View style={styles.filterRow}>
        {transferTypes.map((type) => (
          <FilterChip
            key={type.key || "all"}
            label={type.label}
            isActive={selectedType === type.key}
            onPress={() => setSelectedType(type.key)}
          />
        ))}
      </View>

      <GlassCard style={styles.tableCard}>
        {filteredTransfers.length > 0 ? (
          filteredTransfers.map((txn, index) => (
            <TransferRowWeb
              key={txn.id}
              transaction={txn}
              isLast={index === filteredTransfers.length - 1}
            />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Feather name="send" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>لا توجد حوالات</Text>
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

function TransferRowWeb({ transaction, isLast }: { transaction: Transaction; isLast: boolean }) {
  const [isHovered, setIsHovered] = useState(false);
  const isIncoming = transaction.type === "transfer";
  const color = isIncoming ? WebColors.accent.success : WebColors.accent.error;

  return (
    <Pressable
      style={[styles.row, !isLast && styles.rowBorder, isHovered && styles.rowHovered]}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <View style={[styles.rowIcon, { backgroundColor: `${color}15` }]}>
        <Feather name={isIncoming ? "arrow-down-left" : "arrow-up-right"} size={20} color={color} />
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowTitle}>{isIncoming ? "حوالة واردة" : "حوالة صادرة"}</Text>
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
  topRow: { marginBottom: WebSpacing.cardGap },
  searchCard: { padding: 16, maxWidth: 400 },
  searchInputContainer: { flexDirection: "row", alignItems: "center", gap: 12 },
  searchInput: { flex: 1, ...WebTypography.body, color: WebColors.text.primary, textAlign: "right" },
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
