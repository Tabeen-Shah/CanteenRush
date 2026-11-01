const mongoose = require("mongoose");

const passwordResetSchema = new mongoose.Schema(
  {
    // Only one of these three is filled for each reset request
    studentId: { type: String, default: null, index: true },
    staffId: { type: String, default: null, index: true },
    adminId: { type: String, default: null, index: true },

    // Stored as a hash, never the real OTP
    otp: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    isUsed: { type: Boolean, default: false },
    // Wrong tries so far; the account is locked after 5
    attempts: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

// TTL index: MongoDB deletes the document automatically when expiresAt has passed
passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("PasswordReset", passwordResetSchema);