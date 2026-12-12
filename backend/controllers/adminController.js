const { z } = require("zod");
const Order = require("../models/Order");
const Staff = require("../models/Staff");
const { sendError, issuesToDetails } = require("../utils/respond");
const { attachDetails } = require("./orderController");

const SALE = ["PAID", "CONFIRMED", "READY", "COLLECTED"]; // cancelled orders are not sales
const PAGE_SIZE = 30;

// Midnight of today (daysAgo = 0) or of an earlier day
const startOfDay = (daysAgo = 0) => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - daysAgo);
  return date;
};

// GET /api/v1/admin/staff-summary : sales of every staff member (today and last 7 days)
exports.staffSummary = async (req, res) => {
  const today = startOfDay(0);
  const weekStart = startOfDay(6);

  const [staff, rows] = await Promise.all([
    Staff.find().select("staffId name isActive").sort({ staffId: 1 }).lean(),
    Order.aggregate([
      { $match: { orderDate: { $gte: weekStart }, status: { $in: SALE } } },
      {
        $group: {
          _id: "$staffId", // null = online order that no staff member has confirmed yet
          weekOrders: { $sum: 1 },
          weekRevenue: { $sum: "$totalAmount" },
          todayOrders: { $sum: { $cond: [{ $gte: ["$orderDate", today] }, 1, 0] } },
          todayRevenue: { $sum: { $cond: [{ $gte: ["$orderDate", today] }, "$totalAmount", 0] } },
        },
      },
    ]),
  ]);

  const zero = { weekOrders: 0, weekRevenue: 0, todayOrders: 0, todayRevenue: 0 };
  const byStaff = new Map(rows.map(({ _id, ...numbers }) => [_id, numbers]));

  res.json({
    success: true,
    data: {
      staff: staff.map((member) => ({ ...member, ...(byStaff.get(member.staffId) ?? zero) })),
      unassigned: byStaff.get(null) ?? null,
    },
  });
};

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format 2026-11-20.");
const querySchema = z.object({
  from: ymd.optional(),
  to: ymd.optional(),
  staffId: z.string().trim().toUpperCase().optional(),
  studentId: z.string().trim().optional(),
  status: z.enum(["PENDING_PAYMENT", "PAID", "CONFIRMED", "READY", "COLLECTED", "CANCELLED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/v1/admin/orders?from=&to=&staffId=&studentId=&status=&page=
// The Admin sees EVERY order, also the ones a student deleted from his history.
exports.listOrders = async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Invalid filter.", issuesToDetails(parsed.error));
  }
  const { from, to, staffId, studentId, status, page } = parsed.data;

  const filter = {};
  if (from || to) {
    filter.orderDate = {};
    if (from) filter.orderDate.$gte = new Date(`${from}T00:00:00`);
    if (to) filter.orderDate.$lte = new Date(`${to}T23:59:59.999`);
    if (Object.values(filter.orderDate).some((date) => Number.isNaN(date.getTime()))) {
      return sendError(res, 400, "VALIDATION_ERROR", "That date does not exist.");
    }
  }
  if (staffId) filter.staffId = staffId;
  if (status) filter.status = status;
  if (studentId) filter.studentId = { $regex: escapeRegex(studentId), $options: "i" };

  const [orders, total, sums] = await Promise.all([
    Order.find(filter)
      .sort({ orderDate: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    Order.countDocuments(filter),
    Order.aggregate([
      { $match: { $and: [filter, { status: { $in: SALE } }] } },
      { $group: { _id: null, revenue: { $sum: "$totalAmount" }, saleCount: { $sum: 1 } } },
    ]),
  ]);

  res.json({
    success: true,
    data: {
      orders: await attachDetails(orders, true),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      revenue: sums[0]?.revenue ?? 0,
      saleCount: sums[0]?.saleCount ?? 0,
    },
  });
};