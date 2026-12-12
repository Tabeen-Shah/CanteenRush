const crypto = require("crypto");
const { z } = require("zod");
const CheckoutSession = require("../models/CheckoutSession");
const Payment = require("../models/Payment");
const Notification = require("../models/Notification");
const { sendError, issuesToDetails } = require("../utils/respond");
const { itemsRule } = require("../utils/rules");
const { takeStock, restoreStock, mergeItems, saveOrder, undoOrder } = require("./orderController");

const HOLD_MINUTES = 5;

// The Safepay package is loaded once, when it is first needed
let safepayClient = null;
async function getSafepay() {
  if (!safepayClient) {
    const { Safepay } = await import("@sfpy/node-sdk");
    safepayClient = new Safepay({
      environment: process.env.SAFEPAY_ENV || "sandbox",
      apiKey: process.env.SAFEPAY_PUBLIC_KEY,
      v1Secret: process.env.SAFEPAY_SECRET_KEY,
      webhookSecret: process.env.SAFEPAY_WEBHOOK_SECRET,
    });
  }
  return safepayClient;
}

// Plain copy of the held lines (name and price are the ones the student saw)
const linesOf = (session) =>
  session.items.map((line) => ({
    itemId: line.itemId,
    itemName: line.itemName,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
  }));

// Ends a hold that is still waiting for payment and gives the stock back.
// ONE atomic step, so the stock goes back only once, even if two things try at the same time.
async function closeHold(sessionId, status, failReason = "") {
  const session = await CheckoutSession.findOneAndUpdate(
    { sessionId, status: "CREATED" },
    { status, failReason },
    { returnDocument: "after" }
  );
  if (!session) return false;
  await restoreStock(linesOf(session));
  return true;
}

// Called by a timer (server.js): every hold older than 5 minutes gives its stock back
exports.expireHolds = async () => {
  const old = await CheckoutSession.find({ status: "CREATED", expiresAt: { $lte: new Date() } })
    .select("sessionId")
    .lean();
  for (const row of old) {
    if (await closeHold(row.sessionId, "EXPIRED")) console.log(`[PAYMENT] Hold ${row.sessionId} expired, stock returned`);
  }
};

const checkoutSchema = z.object({ items: itemsRule, returnUrl: z.string().regex(/^(mobileapp|exp|exps):\/\/[^\s<>"]+$/).optional() });

// POST /api/v1/payments/checkout  { "items": [{ "itemId": "CR-001", "quantity": 2 }] }
// Holds the stock for 5 minutes, then asks Safepay for a payment page and returns its link.
exports.startCheckout = async (req, res) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Invalid order.", issuesToDetails(parsed.error));
  }
  if (!process.env.SERVER_PUBLIC_URL) {
    return sendError(res, 500, "SERVER_ERROR", "SERVER_PUBLIC_URL is not set in .env.");
  }

  // The hold: the stock is taken now (atomic). If it is not enough, the student is told at once.
  const taken = [];
  const stock = await takeStock(mergeItems(parsed.data.items), taken);
  if (!stock.ok) return sendError(res, stock.status, stock.code, stock.message, stock.details);

  const sessionId = crypto.randomBytes(8).toString("hex").toUpperCase();
  const expiresAt = new Date(Date.now() + HOLD_MINUTES * 60 * 1000);

  try {
    await CheckoutSession.create({
      sessionId,
      studentId: req.user.id,
      items: stock.orderLines,
      total: stock.total,
      expiresAt,
    });
  } catch (err) {
    console.error("startCheckout: could not save the session:", err);
    await restoreStock(taken);
    return sendError(res, 500, "SERVER_ERROR", "Could not start the payment. Please try again.");
  }

  try {
    const safepay = await getSafepay();
    const { token } = await safepay.payments.create({ amount: stock.total, currency: "PKR" });
    const base = process.env.SERVER_PUBLIC_URL;
    const checkoutUrl = safepay.checkout.create({
      token,
      orderId: sessionId,
      cancelUrl: `${base}/cancel`,
      redirectUrl: `${base}/return`,
      source: "custom",
      webhooks: true,
    });

    await CheckoutSession.updateOne({ sessionId }, { tracker: token, returnUrl: parsed.data.returnUrl ?? "" });

    return res
      .status(201)
      .json({ success: true, data: { sessionId, checkoutUrl, total: stock.total, expiresAt } });
  } catch (err) {
    console.error("startCheckout failed:", err?.response?.data ?? err.message ?? err);
    await closeHold(sessionId, "FAILED", "GATEWAY_ERROR"); // the stock goes back
    return sendError(res, 502, "PAYMENT_GATEWAY_ERROR", "Could not start the payment. Please try again.");
  }
};

// Paid and the stock is ours: create the order, the payment record and the notification
async function placeOrder(session) {
  const lines = linesOf(session);
  let order = null;
  try {
    order = await saveOrder(
      { studentId: session.studentId, orderType: "Online", totalAmount: session.total, status: "PAID" },
      lines
    );

    await Payment.create({
      orderId: order.orderId,
      amount: session.total,
      method: "card",
      accountRef: `Safepay ${session.safepayReference}`.trim(),
      status: "SUCCESS",
      paidAt: session.paidAt ?? new Date(),
    });

    await Notification.create({
      orderId: order.orderId,
      studentId: session.studentId,
      kind: "paid",
      message: `Your payment of Rs. ${session.total} for order ${order.orderId} was successful.`,
    });

    await CheckoutSession.updateOne(
      { sessionId: session.sessionId },
      { status: "ORDER_PLACED", orderId: order.orderId }
    );
    console.log(`[PAYMENT] Session ${session.sessionId} -> order ${order.orderId}`);
  } catch (err) {
    console.error("[PAYMENT] placeOrder failed:", err);
    await undoOrder(lines, order); // the stock goes back, nothing stays half-made
    await CheckoutSession.updateOne(
      { sessionId: session.sessionId },
      { status: "FAILED", failReason: "ORDER_ERROR" }
    );
  }
}

// POST /api/v1/payments/webhook  (called by Safepay itself, so there is no login here)
// The signature proves that the message really comes from Safepay.
exports.webhook = async (req, res) => {
  const data = req.body?.data;

  // Other events are of no use to us
  if (data?.type !== "payment:created") return res.sendStatus(200);

  const secret = process.env.SAFEPAY_WEBHOOK_SECRET || "";
  const signature = String(req.headers["x-sfpy-signature"] || "");
  const expected = crypto.createHmac("sha512", secret).update(JSON.stringify(data)).digest("hex");
  const genuine =
    signature.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  if (!genuine) {
    console.warn("[PAYMENT] webhook with a wrong signature was refused");
    return res.sendStatus(400);
  }

  const note = data.notification ?? {};
  const sessionId = note.metadata?.order_id;
  const session = sessionId ? await CheckoutSession.findOne({ sessionId }) : null;
  if (!session) {
    console.log("[PAYMENT] webhook for an unknown session, ignored:", sessionId);
    return res.sendStatus(200);
  }
  if (note.state !== "PAID") return res.sendStatus(200);

  // The tracker, the amount and the currency must match what WE asked for
  if (!session.tracker || note.tracker !== session.tracker) {
    console.warn("[PAYMENT] tracker mismatch for session", sessionId);
    return res.sendStatus(400);
  }
  if (Number(note.amount) !== session.total || note.currency !== "PKR") {
    await closeHold(sessionId, "FAILED", "AMOUNT_MISMATCH");
    console.warn("[PAYMENT] amount mismatch for session", sessionId);
    return res.sendStatus(200);
  }

  const paid = { status: "PAID", paidAt: new Date(), safepayReference: String(note.reference ?? "") };

  // Normal case: the hold is still ours (even a few seconds after 5 minutes, until the timer ran).
  // ONE atomic step: Safepay may send the same webhook again, only the first one counts.
  let claimed = await CheckoutSession.findOneAndUpdate(
    { sessionId, status: "CREATED" },
    paid,
    { returnDocument: "after" }
  );

  // Late payment: the hold already ended. Try to take the stock again.
  if (!claimed) {
    const late = await CheckoutSession.findOneAndUpdate(
      { sessionId, status: "EXPIRED" },
      paid,
      { returnDocument: "after" }
    );
    if (!late) return res.sendStatus(200); // already handled

    const stock = await takeStock(mergeItems(linesOf(late)), []);
    if (!stock.ok) {
      await CheckoutSession.updateOne(
        { sessionId },
        { status: "FAILED", failReason: "OUT_OF_STOCK_AFTER_PAYMENT" }
      );
      console.warn(`[PAYMENT] Session ${sessionId} was paid after the hold ended and the stock is gone: REFUND NEEDED`);
      return res.sendStatus(200);
    }
    claimed = late;
  }

  await placeOrder(claimed);
  return res.sendStatus(200);
};

// GET /api/v1/payments/:sessionId : the app asks "was my payment confirmed?"
exports.getStatus = async (req, res) => {
  const session = await CheckoutSession.findOne({
    sessionId: String(req.params.sessionId).toUpperCase(),
    studentId: req.user.id,
  }).lean();
  if (!session) return sendError(res, 404, "NOT_FOUND", "Payment not found.");

  res.json({
    success: true,
    data: {
      status: session.status,
      orderId: session.orderId,
      total: session.total,
      expiresAt: session.expiresAt,
      failReason: session.failReason,
    },
  });
};

