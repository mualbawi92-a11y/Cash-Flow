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
  address?: string;
  notes?: string;
  commissionTiers: CommissionTier[];
  createdAt: string;
  status?: "active" | "cancelled";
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
  transferNumber?: string;
  otp?: string;
  otpExpiry?: string;
  status: "awaiting_approval" | "pending" | "otp_generated" | "delivered" | "cancelled" | "rejected";
  createdAt: string;
  deliveredAt?: string;
}

export interface PendingOutgoingRecord {
  transferId: string;
  transferNumber?: string;
  otp?: string;
  amount: number;
  currency: string;
  senderName: string;
  beneficiaryName: string;
  receivingCity?: string;
  notes?: string;
  debitAccountId: string;
  debitAccountName: string;
  agentAccountId: string;
  agentAccountName: string;
  commissionType: string;
  commissionAmount: number;
  commissionCurrency: string;
  agentName: string;
  agentPeerId: string;
}

export const PENDING_OUTGOING_KEY = "@pending_outgoing_approvals";

export async function registerPeer(peerId: string, officeName: string): Promise<void> {
  try {
    const apiUrl = getApiUrl();
    const url = new URL("/api/network/register-peer", apiUrl);
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ peerId, officeName }),
    });
  } catch {}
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

export async function checkAgentHasTransfers(agentPeerId: string, myPeerId: string): Promise<boolean> {
  try {
    const apiUrl = getApiUrl();
    const peer = agentPeerId.trim().toUpperCase();
    const me = myPeerId.trim().toUpperCase();
    if (!peer || !me) return false;
    const [outRes, inRes] = await Promise.all([
      fetch(new URL(`/api/network/transfers/outgoing/${me}`, apiUrl)),
      fetch(new URL(`/api/network/transfers/incoming/${me}`, apiUrl)),
    ]);
    const [outData, inData] = await Promise.all([outRes.json(), inRes.json()]);
    const out: any[] = Array.isArray(outData) ? outData : [];
    const inc: any[] = Array.isArray(inData) ? inData : [];
    return out.some((t: any) => (t.to_peer_id || t.toPeerId || "").toUpperCase() === peer)
        || inc.some((t: any) => (t.from_peer_id || t.fromPeerId || "").toUpperCase() === peer);
  } catch {
    return false;
  }
}

export async function cancelPartnership(myPeerId: string, agentPeerId: string): Promise<void> {
  try {
    const apiUrl = getApiUrl();
    await fetch(new URL("/api/network/pair-requests/cancel-partnership", apiUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ myPeerId, agentPeerId }),
    });
  } catch { /* نتجاهل الخطأ — الإلغاء المحلي يتم دائماً */ }
}

export async function getCancelledPartnerships(myPeerId: string): Promise<AgentPairRequest[]> {
  try {
    const apiUrl = getApiUrl();
    const res = await fetch(new URL(`/api/network/pair-requests/cancelled?peerId=${encodeURIComponent(myPeerId)}`, apiUrl));
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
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

export async function sendNetworkTransfer(transfer: Omit<PeerTransfer, "id" | "createdAt" | "status"> & { status?: string }): Promise<PeerTransfer> {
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

export async function approveNetworkTransfer(transferId: string): Promise<PeerTransfer> {
  const apiUrl = getApiUrl();
  const url = new URL(`/api/network/transfers/${transferId}/approve`, apiUrl);
  const res = await fetch(url, { method: "POST" });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "فشل الموافقة" }));
    throw new Error(err.error || "فشل الموافقة");
  }
  return res.json();
}

export async function rejectNetworkTransfer(transferId: string): Promise<void> {
  const apiUrl = getApiUrl();
  const url = new URL(`/api/network/transfers/${transferId}/reject`, apiUrl);
  const res = await fetch(url, { method: "POST" });
  if (!res.ok) throw new Error("فشل الرفض");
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

export async function getSentPairRequests(fromPeerId: string): Promise<AgentPairRequest[]> {
  const apiUrl = getApiUrl();
  const url = new URL(`/api/network/pair-requests/sent?fromPeerId=${encodeURIComponent(fromPeerId)}`, apiUrl);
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
