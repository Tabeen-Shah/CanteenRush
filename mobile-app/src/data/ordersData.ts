// Types and small helpers for orders and notifications.
// The data itself comes from the backend API.

// Same names as the backend's Order.status
export type OrderStatus =
  | "PENDING_PAYMENT"
  | "PAID"
  | "CONFIRMED"
  | "READY"
  | "COLLECTED"
  | "CANCELLED";

export type OrderLine = {
  itemId: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
};

export type OrderPayment = {
  method: "card" | "wallet" | "cash";
  accountRef: string; // masked, e.g. "card ****4242"
  paidAt: string; // ISO date text
};

export type Order = {
  orderId: string;
  status: OrderStatus;
  totalAmount: number;
  orderDate: string; // ISO date text
  etaMinutes: number | null;
  confirmedAt: string | null;
  readyAt: string | null;
  collectedAt: string | null;
  items: OrderLine[];
  payment: OrderPayment | null; // null until the order is paid
  // Only the staff screens receive these three
  studentId?: string | null;
  staffId?: string | null;
  orderType?: "Online" | "Walk-in";
};

export type NotificationKind = "paid" | "confirmed" | "ready" | "cancelled";

export type AppNotification = {
  id: string;
  orderId: string;
  kind: NotificationKind;
  message: string;
  sentAt: string; // ISO date text
  read: boolean;
};

// Statuses that mean "the order is still running"
export const ACTIVE_STATUSES: OrderStatus[] = ["PENDING_PAYMENT", "PAID", "CONFIRMED", "READY"];

// Label and colors of the small badge on every order
export const statusStyles: Record<OrderStatus, { label: string; color: string; bg: string }> = {
  PENDING_PAYMENT: { label: "Unpaid", color: "#8A6D00", bg: "#FFF3C4" },
  PAID: { label: "Paid", color: "#0B5CAD", bg: "#DCEBFA" },
  CONFIRMED: { label: "Confirmed", color: "#5B2A86", bg: "#EBDDF7" },
  READY: { label: "Ready", color: "#1B7A3A", bg: "#D8F2E0" },
  COLLECTED: { label: "Collected", color: "#555555", bg: "#E8E8E8" },
  CANCELLED: { label: "Cancelled", color: "#B3261E", bg: "#F9DEDC" },
};

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

// "12:41 PM"
export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

// "Today, 12:41 PM" / "Yesterday, 1:05 PM" / "22 Oct, 11:30 AM"
export function formatWhen(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  if (sameDay(date, now)) return `Today, ${formatTime(iso)}`;
  if (sameDay(date, yesterday)) return `Yesterday, ${formatTime(iso)}`;
  return `${date.toLocaleDateString([], { day: "numeric", month: "short" })}, ${formatTime(iso)}`;
}

// How many whole minutes have passed since this time
export function minutesSince(iso: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
}

// "just now" / "12 min ago" / "1 h 5 min ago"
export function timeAgo(iso: string) {
  const minutes = minutesSince(iso);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ${minutes % 60} min ago`;
  return formatWhen(iso);
}

const PROVIDER_NAMES: Record<string, string> = {
  card: "Card",
  jazzcash: "JazzCash",
  easypaisa: "Easypaisa",
};

// "jazzcash ****1234" -> "JazzCash ****1234"
export function prettyPaymentRef(ref: string) {
  const [provider, rest] = ref.split(" ");
  return `${PROVIDER_NAMES[provider] ?? provider} ${rest ?? ""}`.trim();
}