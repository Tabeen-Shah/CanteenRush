const mongoose = require("mongoose");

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

module.exports = mongoose.model("Notification", notificationSchema);