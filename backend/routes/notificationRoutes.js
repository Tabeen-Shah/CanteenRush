
const express = require("express");
const auth = require("../middleware/auth");
const {
  getMyNotifications,
  markRead,
  savePushToken,
  removePushToken,
} = require("../controllers/notificationController");

const router = express.Router();

router.get("/", auth, getMyNotifications);
router.post("/read", auth, markRead);
router.post("/push-token", auth, savePushToken);
router.delete("/push-token", auth, removePushToken);

module.exports = router;
