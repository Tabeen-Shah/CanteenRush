import { useCallback, useEffect, useState } from "react";
import { getJson } from "../config";
import { useAuth } from "../data/authStore";
import type { Order } from "../data/ordersData";

// Loads ONE order of the student and refreshes it every 10 seconds
// (stops by itself when the order is finished). Used by Track Order and Ready for Pickup.
export function useOrder(orderId?: string, intervalMs = 10000) {
  const { token } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const load = useCallback(async () => {
    if (!token || !orderId) return;
    const result = await getJson(`/orders/${orderId}`, token);
    setLoading(false);

    if (!result.success || !result.data) {
      setError(result.error?.message ?? "Could not load the order.");
      return;
    }
    setError("");
    setOrder(result.data.order as Order);
    setUpdatedAt(new Date());
  }, [token, orderId]);

  const finished = order?.status === "COLLECTED" || order?.status === "CANCELLED";

  useEffect(() => {
    load();
    if (finished) return;
    const timer = setInterval(load, intervalMs);
    return () => clearInterval(timer);
  }, [load, finished, intervalMs]);

  return { order, loading, error, updatedAt, reload: load };
}