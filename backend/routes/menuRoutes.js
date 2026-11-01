const express = require("express");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const {
  getMenu,
  getMenuItem,
  createItem,
  updateItem,
  setStock,
  setAvailability,
  deleteItem,
} = require("../controllers/menuController");

const router = express.Router();

// Every logged-in user can read the menu
router.get("/", auth, getMenu);
router.get("/:itemId", auth, getMenuItem);

// Only staff can change it
router.post("/", auth, requireRole("staff"), createItem);
router.put("/:itemId", auth, requireRole("staff"), updateItem);
router.patch("/:itemId/stock", auth, requireRole("staff"), setStock);
router.patch("/:itemId/availability", auth, requireRole("staff"), setAvailability);
router.delete("/:itemId", auth, requireRole("staff"), deleteItem);

module.exports = router;