const express = require("express");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { staffSummary, listOrders } = require("../controllers/adminController");

const router = express.Router();

// Everything here is for the Admin only
router.use(auth, requireRole("admin"));

router.get("/staff-summary", staffSummary);
router.get("/orders", listOrders);

module.exports = router;