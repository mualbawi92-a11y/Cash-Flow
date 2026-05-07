import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { getOrCreatePeerId, getIncomingPairRequests } from "@/lib/network";

const POLL_INTERVAL_MS = 60_000;

interface PairRequestsContextValue {
  pendingPairRequestCount: number;
  refreshPairRequests: () => Promise<void>;
}

const PairRequestsContext = createContext<PairRequestsContextValue>({
  pendingPairRequestCount: 0,
  refreshPairRequests: async () => {},
});

export function PairRequestsProvider({ children }: { children: React.ReactNode }) {
  const [pendingPairRequestCount, setPendingPairRequestCount] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchCount = useCallback(async () => {
    try {
      const peerId = await getOrCreatePeerId();
      if (!peerId) return;
      const requests = await getIncomingPairRequests(peerId);
      const pending = requests.filter((r) => r.status === "pending");
      setPendingPairRequestCount(pending.length);
    } catch {
      // بدون إجراء عند فشل الجلب
    }
  }, []);

  useEffect(() => {
    fetchCount();
    intervalRef.current = setInterval(fetchCount, POLL_INTERVAL_MS);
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
