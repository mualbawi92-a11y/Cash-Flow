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

export default function WebCurrencyExchangeScreen({ onNavigate }: Props) {
  const [exchanges, setExchanges] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    const txns = await getTransactions();
    setExchanges(txns.filter(t => t.type === "exchange"));
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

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
      <Text style={styles.pageTitle}>صرف العملات</Text>

      <GlassCard style={styles.tableCard}>
        {exchanges.length > 0 ? (
          exchanges.map((exchange, index) => (
            <ExchangeRowWeb
              key={exchange.id}
              transaction={exchange}
              isLast={index === exchanges.length - 1}
            />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Feather name="repeat" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>لا توجد عمليات صرف</Text>
          </View>
        )}
      </GlassCard>
    </ScrollView>
  );
}

function ExchangeRowWeb({ transaction, isLast }: { transaction: Transaction; isLast: boolean }) {
  const [isHovered, setIsHovered] = useState(false);
  const isBuy = transaction.exchangeType === "buy";

  return (
    <Pressable
      style={[styles.row, !isLast && styles.rowBorder, isHovered && styles.rowHovered]}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <View style={[styles.rowIcon, { backgroundColor: `${WebColors.primaryLight}15` }]}>
        <Feather name="repeat" size={20} color={WebColors.primaryLight} />
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowTitle}>{isBuy ? "شراء" : "بيع"} {transaction.currency}</Text>
        <Text style={styles.rowSubtitle}>
          {transaction.paymentType === "cash" ? "نقدي" : "آجل"} - سعر: {transaction.exchangeRate?.toLocaleString()}
        </Text>
      </View>
      <View style={styles.rowAmount}>
        <Text style={[styles.amountText, { color: WebColors.primaryLight }]}>
          {getCurrencySymbol(transaction.currency)} {transaction.amount.toLocaleString()}
        </Text>
        <Text style={styles.rowDate}>{new Date(transaction.date).toLocaleDateString("ar-IQ")}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: WebSpacing.pageHorizontalPadding, paddingTop: WebSpacing.pageVerticalPadding },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  pageTitle: { ...WebTypography.pageTitle, color: WebColors.text.primary, marginBottom: WebSpacing.cardGap, textAlign: "right" },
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
