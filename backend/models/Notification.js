const mongoose = require("mongoose");
const { sendPushToStudent } = require("../utils/push");

const notificationSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, index: true },
    studentId: { type: String, required: true },

    // Decides the heading and icon in the app
    kind: { type: String, required: true, enum: ["paid", "confirmed", "ready", "cancelled"] },
    message: { type: String, required: true, trim: true },
    sentAt: { type: Date, default: Date.now },

    // false = shows the orange dot in the app
    isRead: { type: Boolean, default: false },
    // true = hidden from the student together with its order
    hiddenByStudent: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// A student's notifications, newest first
notificationSchema.index({ studentId: 1, sentAt: -1 });

// Every NEW notification also goes to the student's phone as a push notification.
// This one place covers payment, confirm, ready and cancel, so no controller has to change.
notificationSchema.pre("save", function () {
  this.$locals.wasNew = this.isNew;
});

notificationSchema.post("save", function (doc) {
  if (!doc.$locals.wasNew) return;
  // Not awaited: a slow or failing push must never slow down or break the order flow
  sendPushToStudent(doc.studentId, { kind: doc.kind, orderId: doc.orderId, message: doc.message }).catch((error) =>
    console.error("Push failed:", error.message)
  );
});

module.exports = mongoose.model("Notification", notificationSchema);
