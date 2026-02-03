import { useState, useCallback, useEffect } from "react";
import { 
  getSubscriptionStatus, 
  incrementTransactionCount, 
  activateSubscription,
  SubscriptionStatus 
} from "@/lib/subscription";

export function useSubscription() {
  const [status, setStatus] = useState<SubscriptionStatus>({
    isSubscribed: false,
    transactionCount: 0,
    remainingFree: 100,
    isLimitReached: false,
  });
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadStatus = useCallback(async () => {
    const s = await getSubscriptionStatus();
    setStatus(s);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const checkAndIncrement = useCallback(async (): Promise<boolean> => {
    const currentStatus = await getSubscriptionStatus();
    
    if (currentStatus.isSubscribed) {
      return true;
    }

    if (currentStatus.isLimitReached) {
      setShowModal(true);
      return false;
    }

    const newStatus = await incrementTransactionCount();
    setStatus(newStatus);

    if (newStatus.isLimitReached) {
      setShowModal(true);
      return false;
    }

    return true;
  }, []);

  const subscribe = useCallback(async () => {
    await activateSubscription();
    await loadStatus();
    setShowModal(false);
  }, [loadStatus]);

  const closeModal = useCallback(() => {
    setShowModal(false);
  }, []);

  const openModal = useCallback(() => {
    setShowModal(true);
  }, []);

  return {
    status,
    loading,
    showModal,
    checkAndIncrement,
    subscribe,
    closeModal,
    openModal,
    refresh: loadStatus,
  };
}
