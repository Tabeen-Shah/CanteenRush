const express = require("express");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const {
  registerStudent,
  login,
  me,
  createStaff,
  listStaff,
  setStaffActive,
  resetStaffPassword,
} = require("../controllers/authController");
const { forgotPassword, verifyOtp, resetPassword } = require("../controllers/passwordController");
const { updateProfile, changePassword } = require("../controllers/profileController");

const router = express.Router();

router.post("/register/student", registerStudent);
router.post("/login", login);
router.get("/me", auth, me); // auth runs first, then me

// Student forgot password (3 steps, no login needed)
router.post("/forgot-password", forgotPassword);
router.post("/verify-otp", verifyOtp);
router.post("/reset-password", resetPassword);

// Student: own profile
router.patch("/me", auth, requireRole("student"), updateProfile);
router.post("/change-password", auth, requireRole("student"), changePassword);

// Admin only: manage the staff accounts
router.post("/staff", auth, requireRole("admin"), createStaff);
router.get("/staff", auth, requireRole("admin"), listStaff);
router.post("/staff/:staffId/active", auth, requireRole("admin"), setStaffActive);
router.post("/staff/:staffId/password", auth, requireRole("admin"), resetStaffPassword);

module.exports = router;