const bcrypt = require("bcryptjs");
const { z } = require("zod");
const Student = require("../models/Student");
const { sendError, issuesToDetails } = require("../utils/respond");
const { nameRule, contactRule, passwordRule } = require("../utils/rules");

const publicUser = (student) => ({
  studentId: student.studentId,
  name: student.name,
  email: student.email,
  contact: student.contact,
  role: "student",
});

// PATCH /api/v1/auth/me  { name, contact }  (student only)
exports.updateProfile = async (req, res) => {
  const parsed = z.object({ name: nameRule, contact: contactRule }).safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Please correct the highlighted fields.", issuesToDetails(parsed.error));
  }

  const student = await Student.findOneAndUpdate({ studentId: req.user.id }, parsed.data, {
    new: true,
    runValidators: true,
  });
  if (!student) return sendError(res, 404, "NOT_FOUND", "Account not found.");

  res.json({ success: true, data: { user: publicUser(student) } });
};

// POST /api/v1/auth/change-password  { oldPassword, newPassword }  (student only)
exports.changePassword = async (req, res) => {
  const parsed = z
    .object({ oldPassword: z.string().min(1, "Enter your old password."), newPassword: passwordRule })
    .safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Please correct the highlighted fields.", issuesToDetails(parsed.error));
  }
  const { oldPassword, newPassword } = parsed.data;

  const student = await Student.findOne({ studentId: req.user.id }).select("+password");
  if (!student) return sendError(res, 404, "NOT_FOUND", "Account not found.");

  if (!(await bcrypt.compare(oldPassword, student.password))) {
    return sendError(res, 400, "WRONG_PASSWORD", "The old password is wrong.", [
      { field: "oldPassword", message: "The old password is wrong." },
    ]);
  }
  if (oldPassword === newPassword) {
    return sendError(res, 400, "SAME_PASSWORD", "The new password must be different.", [
      { field: "newPassword", message: "The new password must be different." },
    ]);
  }

  await Student.updateOne({ studentId: student.studentId }, { password: await bcrypt.hash(newPassword, 10) });
  res.json({ success: true, data: { message: "Password changed." } });
};