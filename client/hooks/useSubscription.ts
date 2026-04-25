import { useState, useCallback, useEffect } from "react";
import { 
  getSubscriptionStatus, 
  incrementOperationCount,
  registerDevice,
  SubscriptionStatus 
} from "@/lib/subscription";

export function useSubscription() {
  const [status, setStatus] = useState<SubscriptionStatus>({
    isSubscribed: false,
    isTrial: true,
    daysRemaining: 0,
    isExpired: false,
    operationCount: 0,
    trialLimit: 100,
    isTrialExceeded: false,
  });
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadStatus = useCallback(async () => {
    const s = await getSubscriptionStatus();
    setStatus(s);
    setLoading(false);
  }, []);

  useEffect(() => {
    registerDevice();
    loadStatus();
  }, [loadStatus]);

  const checkAndIncrement = useCallback(async (): Promise<boolean> => {
    const currentStatus = await getSubscriptionStatus();
    setStatus(currentStatus);

    if (currentStatus.isSubscribed) {
      await incrementOperationCount();
      return true;
    }

    if (currentStatus.isExpired) {
      setShowModal(true);
      return false;
    }

    if (currentStatus.isTrialExceeded) {
      setShowModal(true);
      return false;
    }

    await incrementOperationCount();
    return true;
  }, []);

  const closeModal = useCallback(() => {
    setShowModal(false);
  }, []);

  const openModal = useCallback(() => {
    setShowModal(true);
  }, []);

  const refreshAfterActivation = useCallback(async () => {
    await loadStatus();
    setShowModal(false);
  }, [loadStatus]);

  return {
    status,
    loading,
    showModal,
    checkAndIncrement,
    closeModal,
    openModal,
    refresh: loadStatus,
    refreshAfterActivation,
  };
}
