const mongoose = require("mongoose");

const studentSchema = new mongoose.Schema(
  {
    // Roll number and login ID in one, e.g. 24-ST-061
    studentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      match: /^\d{2}-[A-Z]{2,3}-\d{3}$/,
    },
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    // Pakistani mobile number: 03XXXXXXXXX
    contact: { type: String, required: true, trim: true, match: /^03\d{9}$/ },
    // Stores the bcrypt hash (about 60 characters), never the real password
    password: { type: String, required: true, select: false, minlength: 8 },
    isActive: { type: Boolean, default: true },
    // Expo push token of the student's phone (set by the app after login); never sent to the app
    pushToken: { type: String, select: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Student", studentSchema);
