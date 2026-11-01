const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
  {
    // Random, unguessable ID, e.g. CR-7K4Q9X. This is the ONLY order identifier (no serial number).
    orderId: { type: String, required: true, unique: true, trim: true },

    // null for walk-in orders
    studentId: { type: String, default: null },
    // Set when staff first acts on the order
    staffId: { type: String, default: null },

    orderType: { type: String, enum: ["Online", "Walk-in"], default: "Online" },
    orderDate: { type: Date, default: Date.now },

    // Always calculated on the server from database prices
    totalAmount: { type: Number, required: true, min: 0 },

    // Set by staff when confirming the order
    etaMinutes: { type: Number, min: 1, max: 120, default: null },

    status: {
      type: String,
      enum: ["PENDING_PAYMENT", "PAID", "CONFIRMED", "READY", "COLLECTED", "CANCELLED"],
      default: "PENDING_PAYMENT",
    },

    // Times for the Track Order timeline (the payment time is stored in Payment.paidAt)
    confirmedAt: { type: Date, default: null },
    readyAt: { type: Date, default: null },
    collectedAt: { type: Date, default: null },

    // true = the student deleted it from his history. The order itself stays in the
    // database, so the Admin's records and income reports are never affected.
    hiddenByStudent: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Student's order history, newest first
orderSchema.index({ studentId: 1, orderDate: -1 });
// Staff queue: filter by status, oldest first
orderSchema.index({ status: 1, orderDate: 1 });

module.exports = mongoose.model("Order", orderSchema);