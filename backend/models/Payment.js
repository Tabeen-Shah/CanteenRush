const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    // One payment per order. The link is stored only here (not inside Order) to avoid a circular reference.
    orderId: { type: String, required: true, unique: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    method: { type: String, required: true, enum: ["card", "cash", "wallet"] },
    // Masked reference or token only, never a full account number
    accountRef: { type: String, default: "" },
    status: {
      type: String,
      enum: ["PENDING", "SUCCESS", "FAILED"],
      default: "PENDING",
    },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Payment log and daily income queries
paymentSchema.index({ status: 1, paidAt: -1 });

module.exports = mongoose.model("Payment", paymentSchema);