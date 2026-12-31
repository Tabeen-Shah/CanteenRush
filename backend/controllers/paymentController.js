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

// New Safepay client (v3 API). Used for the payment session and the checkout URL.
let safepayCore = null;
function getSafepayCore() {
  if (!safepayCore) {
    const Safepay = require("@sfpy/node-core");
    const isProd = process.env.SAFEPAY_ENV === "production";
    safepayCore = Safepay(process.env.SAFEPAY_SECRET_KEY, {
      authType: "secret",
      host: isProd ? "https://api.getsafepay.com" : "https://sandbox.api.getsafepay.com",
    });
  }
  return safepayCore;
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
    const safepay = getSafepayCore();
    const env = process.env.SAFEPAY_ENV === "production" ? "production" : "sandbox";
    const base = process.env.SERVER_PUBLIC_URL;

    // 1) Create the payment session (amount is in paisa, so rupees x 100)
    const setup = await safepay.payments.session.setup({
      merchant_api_key: process.env.SAFEPAY_PUBLIC_KEY,
      intent: "CYBERSOURCE",
      mode: "payment",
      currency: "PKR",
      amount: Math.round(stock.total * 100),
      metadata: { source: "hosted", order_id: sessionId },
    });
    const token = setup.data.tracker.token;

    // 2) Get a short-lived passport token for the hosted checkout page
    const passport = await safepay.client.passport.create();
    const tbt = typeof passport.data === "string" ? passport.data : passport.data?.token;

    // 3) Build the hosted checkout URL
    const checkoutUrl = safepay.checkout.createCheckoutUrl({
      env,
      tbt,
      tracker: token,
      source: "hosted",
      order_id: sessionId,
      redirect_url: `${base}/return`,
      cancel_url: `${base}/cancel`,
    });

    await CheckoutSession.updateOne({ sessionId }, { tracker: token, returnUrl: parsed.data.returnUrl ?? "" });

    return res
      .status(201)
      .json({ success: true, data: { sessionId, checkoutUrl, total: stock.total, expiresAt } });
  } catch (err) {
    console.error("startCheckout failed:", err?.status, err?.message, JSON.stringify(err?.data ?? ""));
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
  const body = req.body ?? {};

  // Two formats exist: new "payment.succeeded" (type on top) and old "payment:created" (type inside data)
  const isNew = body.type === "payment.succeeded";
  const isOld = body.data?.type === "payment:created";
  if (!isNew && !isOld) {
    console.log("[PAYMENT] webhook event ignored, type:", body.type ?? body.data?.type);
    return res.sendStatus(200);
  }

  // The signature proves that the message really comes from Safepay (HMAC with our shared secret).
  // We accept the known ways Safepay signs it, all of them need the secret.
  const secret = process.env.SAFEPAY_WEBHOOK_SECRET || "";
  const signature = String(req.headers["x-sfpy-signature"] || "");
  const candidates = [];
  for (const algo of ["sha512", "sha256"]) {
    for (const payload of [body.data, body]) {
      candidates.push(crypto.createHmac(algo, secret).update(JSON.stringify(payload)).digest("hex"));
    }
  }
  const genuine = candidates.some(
    (expected) =>
      signature.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  );
  if (!genuine) {
    console.warn("[PAYMENT] webhook with a wrong signature was refused, header present:", signature.length > 0);
    return res.sendStatus(400);
  }

  const note = isNew ? body.data ?? {} : body.data.notification ?? {};
  const sessionId = note.metadata?.order_id;
  const session = sessionId ? await CheckoutSession.findOne({ sessionId }) : null;
  if (!session) {
    console.log("[PAYMENT] webhook for an unknown session, ignored:", sessionId);
    return res.sendStatus(200);
  }
  // New format: "payment.succeeded" already means paid. Old format: state must be PAID.
  if (!isNew && note.state !== "PAID") return res.sendStatus(200);

  // The tracker, the amount and the currency must match what WE asked for
  if (!session.tracker || note.tracker !== session.tracker) {
    console.warn("[PAYMENT] tracker mismatch for session", sessionId);
    return res.sendStatus(400);
  }
  // The session was created in paisa (x 100), so accept the amount in rupees or in paisa
  const sentAmount = Number(note.amount);
  const amountOk = sentAmount === session.total || sentAmount === session.total * 100;
  if (!amountOk || note.currency !== "PKR") {
    await closeHold(sessionId, "FAILED", "AMOUNT_MISMATCH");
    console.warn("[PAYMENT] amount mismatch for session", sessionId);
    return res.sendStatus(200);
  }

  const paid = { status: "PAID", paidAt: new Date(), safepayReference: String(note.reference ?? body.token ?? "") };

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