const mongoose = require("mongoose");
const { z } = require("zod");
const Notification = require("../models/Notification");

const sendError = (res, status, code, message, details) =>
  res.status(status).json({ success: false, error: { code, message, details } });

// GET /api/v1/notifications : this student's notifications, newest first
exports.getMyNotifications = async (req, res) => {
  if (req.user.role !== "student") {
    return sendError(res, 403, "FORBIDDEN", "Only students have notifications.");
  }

  const list = await Notification.find({
    studentId: req.user.id,
    hiddenByStudent: { $ne: true },
  })
    .sort({ sentAt: -1 })
    .limit(100)
    .lean();

  return res.json({
    success: true,
    data: {
      notifications: list.map((n) => ({
        id: String(n._id),
        orderId: n.orderId,
        kind: n.kind,
        message: n.message,
        sentAt: n.sentAt,
        read: !!n.isRead,
      })),
    },
  });
};

// POST /api/v1/notifications/read : { "ids": ["..."] } or { "all": true }
const readSchema = z.object({
  ids: z.array(z.string()).max(200).optional(),
  all: z.boolean().optional(),
});

exports.markRead = async (req, res) => {
  if (req.user.role !== "student") {
    return sendError(res, 403, "FORBIDDEN", "Only students have notifications.");
  }

  const parsed = readSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Invalid request.");
  }

  const filter = { studentId: req.user.id, isRead: { $ne: true } };
  if (!parsed.data.all) {
    // Only real database IDs are accepted
    filter._id = { $in: (parsed.data.ids ?? []).filter((id) => mongoose.isValidObjectId(id)) };
  }

  await Notification.updateMany(filter, { isRead: true });
  return res.json({ success: true, data: {} });
};