const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, index: true },
    // MenuItem.itemId (e.g. M-012), kept as text so history survives menu deletion
    itemId: { type: String, required: true },
    // Copy of the name and price at the time of the order
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("OrderItem", orderItemSchema);