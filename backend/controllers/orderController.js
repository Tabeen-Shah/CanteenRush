const crypto = require("crypto");
const { z } = require("zod");
const MenuItem = require("../models/MenuItem");
const Order = require("../models/Order");
const OrderItem = require("../models/OrderItem");
const Payment = require("../models/Payment");
const Notification = require("../models/Notification");

// Same error shape as the rest of the API
const sendError = (res, status, code, message, details) =>
  res.status(status).json({ success: false, error: { code, message, details } });

// ---------- Helpers ----------

// Letters and digits without look-alikes (no 0/O, 1/I). Example result: CR-7K4Q9X
const ID_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const makeOrderId = () => {
  let code = "";
  for (let i = 0; i < 6; i++) code += ID_CHARS[crypto.randomInt(ID_CHARS.length)];
  return `CR-${code}`;
};

// Gives the taken stock back (used when something fails half-way)
const restoreStock = (taken) =>
  Promise.all(
    taken.map((line) =>
      MenuItem.updateOne({ itemId: line.itemId }, { $inc: { stockQty: line.quantity } })
    )
  );

const issuesToDetails = (error) =>
  error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }));

// ---------- POST /api/v1/orders : place the order AND pay, in one step ----------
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

const checkoutSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().trim().toUpperCase().min(1),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1, "The cart is empty.")
    .max(30),
  payment: paySchema,
});

exports.createOrder = async (req, res) => {
  if (req.user.role !== "student") {
    return sendError(res, 403, "FORBIDDEN", "Only students can place orders.");
  }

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

  // If the same item came twice, add the quantities together
  const wanted = new Map();
  for (const line of items) {
    wanted.set(line.itemId, (wanted.get(line.itemId) || 0) + line.quantity);
  }

  const taken = []; // stock we already took (so we can undo it if something fails)
  let order = null;

  try {
    const orderLines = [];
    let total = 0;

    for (const [itemId, quantity] of wanted) {
      // ONE atomic step: "if enough stock, reduce it". Nobody can sneak in between.
      const item = await MenuItem.findOneAndUpdate(
        { itemId, isAvailable: true, stockQty: { $gte: quantity } },
        { $inc: { stockQty: -quantity } },
        { new: true }
      );

      if (!item) {
        await restoreStock(taken); // give back what we took for the earlier items

        const info = await MenuItem.findOne({ itemId }).select("name stockQty isAvailable");
        if (!info) {
          return sendError(res, 404, "ITEM_NOT_FOUND", `Item ${itemId} does not exist.`);
        }
        const message = !info.isAvailable
          ? `${info.name} is not available right now.`
          : `Only ${info.stockQty} left of ${info.name}.`;
        return sendError(res, 409, "OUT_OF_STOCK", message, [
          { field: itemId, message: `available: ${info.stockQty}` },
        ]);
      }

      taken.push({ itemId, quantity });
      // Name and price are copied now, so old orders never change when the menu changes
      orderLines.push({ itemId, itemName: item.name, quantity, unitPrice: item.price });
      total += item.price * quantity;
    }

    // Create the order (already PAID). If the random ID is already used (very rare), try another.
    for (let attempt = 0; attempt < 5 && !order; attempt++) {
      try {
        order = await Order.create({
          orderId: makeOrderId(),
          studentId: req.user.id,
          orderType: "Online",
          totalAmount: total,
          status: "PAID",
        });
      } catch (err) {
        if (err.code !== 11000) throw err; // only a duplicate ID is retried
      }
    }
    if (!order) throw new Error("Could not generate a unique order ID");

    await OrderItem.insertMany(orderLines.map((line) => ({ ...line, orderId: order.orderId })));

    // Never store the full card/mobile number, only a masked reference
    const last4 = pay.account.slice(-4);
    const accountRef = pay.method === "wallet" ? `${pay.provider} ****${last4}` : `card ****${last4}`;

    const payment = await Payment.create({
      orderId: order.orderId,
      amount: total, // the amount always comes from the server
      method: pay.method,
      accountRef,
      status: "SUCCESS",
      paidAt: new Date(),
    });

    await Notification.create({
      orderId: order.orderId,
      studentId: req.user.id,
      kind: "paid",
      message: `Your payment of Rs. ${total} for order ${order.orderId} was successful.`,
    });

    return res.status(201).json({
      success: true,
      data: {
        order: {
          orderId: order.orderId,
          status: order.status,
          totalAmount: order.totalAmount,
          orderDate: order.orderDate,
          items: orderLines,
        },
        payment: {
          method: payment.method,
          accountRef: payment.accountRef,
          paidAt: payment.paidAt,
        },
      },
    });
  } catch (err) {
    console.error("createOrder failed:", err);
    // Undo everything: the stock goes back and no half-made order stays in the database
    await restoreStock(taken);
    if (order) {
      await Promise.all([
        Order.deleteOne({ orderId: order.orderId }),
        OrderItem.deleteMany({ orderId: order.orderId }),
        Payment.deleteOne({ orderId: order.orderId }),
      ]);
    }
    return sendError(res, 500, "SERVER_ERROR", "Could not place the order. Please try again.");
  }
};

// ---------- Order history ----------

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

// Adds the items and the payment to each order and returns them in the shape the app uses
const attachDetails = async (orders) => {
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
    return {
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
  });
};

// GET /api/v1/orders/my : the last 1 year of this student's orders, newest first
exports.getMyOrders = async (req, res) => {
  if (req.user.role !== "student") {
    return sendError(res, 403, "FORBIDDEN", "Only students have an order history.");
  }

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
  if (req.user.role !== "student") {
    return sendError(res, 403, "FORBIDDEN", "Only students can view their orders.");
  }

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
  if (req.user.role !== "student") {
    return sendError(res, 403, "FORBIDDEN", "Only students can delete their history.");
  }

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