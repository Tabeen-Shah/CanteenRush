const mongoose = require("mongoose");

// One banner of the slider on the student Home screen (added by staff)
const promoSchema = new mongoose.Schema(
  {
    title: { type: String, default: "", trim: true },
    subtitle: { type: String, default: "", trim: true },
    imageUrl: { type: String, default: "" }, // e.g. "/uploads/menu/ab12cd.jpg"
    isActive: { type: Boolean, default: true }, // false = students do not see it
  },
  { timestamps: true }
);

module.exports = mongoose.model("Promo", promoSchema);