import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiUrl } from "@/lib/query-client";

const PEER_ID_KEY = "@mohaseb_peer_id";
const AGENTS_KEY = "@mohaseb_agents";

export interface CommissionTier {
  minAmount: number;
  maxAmount: number;
  commission: number;
  commissionCurrency: string;
}

export interface Agent {
  id: string;
  name: string;
  accountId?: string;
  peerId: string;
  phone?: string;
  city?: string;
  notes?: string;
  commissionTiers: CommissionTier[];
  createdAt: string;
}

export interface PeerTransfer {
  id: string;
  fromPeerId: string;
  toPeerId: string;
  fromOfficeName: string;
  senderName: string;
  beneficiaryName: string;
  beneficiaryPhone?: string;
  amount: number;
  currency: string;
  receivingCity?: string;
  notes?: string;
  commission: number;
  commissionCurrency: string;
  otp?: string;
  otpExpiry?: string;
  status: "pending" | "otp_generated" | "delivered" | "cancelled";
  createdAt: string;
  deliveredAt?: string;
}

export async function getOrCreatePeerId(): Promise<string> {
  try {
    const stored = await AsyncStorage.getItem(PEER_ID_KEY);
    if (stored) return stored;

    const id = generatePeerId();
    await AsyncStorage.setItem(PEER_ID_KEY, id);
    return id;
  } catch {
    return generatePeerId();
  }
}

function generatePeerId(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let id = "PEER-";
  for (let i = 0; i < 8; i++) {
    id += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return id;
}

export async function getAgents(): Promise<Agent[]> {
  try {
    const data = await AsyncStorage.getItem(AGENTS_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function saveAgent(agent: Agent): Promise<void> {
  const agents = await getAgents();
  const idx = agents.findIndex((a) => a.id === agent.id);
  if (idx !== -1) {
    agents[idx] = agent;
  } else {
    agents.unshift(agent);
  }
  await AsyncStorage.setItem(AGENTS_KEY, JSON.stringify(agents));
}

export async function deleteAgent(id: string): Promise<void> {
  const agents = await getAgents();
  const filtered = agents.filter((a) => a.id !== id);
  await AsyncStorage.setItem(AGENTS_KEY, JSON.stringify(filtered));
}

export async function getAgentById(id: string): Promise<Agent | null> {
  const agents = await getAgents();
  return agents.find((a) => a.id === id) || null;
}

export function calculateAgentCommission(agent: Agent, amount: number, currency: string): { commission: number; commissionCurrency: string } {
  const tier = agent.commissionTiers.find(
    (t) => amount >= t.minAmount && (t.maxAmount <= 0 || amount <= t.maxAmount)
  );
  if (tier) {
    return { commission: tier.commission, commissionCurrency: tier.commissionCurrency };
  }
  return { commission: 0, commissionCurrency: currency };
}

export async function sendNetworkTransfer(transfer: Omit<PeerTransfer, "id" | "createdAt">): Promise<PeerTransfer> {
  const apiUrl = getApiUrl();
  const url = new URL("/api/network/transfers", apiUrl);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(transfer),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || "فشل إرسال الحوالة");
  }
  return res.json();
}

export async function getIncomingTransfers(peerId: string): Promise<PeerTransfer[]> {
  const apiUrl = getApiUrl();
  const url = new URL(`/api/network/transfers/incoming/${peerId}`, apiUrl);
  const res = await fetch(url);
  if (!res.ok) return [];
  return res.json();
}

export async function getOutgoingTransfers(peerId: string): Promise<PeerTransfer[]> {
  const apiUrl = getApiUrl();
  const url = new URL(`/api/network/transfers/outgoing/${peerId}`, apiUrl);
  const res = await fetch(url);
  if (!res.ok) return [];
  return res.json();
}

export async function generateOTP(transferId: string): Promise<{ otp: string; expiry: string }> {
  const apiUrl = getApiUrl();
  const url = new URL(`/api/network/transfers/${transferId}/otp`, apiUrl);
  const res = await fetch(url, { method: "POST" });
  if (!res.ok) throw new Error("فشل توليد الرمز");
  return res.json();
}

export async function confirmDelivery(transferId: string, otp: string): Promise<PeerTransfer> {
  const apiUrl = getApiUrl();
  const url = new URL(`/api/network/transfers/${transferId}/deliver`, apiUrl);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ otp }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || "فشل تأكيد التسليم");
  }
  return res.json();
}

export async function cancelNetworkTransfer(transferId: string): Promise<void> {
  const apiUrl = getApiUrl();
  const url = new URL(`/api/network/transfers/${transferId}/cancel`, apiUrl);
  const res = await fetch(url, { method: "POST" });
  if (!res.ok) throw new Error("فشل الإلغاء");
}

// ─── طلبات الربط بين المكاتب ───────────────────────────────────────────────

export interface AgentPairRequest {
  id: string;
  fromPeerId: string;
  fromOfficeName: string;
  toPeerId: string;
  status: "pending" | "accepted" | "rejected";
  createdAt: string;
}

export async function sendPairRequest(
  fromPeerId: string,
  fromOfficeName: string,
  toPeerId: string,
): Promise<AgentPairRequest> {
  const apiUrl = getApiUrl();
  const url = new URL("/api/network/pair-requests", apiUrl);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fromPeerId, fromOfficeName, toPeerId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "فشل إرسال الطلب" }));
    throw new Error(err.error || "فشل إرسال الطلب");
  }
  return res.json();
}

export async function getIncomingPairRequests(toPeerId: string): Promise<AgentPairRequest[]> {
  const apiUrl = getApiUrl();
  const url = new URL(`/api/network/pair-requests?toPeerId=${encodeURIComponent(toPeerId)}`, apiUrl);
  const res = await fetch(url);
  if (!res.ok) return [];
  return res.json();
}

export async function respondToPairRequest(
  id: string,
  status: "accepted" | "rejected",
): Promise<AgentPairRequest> {
  const apiUrl = getApiUrl();
  const url = new URL(`/api/network/pair-requests/${id}`, apiUrl);
  const res = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "فشل تحديث الطلب" }));
    throw new Error(err.error || "فشل تحديث الطلب");
  }
  return res.json();
}
