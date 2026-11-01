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

const router = express.Router();

router.post("/register/student", registerStudent);
router.post("/login", login);
router.get("/me", auth, me); // auth runs first, then me

// Admin only: manage the staff accounts
router.post("/staff", auth, requireRole("admin"), createStaff);
router.get("/staff", auth, requireRole("admin"), listStaff);
router.post("/staff/:staffId/active", auth, requireRole("admin"), setStaffActive);
router.post("/staff/:staffId/password", auth, requireRole("admin"), resetStaffPassword);

module.exports = router;