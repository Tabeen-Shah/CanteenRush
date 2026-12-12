const express = require("express");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { uploadImage } = require("../middleware/uploadImage");
const { listPromos, createPromo, updatePromo, setActive, deletePromo } = require("../controllers/promoController");

const router = express.Router();

// Every logged-in user can read the deals (students see only the active ones)
router.get("/", auth, listPromos);

// Only staff can change them
router.post("/", auth, requireRole("staff"), uploadImage, createPromo);
router.post("/:id", auth, requireRole("staff"), uploadImage, updatePromo);
router.patch("/:id/active", auth, requireRole("staff"), setActive);
router.delete("/:id", auth, requireRole("staff"), deletePromo);

module.exports = router;