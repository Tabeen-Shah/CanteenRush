const mongoose = require("mongoose");

const staffSchema = new mongoose.Schema(
  {
    // Login ID chosen by the Admin, e.g. STF-482
    staffId: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    // One ID card can belong to only one account
    idCardNumber: { type: String, required: true, unique: true, trim: true },
    contact: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, "Enter a valid email."],
    },
    address: { type: String, required: true, trim: true },

    // Not asked from the Admin for now
    age: { type: Number, min: 16, max: 80 },

    // Image links (the files themselves are uploaded later)
    photoUrl: { type: String, default: "" },
    idCardFrontUrl: { type: String, default: "" },
    idCardBackUrl: { type: String, default: "" },

    // Stores the bcrypt hash, never the real password
    password: { type: String, required: true, select: false },

    // The Admin creates the account, so it works at once. The Admin can block it later.
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Staff", staffSchema);