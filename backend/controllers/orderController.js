const crypto = require("crypto");
const { z } = require("zod");
const MenuItem = require("../models/MenuItem");
const Order = require("../models/Order");
const OrderItem = require("../models/OrderItem");
const Payment = require("../models/Payment");
const Notification = require("../models/Notification");
const { sendError, issuesToDetails } = require("../utils/respond");

// ============================ Shared helpers (each is written only once) ============================

// Letters and digits without look-alikes (no 0/O, 1/I). Example result: CR-7K4Q9X
const ID_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const makeOrderId = () => {
  let code = "";
  for (let i = 0; i < 6; i++) code += ID_CHARS[crypto.randomInt(ID_CHARS.length)];
  return `CR-${code}`;
};

// Gives the taken stock back (used when something fails half-way, or an order is cancelled)
const restoreStock = (lines) =>
  Promise.all(
    lines.map((line) =>
      MenuItem.updateOne({ itemId: line.itemId }, { $inc: { stockQty: line.quantity } })
    )
  );

// If the same item came twice, add the quantities together
const mergeItems = (items) => {
  const wanted = new Map();
  for (const line of items) wanted.set(line.itemId, (wanted.get(line.itemId) || 0) + line.quantity);
  return wanted;
};

// Takes the stock of every wanted item, ONE atomic step per item ("if enough stock, reduce it").
// `taken` is filled by this function, so the caller can undo it if something fails later.
// Returns { ok: true, orderLines, total } or { ok: false, status, code, message, details }.
async function takeStock(wanted, taken) {
  const orderLines = [];
  let total = 0;

  for (const [itemId, quantity] of wanted) {
    const item = await MenuItem.findOneAndUpdate(
      { itemId, isAvailable: true, stockQty: { $gte: quantity } },
      { $inc: { stockQty: -quantity } },
      { new: true }
    );

    if (!item) {
      await restoreStock(taken); // give back what we took for the earlier items
      taken.length = 0;

      const info = await MenuItem.findOne({ itemId }).select("name stockQty isAvailable");
      if (!info) {
        return { ok: false, status: 404, code: "ITEM_NOT_FOUND", message: `Item ${itemId} does not exist.` };
      }
      const message = !info.isAvailable
        ? `${info.name} is not available right now.`
        : `Only ${info.stockQty} left of ${info.name}.`;
      return {
        ok: false,
        status: 409,
        code: "OUT_OF_STOCK",
        message,
        details: [{ field: itemId, message: `available: ${info.stockQty}` }],
      };
    }

    taken.push({ itemId, quantity });
    // Name and price are copied now, so old orders never change when the menu changes
    orderLines.push({ itemId, itemName: item.name, quantity, unitPrice: item.price });
    total += item.price * quantity;
  }

  return { ok: true, orderLines, total };
}

// Creates the order and its lines. If the random ID is already used (very rare), it tries again.
async function saveOrder(fields, orderLines) {
  let order = null;
  for (let attempt = 0; attempt < 5 && !order; attempt++) {
    try {
      order = await Order.create({ orderId: makeOrderId(), ...fields });
    } catch (err) {
      if (err.code !== 11000) throw err; // only a duplicate ID is retried
    }
  }
  if (!order) throw new Error("Could not generate a unique order ID");

  await OrderItem.insertMany(orderLines.map((line) => ({ ...line, orderId: order.orderId })));
  return order;
}

// Undo everything of a half-made order: the stock goes back and nothing stays in the database
async function undoOrder(taken, order) {
  await restoreStock(taken);
  if (order) {
    await Promise.all([
      Order.deleteOne({ orderId: order.orderId }),
      OrderItem.deleteMany({ orderId: order.orderId }),
      Payment.deleteOne({ orderId: order.orderId }),
    ]);
  }
}

// Adds the items and the payment to each order and returns them in the shape the app uses.
// forStaff = true also gives the student ID, the staff ID and the order type.
const attachDetails = async (orders, forStaff = false) => {
  const ids = orders.map((order) => order.orderId);

  const [items, payments] = await Promise.all([
    OrderItem.find({ orderId: { $in: ids } }).lean(),
    Payment.find({ orderId: { $in: ids }, status: "SUCCESS" }).lean(),
  ]);

  const itemsByOrder = new Map();
  for (const item of items) {
    if (!itemsByOrder.has(item.orderId)) itemsByOrder.set(item.orderId, []);
    itemsByOrder.get(item.orderId).push({
      itemId: item.itemId,
      itemName: item.itemName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    });
  }
  const paymentByOrder = new Map(payments.map((payment) => [payment.orderId, payment]));

  return orders.map((order) => {
    const payment = paymentByOrder.get(order.orderId);
    const shaped = {
      orderId: order.orderId,
      status: order.status,
      totalAmount: order.totalAmount,
      orderDate: order.orderDate,
      etaMinutes: order.etaMinutes,
      confirmedAt: order.confirmedAt,
      readyAt: order.readyAt,
      collectedAt: order.collectedAt,
      items: itemsByOrder.get(order.orderId) || [],
      payment: payment
        ? { method: payment.method, accountRef: payment.accountRef, paidAt: payment.paidAt }
        : null,
    };
    if (forStaff) {
      shaped.studentId = order.studentId;
      shaped.staffId = order.staffId;
      shaped.orderType = order.orderType;
    }
    return shaped;
  });
};

const itemsRule = z
  .array(
    z.object({
      itemId: z.string().trim().toUpperCase().min(1),
      quantity: z.number().int().min(1).max(100),
    })
  )
  .min(1, "The cart is empty.")
  .max(30);

// ============================ STUDENT: place the order AND pay, in one step ============================
// The order exists only after the payment is done, so an unpaid order never holds any stock.
// (The payment is a MOCK: there is no real bank.)

const paySchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("card"),
    account: z.string().regex(/^\d{16}$/, "Card number must be 16 digits."),
  }),
  z.object({
    method: z.literal("wallet"),
    provider: z.enum(["jazzcash", "easypaisa"]),
    account: z.string().regex(/^03\d{9}$/, "Enter a mobile number like 03001234567."),
  }),
]);

const checkoutSchema = z.object({ items: itemsRule, payment: paySchema });

// POST /api/v1/orders
exports.createOrder = async (req, res) => {
  // Remove spaces and dashes from the card/mobile number before checking it
  const rawPayment = req.body?.payment ?? {};
  const body = {
    ...req.body,
    payment: { ...rawPayment, account: String(rawPayment.account ?? "").replace(/[\s-]/g, "") },
  };

  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Invalid order.", issuesToDetails(parsed.error));
  }
  const { items, payment: pay } = parsed.data;

  const taken = []; // stock we already took (so we can undo it if something fails)
  let order = null;

  try {
    const stock = await takeStock(mergeItems(items), taken);
    if (!stock.ok) return sendError(res, stock.status, stock.code, stock.message, stock.details);

    order = await saveOrder(
      { studentId: req.user.id, orderType: "Online", totalAmount: stock.total, status: "PAID" },
      stock.orderLines
    );

    // Never store the full card/mobile number, only a masked reference
    const last4 = pay.account.slice(-4);
    const accountRef = pay.method === "wallet" ? `${pay.provider} ****${last4}` : `card ****${last4}`;

    const payment = await Payment.create({
      orderId: order.orderId,
      amount: stock.total, // the amount always comes from the server
      method: pay.method,
      accountRef,
      status: "SUCCESS",
      paidAt: new Date(),
    });

    await Notification.create({
      orderId: order.orderId,
      studentId: req.user.id,
      kind: "paid",
      message: `Your payment of Rs. ${stock.total} for order ${order.orderId} was successful.`,
    });

    return res.status(201).json({
      success: true,
      data: {
        order: {
          orderId: order.orderId,
          status: order.status,
          totalAmount: order.totalAmount,
          orderDate: order.orderDate,
          items: stock.orderLines,
        },
        payment: { method: payment.method, accountRef: payment.accountRef, paidAt: payment.paidAt },
      },
    });
  } catch (err) {
    console.error("createOrder failed:", err);
    await undoOrder(taken, order);
    return sendError(res, 500, "SERVER_ERROR", "Could not place the order. Please try again.");
  }
};

// ============================ STUDENT: order history ============================

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

// GET /api/v1/orders/my : the last 1 year of this student's orders, newest first
exports.getMyOrders = async (req, res) => {
  const orders = await Order.find({
    studentId: req.user.id,
    hiddenByStudent: { $ne: true }, // orders the student deleted stay hidden
    orderDate: { $gte: new Date(Date.now() - ONE_YEAR_MS) },
  })
    .sort({ orderDate: -1 })
    .limit(200)
    .lean();

  return res.json({ success: true, data: { orders: await attachDetails(orders) } });
};

// GET /api/v1/orders/:orderId : one order (the owner only)
exports.getOrder = async (req, res) => {
  const order = await Order.findOne({
    orderId: String(req.params.orderId).toUpperCase(),
    studentId: req.user.id,
    hiddenByStudent: { $ne: true },
  }).lean();

  if (!order) return sendError(res, 404, "ORDER_NOT_FOUND", "Order not found.");

  const [full] = await attachDetails([order]);
  return res.json({ success: true, data: { order: full } });
};

// POST /api/v1/orders/hide : removes finished orders from the student's history.
// The orders stay in the database, so the Admin still sees everything.
const hideSchema = z.object({
  orderIds: z.array(z.string().trim().toUpperCase().min(1)).min(1).max(100),
});

exports.hideOrders = async (req, res) => {
  const parsed = hideSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Invalid request.", issuesToDetails(parsed.error));
  }
  const ids = parsed.data.orderIds;

  // Only this student's FINISHED orders can be hidden (a running order must stay visible)
  const hideable = await Order.find({
    studentId: req.user.id,
    orderId: { $in: ids },
    status: { $in: ["COLLECTED", "CANCELLED"] },
  })
    .select("orderId")
    .lean();
  const hideIds = hideable.map((order) => order.orderId);

  if (hideIds.length > 0) {
    await Order.updateMany(
      { orderId: { $in: hideIds }, studentId: req.user.id },
      { hiddenByStudent: true }
    );
    // The notifications of those orders disappear too (privacy)
    await Notification.updateMany(
      { orderId: { $in: hideIds }, studentId: req.user.id },
      { hiddenByStudent: true }
    );
  }

  return res.json({
    success: true,
    data: { hiddenIds: hideIds, skippedCount: ids.length - hideIds.length },
  });
};

// ============================ STAFF: the order queue ============================

// GET /api/v1/orders/queue : paid orders that are not finished yet, oldest first
exports.getQueue = async (req, res) => {
  const orders = await Order.find({ status: { $in: ["PAID", "CONFIRMED", "READY"] } })
    .sort({ orderDate: 1 })
    .limit(200)
    .lean();

  res.json({ success: true, data: { orders: await attachDetails(orders, true) } });
};

// Moves an order from one status to the next in ONE atomic step.
// If two staff press the button together, only the first one wins.
async function moveOrder(req, res, { from, to, set = {}, claim = false, notify = null }) {
  const orderId = String(req.params.orderId).toUpperCase();

  const order = await Order.findOneAndUpdate(
    { orderId, status: from },
    { status: to, ...(claim ? { staffId: req.user.id } : {}), ...set },
    { new: true }
  );

  if (!order) {
    const current = await Order.findOne({ orderId }).select("status staffId");
    if (!current) return sendError(res, 404, "ORDER_NOT_FOUND", "Order not found.");
    return sendError(
      res,
      409,
      "ALREADY_HANDLED",
      `This order is already ${current.status.toLowerCase()}${current.staffId ? ` (${current.staffId})` : ""}. The list was refreshed.`
    );
  }

  if (notify && order.studentId) {
    await Notification.create({
      orderId,
      studentId: order.studentId,
      kind: notify.kind,
      message: notify.message,
    });
  }

  const [full] = await attachDetails([order.toObject()], true);
  return res.json({ success: true, data: { order: full } });
}

// POST /api/v1/orders/:orderId/confirm  { "etaMinutes": 10 }
exports.confirmOrder = async (req, res) => {
  const parsed = z.object({ etaMinutes: z.number().int().min(1).max(120) }).safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Choose a time between 1 and 120 minutes.");
  }
  const eta = parsed.data.etaMinutes;
  const orderId = String(req.params.orderId).toUpperCase();

  return moveOrder(req, res, {
    from: "PAID",
    to: "CONFIRMED",
    claim: true, // the staff member who confirms the order is written on it
    set: { etaMinutes: eta, confirmedAt: new Date() },
    notify: {
      kind: "confirmed",
      message: `Your order ${orderId} is confirmed and will be ready in about ${eta} minutes.`,
    },
  });
};

// POST /api/v1/orders/:orderId/ready
exports.readyOrder = (req, res) =>
  moveOrder(req, res, {
    from: "CONFIRMED",
    to: "READY",
    set: { readyAt: new Date() },
    notify: {
      kind: "ready",
      message: `Your order ${String(req.params.orderId).toUpperCase()} is ready. Please collect it from the counter.`,
    },
  });

// POST /api/v1/orders/:orderId/collected
exports.collectOrder = (req, res) =>
  moveOrder(req, res, { from: "READY", to: "COLLECTED", set: { collectedAt: new Date() } });

// POST /api/v1/orders/:orderId/cancel : the canteen cannot make the order (the stock goes back)
exports.cancelOrder = async (req, res) => {
  const orderId = String(req.params.orderId).toUpperCase();

  // ONE atomic step, so the stock is given back only once
  const order = await Order.findOneAndUpdate(
    { orderId, orderType: "Online", status: { $in: ["PAID", "CONFIRMED"] } },
    { status: "CANCELLED" },
    { new: true }
  );

  if (!order) {
    const current = await Order.findOne({ orderId }).select("status");
    if (!current) return sendError(res, 404, "ORDER_NOT_FOUND", "Order not found.");
    return sendError(res, 409, "CANNOT_CANCEL", `This order can no longer be cancelled (it is ${current.status.toLowerCase()}).`);
  }

  await restoreStock(await OrderItem.find({ orderId }).lean());

  if (order.studentId) {
    await Notification.create({
      orderId,
      studentId: order.studentId,
      kind: "cancelled",
      message: `Order ${orderId} was cancelled by the canteen because it could not be prepared. Your payment will be returned.`,
    });
  }

  const [full] = await attachDetails([order.toObject()], true);
  return res.json({ success: true, data: { order: full } });
};

// ============================ STAFF: manual billing (walk-in customer, cash) ============================

// POST /api/v1/orders/walk-in  { "items": [{ "itemId": "CR-001", "quantity": 2 }] }
exports.createWalkInOrder = async (req, res) => {
  const parsed = z.object({ items: itemsRule }).safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Invalid bill.", issuesToDetails(parsed.error));
  }

  const taken = [];
  let order = null;

  try {
    const stock = await takeStock(mergeItems(parsed.data.items), taken);
    if (!stock.ok) return sendError(res, stock.status, stock.code, stock.message, stock.details);

    // A walk-in customer pays cash at the counter and takes the food at once
    const now = new Date();
    order = await saveOrder(
      {
        studentId: null,
        staffId: req.user.id,
        orderType: "Walk-in",
        totalAmount: stock.total,
        status: "COLLECTED",
        confirmedAt: now,
        readyAt: now,
        collectedAt: now,
      },
      stock.orderLines
    );

    await Payment.create({
      orderId: order.orderId,
      amount: stock.total,
      method: "cash",
      accountRef: "cash at the counter",
      status: "SUCCESS",
      paidAt: now,
    });

    return res.status(201).json({
      success: true,
      data: {
        order: {
          orderId: order.orderId,
          totalAmount: order.totalAmount,
          orderDate: order.orderDate,
          items: stock.orderLines,
        },
      },
    });
  } catch (err) {
    console.error("createWalkInOrder failed:", err);
    await undoOrder(taken, order);
    return sendError(res, 500, "SERVER_ERROR", "Could not save the bill. Please try again.");
  }
};

// ============================ STAFF and ADMIN: report of the last 7 days ============================

// GET /api/v1/orders/report
exports.getReport = async (req, res) => {
  const days = 7;

  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));

  const orders = await Order.find({
    orderDate: { $gte: start },
    status: { $in: ["PAID", "CONFIRMED", "READY", "COLLECTED"] }, // cancelled orders are not sales
  })
    .select("orderId orderType totalAmount orderDate")
    .lean();

  // One bucket for every day, so days without sales also show up (as zero)
  const dayKey = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

  const buckets = new Map();
  for (let i = 0; i < days; i++) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    buckets.set(dayKey(date), { date: dayKey(date), orders: 0, revenue: 0 });
  }

  const totals = { orders: 0, revenue: 0, online: 0, walkIn: 0 };
  for (const order of orders) {
    const bucket = buckets.get(dayKey(order.orderDate));
    if (!bucket) continue;
    bucket.orders += 1;
    bucket.revenue += order.totalAmount;
    totals.orders += 1;
    totals.revenue += order.totalAmount;
    if (order.orderType === "Walk-in") totals.walkIn += 1;
    else totals.online += 1;
  }

  // The 5 items that sold the most
  const lines = await OrderItem.find({ orderId: { $in: orders.map((order) => order.orderId) } }).lean();
  const sold = new Map();
  for (const line of lines) {
    const row = sold.get(line.itemName) || { name: line.itemName, quantity: 0, revenue: 0 };
    row.quantity += line.quantity;
    row.revenue += line.quantity * line.unitPrice;
    sold.set(line.itemName, row);
  }
  const topItems = [...sold.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 5);

  res.json({ success: true, data: { days: [...buckets.values()], totals, topItems } });
};
// Used by the Admin screens (controllers/adminController.js)
exports.attachDetails = attachDetails;
// Used by the payment controller (controllers/paymentController.js)
exports.takeStock = takeStock;
exports.restoreStock = restoreStock;
exports.mergeItems = mergeItems;
exports.saveOrder = saveOrder;
exports.undoOrder = undoOrder;
