import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getOrCreatePeerId, getIncomingPairRequests } from "@/lib/network";
import { showPairRequestNotification } from "@/lib/notifications";

const POLL_INTERVAL_MS = 60_000;
const NOTIFIED_IDS_KEY = "@pair_requests_notified_ids";

interface PairRequestsContextValue {
  pendingPairRequestCount: number;
  refreshPairRequests: () => Promise<void>;
}

const PairRequestsContext = createContext<PairRequestsContextValue>({
  pendingPairRequestCount: 0,
  refreshPairRequests: async () => {},
});

async function loadNotifiedIds(): Promise<Set<string>> {
  try {
    const stored = await AsyncStorage.getItem(NOTIFIED_IDS_KEY);
    if (stored) {
      const arr: string[] = JSON.parse(stored);
      return new Set(arr);
    }
  } catch {}
  return new Set();
}

async function saveNotifiedIds(ids: Set<string>): Promise<void> {
  try {
    await AsyncStorage.setItem(NOTIFIED_IDS_KEY, JSON.stringify(Array.from(ids)));
  } catch {}
}

export function PairRequestsProvider({ children }: { children: React.ReactNode }) {
  const [pendingPairRequestCount, setPendingPairRequestCount] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  const fetchCount = useCallback(async () => {
    try {
      const peerId = await getOrCreatePeerId();
      if (!peerId) return;
      const requests = await getIncomingPairRequests(peerId);
      const pending = requests.filter((r) => r.status === "pending");
      setPendingPairRequestCount(pending.length);

      if (!initializedRef.current) return;

      const newRequests = pending.filter((r) => !notifiedIdsRef.current.has(r.id));
      if (newRequests.length > 0) {
        for (const req of newRequests) {
          await showPairRequestNotification(req.fromOfficeName, req.id);
          notifiedIdsRef.current.add(req.id);
        }
        await saveNotifiedIds(notifiedIdsRef.current);
      }
    } catch {
      // بدون إجراء عند فشل الجلب
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      notifiedIdsRef.current = await loadNotifiedIds();
      initializedRef.current = true;
      await fetchCount();
      intervalRef.current = setInterval(fetchCount, POLL_INTERVAL_MS);
    };
    init();
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [fetchCount]);

  return (
    <PairRequestsContext.Provider value={{ pendingPairRequestCount, refreshPairRequests: fetchCount }}>
      {children}
    </PairRequestsContext.Provider>
  );
}

export function usePairRequests() {
  return useContext(PairRequestsContext);
}
