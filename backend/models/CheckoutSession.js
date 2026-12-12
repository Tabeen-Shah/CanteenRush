const mongoose = require("mongoose");

// One online payment attempt. The stock is held (reserved) from the moment the student presses Pay Now.
const checkoutSessionSchema = new mongoose.Schema(
  {
    // Random ID sent to Safepay as "order_id", it comes back in the webhook
    sessionId: { type: String, required: true, unique: true },
    studentId: { type: String, required: true, index: true },
    items: [{ _id: false, itemId: String, itemName: String, quantity: Number, unitPrice: Number }],
    // Always calculated on the server from database prices
    total: { type: Number, required: true, min: 1 },
    // Safepay's tracker token of this payment
    tracker: { type: String, default: "" },
    // CREATED = stock is held, waiting for payment
    // EXPIRED = 5 minutes passed without payment, the stock went back
    status: {
      type: String,
      enum: ["CREATED", "PAID", "ORDER_PLACED", "FAILED", "EXPIRED"],
      default: "CREATED",
    },
    // The hold ends at this time
    expiresAt: { type: Date, required: true },
    failReason: { type: String, default: "" },
    // The app address the payment page sends the student back to (empty on the web)
    returnUrl: { type: String, default: "" },
    safepayReference: { type: String, default: "" },
    orderId: { type: String, default: null },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// The cleanup job looks for held sessions that are past their time
checkoutSessionSchema.index({ status: 1, expiresAt: 1 });

module.exports = mongoose.model("CheckoutSession", checkoutSessionSchema);
