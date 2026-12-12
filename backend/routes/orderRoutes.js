const express = require("express");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const {
  createOrder,
  getMyOrders,
  getOrder,
  hideOrders,
  getQueue,
  confirmOrder,
  readyOrder,
  collectOrder,
  cancelOrder,
  createWalkInOrder,
  getReport,
} = require("../controllers/orderController");

const router = express.Router();

const student = [auth, requireRole("student")];
const staff = [auth, requireRole("staff")];

// The fixed paths (/my, /hide, /queue ...) must come BEFORE /:orderId.

// Student
router.get("/my", ...student, getMyOrders);
router.post("/hide", ...student, hideOrders);
router.post("/", ...student, createOrder); // places the order and pays, in one step

// Staff (and the report is also for the Admin)
router.get("/queue", ...staff, getQueue);
router.get("/report", auth, requireRole("staff", "admin"), getReport);
router.post("/walk-in", ...staff, createWalkInOrder);
router.post("/:orderId/confirm", ...staff, confirmOrder);
router.post("/:orderId/ready", ...staff, readyOrder);
router.post("/:orderId/collected", ...staff, collectOrder);
router.post("/:orderId/cancel", ...staff, cancelOrder);

// Student: one order
router.get("/:orderId", ...student, getOrder);

module.exports = router;