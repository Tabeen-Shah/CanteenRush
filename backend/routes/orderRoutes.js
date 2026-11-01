const express = require("express");
const auth = require("../middleware/auth");
const {
  createOrder,
  getMyOrders,
  getOrder,
  hideOrders,
} = require("../controllers/orderController");

const router = express.Router();

// Every order route needs a logged-in user.
// The fixed paths (/my, /hide) must come BEFORE /:orderId.
router.get("/my", auth, getMyOrders);
router.post("/hide", auth, hideOrders);
router.post("/", auth, createOrder); // places the order and pays, in one step
router.get("/:orderId", auth, getOrder);

module.exports = router;