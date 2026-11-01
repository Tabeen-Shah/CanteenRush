const express = require("express");
const auth = require("../middleware/auth");
const { getMyNotifications, markRead } = require("../controllers/notificationController");

const router = express.Router();

router.get("/", auth, getMyNotifications);
router.post("/read", auth, markRead);

module.exports = router;