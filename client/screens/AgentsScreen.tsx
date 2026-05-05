import React, { useState, useCallback } from "react";
import { View, StyleSheet, FlatList, Pressable, TextInput, Modal, Alert, ScrollView, Clipboard } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { GradientBackground } from "@/components/GradientBackground";
import { FAB } from "@/components/FAB";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { Agent, CommissionTier, getAgents, saveAgent, deleteAgent, getOrCreatePeerId } from "@/lib/network";
import { formatAmountInput, parseAmountInput, Account } from "@/types/transaction";
import { getAccounts, getSettings } from "@/lib/storage";

function generateId(): string {
  return Math.floor(1000000000 + Math.random() * 9000000000).toString();
}

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  client: "عميل",
  supplier: "مورد",
  bank: "بنك",
  cash: "صندوق",
  expense: "مصروف",
  revenue: "إيراد",
  system: "نظام",
};

export default function AgentsScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();

  const [agents, setAgents] = useState<Agent[]>([]);
  const [myPeerId, setMyPeerId] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [showMyIdModal, setShowMyIdModal] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopyPeerId = (id: string) => {
    Clipboard.setString(id);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [cities, setCities] = useState<string[]>([]);

  // حالة القوائم المنسدلة inline
  const [showAccountDropdown, setShowAccountDropdown] = useState(false);
  const [showCityDropdown, setShowCityDropdown] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");

  const [name, setName] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [peerId, setPeerId] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [notes, setNotes] = useState("");
  const [tiers, setTiers] = useState<CommissionTier[]>([]);
  const [showTiersModal, setShowTiersModal] = useState(false);
  const [tierMin, setTierMin] = useState("");
  const [tierMax, setTierMax] = useState("");
  const [tierComm, setTierComm] = useState("");
  const [tierCurrency, setTierCurrency] = useState("USD");
  const [editTierIdx, setEditTierIdx] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [agentList, pid, allAccounts, settings] = await Promise.all([
      getAgents(),
      getOrCreatePeerId(),
      getAccounts(),
      getSettings(),
    ]);
    setAgents(agentList);
    setMyPeerId(pid);
    setAccounts(allAccounts.filter((a) => a.type !== "system" && !a.isLocked));
    setCities(settings.cities || []);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openNew = () => {
    setEditingAgent(null);
    setName("");
    setSelectedAccountId(null);
    setPeerId("");
    setPhone("");
    setCity("");
    setNotes("");
    setTiers([]);
    setAccountSearch("");
    setShowAccountDropdown(false);
    setShowCityDropdown(false);
    setShowModal(true);
  };

  const openEdit = (agent: Agent) => {
    setEditingAgent(agent);
    setName(agent.name);
    setSelectedAccountId(agent.accountId || null);
    setPeerId(agent.peerId);
    setPhone(agent.phone || "");
    setCity(agent.city || "");
    setNotes(agent.notes || "");
    setTiers([...agent.commissionTiers]);
    setAccountSearch("");
    setShowAccountDropdown(false);
    setShowCityDropdown(false);
    setShowModal(true);
  };

  const handleSelectAccount = (account: Account) => {
    setSelectedAccountId(account.id);
    setName(account.name);
    setShowAccountDropdown(false);
    setAccountSearch("");
  };

  const handleSelectCity = (c: string) => {
    setCity(c);
    setShowCityDropdown(false);
  };

  const handleSave = async () => {
    if (!name.trim()) { Alert.alert("خطأ", "اختر اسم الوكيل / المكتب"); return; }
    if (!peerId.trim()) { Alert.alert("خطأ", "أدخل معرف الوكيل (Peer ID)"); return; }

    const agent: Agent = {
      id: editingAgent?.id || generateId(),
      name: name.trim(),
      accountId: selectedAccountId || undefined,
      peerId: peerId.trim().toUpperCase(),
      phone: phone.trim() || undefined,
      city: city.trim() || undefined,
      notes: notes.trim() || undefined,
      commissionTiers: tiers,
      createdAt: editingAgent?.createdAt || new Date().toISOString(),
    };
    await saveAgent(agent);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowModal(false);
    load();
  };

  const handleDelete = (agent: Agent) => {
    Alert.alert("حذف الوكيل", `هل تريد حذف "${agent.name}"؟`, [
      { text: "إلغاء", style: "cancel" },
      {
        text: "حذف",
        style: "destructive",
        onPress: async () => {
          await deleteAgent(agent.id);
          load();
        },
      },
    ]);
  };

  const openAddTier = () => {
    setEditTierIdx(null);
    setTierMin("");
    setTierMax("");
    setTierComm("");
    setTierCurrency("USD");
    setShowTiersModal(true);
  };

  const openEditTier = (idx: number) => {
    const t = tiers[idx];
    setEditTierIdx(idx);
    setTierMin(t.minAmount.toString());
    setTierMax(t.maxAmount > 0 ? t.maxAmount.toString() : "");
    setTierComm(t.commission.toString());
    setTierCurrency(t.commissionCurrency);
    setShowTiersModal(true);
  };

  const handleSaveTier = () => {
    const min = parseFloat(parseAmountInput(tierMin)) || 0;
    const max = parseFloat(parseAmountInput(tierMax)) || 0;
    const comm = parseFloat(parseAmountInput(tierComm)) || 0;
    if (comm <= 0) { Alert.alert("خطأ", "أدخل مبلغ العمولة"); return; }
    const tier: CommissionTier = { minAmount: min, maxAmount: max, commission: comm, commissionCurrency: tierCurrency };
    const newTiers = [...tiers];
    if (editTierIdx !== null) {
      newTiers[editTierIdx] = tier;
    } else {
      newTiers.push(tier);
    }
    setTiers(newTiers.sort((a, b) => a.minAmount - b.minAmount));
    setShowTiersModal(false);
  };

  const deleteTier = (idx: number) => {
    setTiers(tiers.filter((_, i) => i !== idx));
  };

  const filteredAccounts = accounts.filter((a) =>
    a.name.toLowerCase().includes(accountSearch.toLowerCase())
  );

  const renderAgent = ({ item }: { item: Agent }) => (
    <Pressable
      onPress={() => openEdit(item)}
      style={[styles.agentCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}
    >
      <View style={styles.agentHeader}>
        <View style={[styles.agentIcon, { backgroundColor: theme.primary + "20" }]}>
          <Feather name="users" size={22} color={theme.primary} />
        </View>
        <View style={{ flex: 1, marginRight: Spacing.sm }}>
          <ThemedText type="h4">{item.name}</ThemedText>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.peerId}</ThemedText>
          {item.city ? (
            <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.city}</ThemedText>
          ) : null}
        </View>
        <Pressable onPress={() => handleDelete(item)} style={styles.deleteBtn}>
          <Feather name="trash-2" size={18} color={theme.error} />
        </Pressable>
      </View>
      {item.commissionTiers.length > 0 ? (
        <View style={[styles.tiersPreview, { backgroundColor: theme.backgroundSecondary }]}>
          <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4 }}>
            جدول العمولات ({item.commissionTiers.length} شريحة)
          </ThemedText>
          {item.commissionTiers.slice(0, 2).map((t, i) => (
            <ThemedText key={i} type="small" style={{ color: theme.text }}>
              {t.minAmount.toLocaleString()} - {t.maxAmount > 0 ? t.maxAmount.toLocaleString() : "فأكثر"} : {t.commission} {t.commissionCurrency}
            </ThemedText>
          ))}
          {item.commissionTiers.length > 2 ? (
            <ThemedText type="small" style={{ color: theme.primary }}>+{item.commissionTiers.length - 2} شرائح أخرى</ThemedText>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );

  return (
    <GradientBackground>
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: Spacing.lg,
          paddingBottom: tabBarHeight + 80 + Spacing.xl,
          paddingHorizontal: Spacing.lg,
          flexGrow: 1,
        }}
        data={agents}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <View>
            <Pressable
              onPress={() => handleCopyPeerId(myPeerId)}
              style={[styles.myIdCard, { backgroundColor: theme.primary + "15", borderColor: theme.primary + "40" }]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
                <Feather name="wifi" size={20} color={theme.primary} />
                <View>
                  <ThemedText type="small" style={{ color: theme.primary }}>معرفك في الشبكة (Peer ID)</ThemedText>
                  <ThemedText type="h4" style={{ color: theme.primary }}>{myPeerId}</ThemedText>
                </View>
              </View>
              <View style={{ alignItems: "center", gap: 2 }}>
                <Feather name={copied ? "check" : "copy"} size={18} color={copied ? "#22c55e" : theme.primary} />
                <ThemedText type="small" style={{ color: copied ? "#22c55e" : theme.primary, fontSize: 10 }}>
                  {copied ? "تم النسخ" : "نسخ"}
                </ThemedText>
              </View>
            </Pressable>
            <ThemedText type="h3" style={{ marginBottom: Spacing.md, marginTop: Spacing.lg }}>
              وكلاء الشبكة ({agents.length})
            </ThemedText>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Feather name="users" size={48} color={theme.textSecondary} />
            <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.md, textAlign: "center" }}>
              لا يوجد وكلاء بعد{"\n"}أضف وكيلاً للبدء بإرسال الحوالات عبر الشبكة
            </ThemedText>
          </View>
        }
        renderItem={renderAgent}
      />
      <FAB onPress={openNew} bottom={tabBarHeight + Spacing.lg} />

      {/* مودال معرف المكتب */}
      <Modal visible={showMyIdModal} animationType="fade" transparent onRequestClose={() => setShowMyIdModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.myIdModalContent, { backgroundColor: theme.backgroundDefault }]}>
            <ThemedText type="h3" style={{ marginBottom: Spacing.md }}>معرفك في الشبكة</ThemedText>
            <Pressable
              onPress={() => handleCopyPeerId(myPeerId)}
              style={[styles.peerIdBox, { backgroundColor: theme.backgroundSecondary }]}
            >
              <ThemedText type="h2" style={{ color: theme.primary, letterSpacing: 2, textAlign: "center" }}>{myPeerId}</ThemedText>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.xs, marginTop: Spacing.sm }}>
                <Feather name={copied ? "check-circle" : "copy"} size={14} color={copied ? "#22c55e" : theme.textSecondary} />
                <ThemedText type="small" style={{ color: copied ? "#22c55e" : theme.textSecondary }}>
                  {copied ? "تم النسخ!" : "اضغط للنسخ"}
                </ThemedText>
              </View>
            </Pressable>
            <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center", marginTop: Spacing.sm }}>
              شارك هذا المعرف مع الوكلاء الآخرين ليتمكنوا من إرسال الحوالات إليك
            </ThemedText>
            <Pressable onPress={() => setShowMyIdModal(false)} style={[styles.closeBtn, { backgroundColor: theme.primary }]}>
              <ThemedText type="body" style={{ color: "#fff" }}>إغلاق</ThemedText>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* مودال إضافة/تعديل الوكيل - يحتوي على القوائم المنسدلة inline */}
      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowModal(false)}>
        <ScrollView
          style={[styles.formModal, { backgroundColor: theme.backgroundRoot }]}
          contentContainerStyle={{ padding: Spacing.lg, paddingBottom: insets.bottom + Spacing["3xl"] }}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
        >
          <View style={styles.modalHeader}>
            <ThemedText type="h3">{editingAgent ? "تعديل الوكيل" : "إضافة وكيل جديد"}</ThemedText>
            <Pressable onPress={() => setShowModal(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          {/* ── منتقي الحساب inline ── */}
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>اسم الوكيل / المكتب *</ThemedText>
          <Pressable
            onPress={() => { setShowAccountDropdown(!showAccountDropdown); setShowCityDropdown(false); }}
            style={[styles.selectorBtn, { backgroundColor: theme.backgroundSecondary, borderColor: showAccountDropdown ? theme.primary : (name ? theme.primary + "80" : theme.border) }]}
          >
            <View style={{ flex: 1 }}>
              {name ? (
                <ThemedText type="body" style={{ color: theme.text }}>{name}</ThemedText>
              ) : (
                <ThemedText type="body" style={{ color: theme.textSecondary }}>اختر من قائمة الحسابات...</ThemedText>
              )}
            </View>
            <Feather name={showAccountDropdown ? "chevron-up" : "chevron-down"} size={18} color={theme.textSecondary} />
          </Pressable>

          {showAccountDropdown ? (
            <View style={[styles.dropdown, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}>
              <TextInput
                style={[styles.searchInput, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
                placeholder="بحث عن حساب..."
                placeholderTextColor={theme.textSecondary}
                value={accountSearch}
                onChangeText={setAccountSearch}
                textAlign="right"
                autoFocus
              />
              <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {filteredAccounts.length === 0 ? (
                  <View style={styles.dropdownEmpty}>
                    <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>لا توجد حسابات مطابقة</ThemedText>
                  </View>
                ) : (
                  filteredAccounts.map((acc) => (
                    <Pressable
                      key={acc.id}
                      onPress={() => handleSelectAccount(acc)}
                      style={[
                        styles.dropdownItem,
                        { borderBottomColor: theme.border, backgroundColor: selectedAccountId === acc.id ? theme.primary + "15" : "transparent" },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <ThemedText type="body" style={{ color: theme.text, fontWeight: selectedAccountId === acc.id ? "700" : "400" }}>
                          {acc.name}
                        </ThemedText>
                        <ThemedText type="small" style={{ color: theme.textSecondary }}>
                          {ACCOUNT_TYPE_LABELS[acc.type] || acc.type} · {acc.currency}
                        </ThemedText>
                      </View>
                      {selectedAccountId === acc.id ? (
                        <Feather name="check" size={16} color={theme.primary} />
                      ) : null}
                    </Pressable>
                  ))
                )}
              </ScrollView>
            </View>
          ) : null}

          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>معرف الوكيل (Peer ID) *</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border, fontFamily: "monospace" }]}
            placeholder="PEER-XXXXXXXX"
            placeholderTextColor={theme.textSecondary}
            value={peerId}
            onChangeText={(t) => setPeerId(t.toUpperCase())}
            textAlign="right"
            autoCapitalize="characters"
            onFocus={() => { setShowAccountDropdown(false); setShowCityDropdown(false); }}
          />

          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>رقم الهاتف</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
            placeholder="رقم الهاتف"
            placeholderTextColor={theme.textSecondary}
            value={phone}
            onChangeText={setPhone}
            textAlign="right"
            keyboardType="phone-pad"
            onFocus={() => { setShowAccountDropdown(false); setShowCityDropdown(false); }}
          />

          {/* ── منتقي المدينة inline ── */}
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>المدينة</ThemedText>
          <Pressable
            onPress={() => { setShowCityDropdown(!showCityDropdown); setShowAccountDropdown(false); }}
            style={[styles.selectorBtn, { backgroundColor: theme.backgroundSecondary, borderColor: showCityDropdown ? theme.primary : (city ? theme.primary + "80" : theme.border) }]}
          >
            <View style={{ flex: 1 }}>
              {city ? (
                <ThemedText type="body" style={{ color: theme.text }}>{city}</ThemedText>
              ) : (
                <ThemedText type="body" style={{ color: theme.textSecondary }}>اختر المدينة...</ThemedText>
              )}
            </View>
            <Feather name={showCityDropdown ? "chevron-up" : "chevron-down"} size={18} color={city ? theme.primary : theme.textSecondary} />
          </Pressable>

          {showCityDropdown ? (
            <View style={[styles.dropdown, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}>
              {cities.length === 0 ? (
                <View style={styles.dropdownEmpty}>
                  <Feather name="map-pin" size={20} color={theme.textSecondary} />
                  <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center", marginTop: 4 }}>
                    أضف المدن من الإعدادات
                  </ThemedText>
                </View>
              ) : (
                <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                  {cities.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => handleSelectCity(c)}
                      style={[
                        styles.dropdownItem,
                        { borderBottomColor: theme.border, backgroundColor: city === c ? theme.primary + "15" : "transparent" },
                      ]}
                    >
                      <ThemedText type="body" style={{ color: theme.text, fontWeight: city === c ? "700" : "400", flex: 1 }}>
                        {c}
                      </ThemedText>
                      {city === c ? <Feather name="check" size={16} color={theme.primary} /> : null}
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>
          ) : null}

          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>ملاحظات</ThemedText>
          <TextInput
            style={[styles.input, styles.notesInput, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
            placeholder="ملاحظات إضافية"
            placeholderTextColor={theme.textSecondary}
            value={notes}
            onChangeText={setNotes}
            textAlign="right"
            multiline
            numberOfLines={3}
            onFocus={() => { setShowAccountDropdown(false); setShowCityDropdown(false); }}
          />

          {/* جدول العمولات */}
          <View style={styles.tiersSection}>
            <View style={styles.tiersHeader}>
              <ThemedText type="h4">جدول العمولات المتدرج</ThemedText>
              <Pressable onPress={openAddTier} style={[styles.addTierBtn, { backgroundColor: theme.primary }]}>
                <Feather name="plus" size={16} color="#fff" />
                <ThemedText type="small" style={{ color: "#fff" }}>إضافة شريحة</ThemedText>
              </Pressable>
            </View>
            {tiers.length === 0 ? (
              <View style={[styles.noTiers, { backgroundColor: theme.backgroundSecondary }]}>
                <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>
                  لا توجد شرائح عمولة بعد{"\n"}اضغط "إضافة شريحة" لإضافة نطاق مبلغ وعمولته
                </ThemedText>
              </View>
            ) : (
              <View style={[styles.tiersTable, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
                <View style={[styles.tiersTableHeader, { borderBottomColor: theme.border }]}>
                  <ThemedText type="small" style={[styles.tierCell, { color: theme.textSecondary, flex: 1.5 }]}>من - إلى</ThemedText>
                  <ThemedText type="small" style={[styles.tierCell, { color: theme.textSecondary, flex: 1 }]}>العمولة</ThemedText>
                  <View style={{ width: 32 }} />
                </View>
                {tiers.map((t, i) => (
                  <Pressable key={i} onPress={() => openEditTier(i)} style={[styles.tierRow, { borderBottomColor: theme.border }]}>
                    <ThemedText type="small" style={[styles.tierCell, { flex: 1.5 }]}>
                      {t.minAmount.toLocaleString()} - {t.maxAmount > 0 ? t.maxAmount.toLocaleString() : "فأكثر"}
                    </ThemedText>
                    <ThemedText type="small" style={[styles.tierCell, { flex: 1, color: theme.primary, fontWeight: "600" }]}>
                      {t.commission} {t.commissionCurrency}
                    </ThemedText>
                    <Pressable onPress={() => deleteTier(i)}>
                      <Feather name="trash-2" size={16} color={theme.error} />
                    </Pressable>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          <Pressable onPress={handleSave} style={[styles.saveBtn, { backgroundColor: theme.primary }]}>
            <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>
              {editingAgent ? "حفظ التعديلات" : "إضافة الوكيل"}
            </ThemedText>
          </Pressable>
        </ScrollView>
      </Modal>

      {/* مودال شرائح العمولة — مستقل لا يتداخل مع نموذج الوكيل */}
      <Modal visible={showTiersModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowTiersModal(false)}>
        <View style={[styles.tierFormModal, { backgroundColor: theme.backgroundRoot }]}>
          <View style={[styles.modalHeader, { paddingHorizontal: Spacing.lg, paddingTop: insets.top + Spacing.md }]}>
            <ThemedText type="h3">{editTierIdx !== null ? "تعديل شريحة" : "إضافة شريحة عمولة"}</ThemedText>
            <Pressable onPress={() => setShowTiersModal(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: Spacing.lg }} keyboardShouldPersistTaps="handled">
            <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>الحد الأدنى للمبلغ</ThemedText>
            <TextInput
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
              placeholder="0"
              placeholderTextColor={theme.textSecondary}
              value={tierMin}
              onChangeText={(t) => setTierMin(formatAmountInput(t))}
              textAlign="right"
              keyboardType="decimal-pad"
            />

            <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>الحد الأقصى للمبلغ (0 = بلا حد)</ThemedText>
            <TextInput
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
              placeholder="0 = بلا حد أقصى"
              placeholderTextColor={theme.textSecondary}
              value={tierMax}
              onChangeText={(t) => setTierMax(formatAmountInput(t))}
              textAlign="right"
              keyboardType="decimal-pad"
            />

            <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>مبلغ العمولة *</ThemedText>
            <TextInput
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
              placeholder="مبلغ العمولة"
              placeholderTextColor={theme.textSecondary}
              value={tierComm}
              onChangeText={(t) => setTierComm(formatAmountInput(t))}
              textAlign="right"
              keyboardType="decimal-pad"
            />

            <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>عملة العمولة</ThemedText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: Spacing.md }}>
              {["IQD", "USD", "EUR", "SAR", "AED", "TRY"].map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setTierCurrency(c)}
                  style={[styles.currencyBtn, { backgroundColor: tierCurrency === c ? theme.primary : theme.backgroundSecondary, borderColor: tierCurrency === c ? theme.primary : theme.border }]}
                >
                  <ThemedText type="small" style={{ color: tierCurrency === c ? "#fff" : theme.text }}>{c}</ThemedText>
                </Pressable>
              ))}
            </ScrollView>

            <Pressable onPress={handleSaveTier} style={[styles.saveBtn, { backgroundColor: theme.primary }]}>
              <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>حفظ الشريحة</ThemedText>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  agentCard: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg, marginBottom: Spacing.md },
  agentHeader: { flexDirection: "row", alignItems: "center" },
  agentIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", marginLeft: Spacing.md },
  deleteBtn: { padding: Spacing.sm },
  tiersPreview: { borderRadius: BorderRadius.md, padding: Spacing.sm, marginTop: Spacing.sm },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: Spacing["3xl"] },
  myIdCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  myIdModalContent: { borderRadius: BorderRadius.xl, padding: Spacing.xl, width: "85%", alignItems: "center" },
  peerIdBox: { padding: Spacing.lg, borderRadius: BorderRadius.lg, marginBottom: Spacing.sm },
  closeBtn: { paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, marginTop: Spacing.lg },
  formModal: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.lg },
  label: { marginBottom: 4, marginTop: Spacing.sm },
  input: { borderRadius: BorderRadius.lg, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: 14, marginBottom: Spacing.xs, height: 44 },
  selectorBtn: { flexDirection: "row", alignItems: "center", borderRadius: BorderRadius.lg, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, height: 44, marginBottom: 2 },
  dropdown: { borderWidth: 1, borderRadius: BorderRadius.lg, marginBottom: Spacing.sm, overflow: "hidden" },
  searchInput: { margin: Spacing.sm, borderRadius: BorderRadius.md, borderWidth: 1, paddingHorizontal: Spacing.md, height: 40, fontSize: 14 },
  dropdownItem: { flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.md, paddingVertical: Spacing.md, borderBottomWidth: 1 },
  dropdownEmpty: { padding: Spacing.lg, alignItems: "center", gap: 4 },
  notesInput: { minHeight: 80, height: undefined },
  tiersSection: { marginTop: Spacing.lg },
  tiersHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.md },
  addTierBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.md },
  noTiers: { padding: Spacing.lg, borderRadius: BorderRadius.lg, alignItems: "center" },
  tiersTable: { borderRadius: BorderRadius.lg, borderWidth: 1, overflow: "hidden" },
  tiersTableHeader: { flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderBottomWidth: 1 },
  tierRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.md, paddingVertical: Spacing.md, borderBottomWidth: 1 },
  tierCell: { textAlign: "right" },
  saveBtn: { padding: Spacing.lg, borderRadius: BorderRadius.lg, alignItems: "center", marginTop: Spacing.xl },
  tierFormModal: { flex: 1 },
  currencyBtn: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1, marginRight: Spacing.sm },
});
