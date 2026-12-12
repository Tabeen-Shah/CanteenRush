const express = require("express");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { startCheckout, webhook, getStatus } = require("../controllers/paymentController");

const router = express.Router();

// Safepay calls this itself (no login). The signature is checked inside.
router.post("/webhook", webhook);

// Student
router.post("/checkout", auth, requireRole("student"), startCheckout);
router.get("/:sessionId", auth, requireRole("student"), getStatus);

module.exports = router;
