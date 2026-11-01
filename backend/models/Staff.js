const mongoose = require("mongoose");

const staffSchema = new mongoose.Schema(
  {
    staffId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    idCardNumber: { type: String, required: true },
    contact: { type: String, required: true },
    age: { type: Number, required: true },
    address: { type: String, required: true },
    photoUrl: { type: String, default: "" },
    idCardFrontUrl: { type: String, default: "" },
    idCardBackUrl: { type: String, default: "" },
    password: { type: String, required: true, select: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Staff", staffSchema);