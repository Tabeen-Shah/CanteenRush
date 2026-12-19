// Sends a push notification to a Student's phone through Expo's free push service.
// It works even when the app is closed or the screen is off. It never throws into the caller's flow:
// if anything fails, the in-app notification still exists.

const Student = require("../models/Student");

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const TOKEN_PATTERN = /^Expo(nent)?PushToken\[[^\]]+\]$/;

const TITLES = {
  paid: "Payment successful",
  confirmed: "Order confirmed",
  ready: "Your order is ready!",
  cancelled: "Order cancelled",
};

const isExpoToken = (value) => typeof value === "string" && TOKEN_PATTERN.test(value);

// Returns true when Expo accepted the message
async function sendPushToStudent(studentId, { kind, orderId, message }) {
  const student = await Student.findOne({ studentId }).select("+pushToken").lean();
  const to = student && student.pushToken;
  if (!isExpoToken(to)) return false; // this student has no registered phone

  const response = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      to,
      title: TITLES[kind] || "CanteenRush",
      body: message,
      sound: "default",
      priority: "high",
      channelId: "orders",
      data: { orderId, kind },
    }),
    signal: AbortSignal.timeout(10000),
  });

  const json = await response.json().catch(() => null);
  const ticket = json && json.data;

  // The app was uninstalled or the token is old: forget it so we stop trying
  if (ticket && ticket.status === "error" && ticket.details && ticket.details.error === "DeviceNotRegistered") {
    await Student.updateOne({ studentId }, { $unset: { pushToken: 1 } });
  }
  return Boolean(ticket && ticket.status === "ok");
}

module.exports = { sendPushToStudent, isExpoToken, TOKEN_PATTERN };
