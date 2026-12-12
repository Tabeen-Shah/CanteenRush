const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const Student = require("../models/Student");
const PasswordReset = require("../models/PasswordReset");
const { sendError, issuesToDetails } = require("../utils/respond");
const { passwordRule } = require("../utils/rules");
const { sendOtpEmail } = require("../utils/mailer");

const OTP_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;

// Fake hash: the work takes the same time whether the ID exists or not
const DUMMY_HASH = bcrypt.hashSync("not-a-real-code", 10);

// POST /api/v1/auth/forgot-password  { "id": "25-ST-061" }
// The answer is ALWAYS the same, so nobody can find out which IDs are registered.
exports.forgotPassword = async (req, res) => {
  const parsed = z.object({ id: z.string().trim().toUpperCase().min(1) }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, "VALIDATION_ERROR", "Enter your Student ID.");

  const student = await Student.findOne({ studentId: parsed.data.id });

  if (student && student.isActive !== false) {
    // One new code per minute at most
    const recent = await PasswordReset.findOne({
      studentId: student.studentId,
      createdAt: { $gt: new Date(Date.now() - RESEND_SECONDS * 1000) },
    });

    if (!recent) {
      const otp = String(crypto.randomInt(100000, 1000000));
      await PasswordReset.deleteMany({ studentId: student.studentId }); // old codes die
      await PasswordReset.create({
        studentId: student.studentId,
        otp: await bcrypt.hash(otp, 10), // only the hash is stored
        expiresAt: new Date(Date.now() + OTP_MINUTES * 60 * 1000),
      });

      console.log(`[DEMO] Password reset code for ${student.studentId}: ${otp}`);
      // Not awaited: a slow email must not change the response time
      sendOtpEmail(student.email, student.name, otp).catch((err) =>
        console.error("Email failed:", err.message)
      );
    }
  } else {
    await bcrypt.hash("dummy", 10); // same waiting time
  }

  res.json({
    success: true,
    data: { message: "If this ID is registered, a 6-digit code was sent to its email." },
  });
};

// POST /api/v1/auth/verify-otp  { "id", "otp" }  ->  { resetToken }
exports.verifyOtp = async (req, res) => {
  const parsed = z
    .object({
      id: z.string().trim().toUpperCase().min(1),
      otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code."),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Enter the 6-digit code.", issuesToDetails(parsed.error));
  }
  const { id, otp } = parsed.data;

  // ONE atomic step: count this try, and refuse when 5 tries are already used
  const reset = await PasswordReset.findOneAndUpdate(
    { studentId: id, isUsed: false, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { new: true }
  );

  const match = await bcrypt.compare(otp, reset ? reset.otp : DUMMY_HASH);
  if (!reset || !match) {
    return sendError(
      res,
      400,
      "INVALID_OTP",
      "Invalid or expired code. After 5 wrong tries, ask for a new code."
    );
  }

  // A short-lived pass that is only good for setting the new password
  const resetToken = jwt.sign(
    { rid: String(reset._id), sid: id, purpose: "password-reset" },
    process.env.JWT_SECRET,
    { expiresIn: "10m" }
  );
  res.json({ success: true, data: { resetToken } });
};

// POST /api/v1/auth/reset-password  { "resetToken", "password" }
exports.resetPassword = async (req, res) => {
  const parsed = z.object({ resetToken: z.string().min(1), password: passwordRule }).safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Please correct the password.", issuesToDetails(parsed.error));
  }

  const expired = () =>
    sendError(res, 400, "INVALID_TOKEN", "This reset session has expired. Please start again.");

  let payload;
  try {
    payload = jwt.verify(parsed.data.resetToken, process.env.JWT_SECRET);
  } catch {
    return expired();
  }
  if (payload.purpose !== "password-reset") return expired();

  // The code can be used only once
  const used = await PasswordReset.findOneAndUpdate({ _id: payload.rid, isUsed: false }, { isUsed: true });
  if (!used) return expired();

  const hashed = await bcrypt.hash(parsed.data.password, 10);
  await Student.updateOne({ studentId: payload.sid }, { password: hashed });

  res.json({ success: true, data: { message: "Password changed. You can log in now." } });
};