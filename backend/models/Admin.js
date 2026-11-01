const mongoose = require("mongoose");

const adminSchema = new mongoose.Schema(
  {
    adminId: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    contact: { type: String, required: true, trim: true },
    // Stores the bcrypt hash, never the real password
    password: { type: String, required: true, select: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Admin", adminSchema);