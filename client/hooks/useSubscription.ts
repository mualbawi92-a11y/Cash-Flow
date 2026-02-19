import { useState, useCallback, useEffect } from "react";
import { 
  getSubscriptionStatus, 
  activateWithCode,
  SubscriptionStatus 
} from "@/lib/subscription";

export function useSubscription() {
  const [status, setStatus] = useState<SubscriptionStatus>({
    isSubscribed: false,
    daysRemaining: 0,
    isExpired: false,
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
    setStatus(currentStatus);

    if (currentStatus.isSubscribed) {
      return true;
    }

    if (currentStatus.isExpired || !currentStatus.isSubscribed) {
      setShowModal(true);
      return false;
    }

    return true;
  }, []);

  const activateCode = useCallback(async (code: string): Promise<boolean> => {
    const success = await activateWithCode(code);
    if (success) {
      await loadStatus();
      setShowModal(false);
    }
    return success;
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
    activateCode,
    closeModal,
    openModal,
    refresh: loadStatus,
  };
}
