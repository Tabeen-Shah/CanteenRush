const mongoose = require("mongoose");

const menuItemSchema = new mongoose.Schema(
  {
    // Short readable ID created by the server, e.g. CR-012
    itemId: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, unique: true, trim: true },

    // Plain text (not a fixed list), because staff can add new categories from the app
    category: { type: String, required: true, trim: true },
    subCategory: { type: String, default: "", trim: true },
    description: { type: String, default: "", trim: true },

    price: { type: Number, required: true, min: 1 },
    stockQty: { type: Number, required: true, min: 0, default: 0 },
    imageUrl: { type: String, default: "" },
    isAvailable: { type: Boolean, default: true },
    // Shown in the "Popular Items" row on the Home screen
    isPopular: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("MenuItem", menuItemSchema);