import { useEffect } from "react";
import { useRouter } from "expo-router";

// The payment page opens the app with this address. Nothing to show: go back to the payment screen,
// which is still waiting and opens the receipt by itself.
export default function PaymentDone() {
  const router = useRouter();
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/cart" as any);
  }, []);
  return null;
}
