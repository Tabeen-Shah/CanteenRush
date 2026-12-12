const express = require("express");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { uploadImage } = require("../middleware/uploadImage");
const {
  getMenu,
  getMenuItem,
  createItem,
  updateItem,
  setStock,
  setAvailability,
  setImage,
  removeImage,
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
router.post("/:itemId/image", auth, requireRole("staff"), uploadImage, setImage);
router.delete("/:itemId/image", auth, requireRole("staff"), removeImage);
router.delete("/:itemId", auth, requireRole("staff"), deleteItem);

module.exports = router;