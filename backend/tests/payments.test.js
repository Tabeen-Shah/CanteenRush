// Safepay payments: the stock hold, the signed webhook, late payments and the 5-minute timer.
const crypto = require("crypto");
const request = require("supertest");
const { buildApp } = require("./helpers/app");
const db = require("./helpers/db");
const f = require("./helpers/factory");
const MenuItem = require("../models/MenuItem");
const Order = require("../models/Order");
const OrderItem = require("../models/OrderItem");
const Payment = require("../models/Payment");
const Notification = require("../models/Notification");
const CheckoutSession = require("../models/CheckoutSession");
const { expireHolds } = require("../controllers/paymentController");

const app = buildApp();
beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const base = "/api/v1/payments";
const SESSION_ID = "ABCD1234ABCD1234";
const stockOf = async () => (await MenuItem.findOne({ itemId: "CR-001" })).stockQty;

// Safepay signs the data with the webhook secret (HMAC-SHA512); the test does the same
const sign = (data) => crypto.createHmac("sha512", process.env.SAFEPAY_WEBHOOK_SECRET).update(JSON.stringify(data)).digest("hex");
const hook = (data, signature = sign(data)) => request(app).post(`${base}/webhook`).set("x-sfpy-signature", signature).send({ data });
const paidEvent = (changes = {}) => ({
  type: "payment:created",
  notification: {
    state: "PAID",
    tracker: "track_1",
    amount: 200,
    currency: "PKR",
    reference: "REF1",
    metadata: { order_id: SESSION_ID },
    ...changes,
  },
});

// The student pressed Pay Now for 2 burgers (100 each): 2 are held, so 3 of 5 are left on the shelf
async function seedSession(sessionChanges = {}, shelfStock = 3) {
  await f.createMenuItem({ stockQty: shelfStock });
  return CheckoutSession.create({
    sessionId: SESSION_ID,
    studentId: "25-ST-061",
    items: [{ itemId: "CR-001", itemName: "Zinger Burger", quantity: 2, unitPrice: 100 }],
    total: 200,
    tracker: "track_1",
    status: "CREATED",
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    ...sessionChanges,
  });
}

describe("webhook", () => {
  test("a genuine payment creates the order, the payment record and the notification", async () => {
    await seedSession();
    const res = await hook(paidEvent());
    expect(res.status).toBe(200);

    const session = await CheckoutSession.findOne({ sessionId: SESSION_ID });
    expect(session.status).toBe("ORDER_PLACED");
    expect(session.orderId).toMatch(/^CR-/);

    const order = await Order.findOne({ orderId: session.orderId });
    expect(order).toMatchObject({ status: "PAID", totalAmount: 200, studentId: "25-ST-061", orderType: "Online" });
    expect(await OrderItem.countDocuments({ orderId: order.orderId })).toBe(1);
    expect(await Payment.findOne({ orderId: order.orderId })).toMatchObject({ status: "SUCCESS", method: "card", accountRef: "Safepay REF1" });
    expect(await Notification.countDocuments({ orderId: order.orderId, kind: "paid" })).toBe(1);
    expect(await stockOf()).toBe(3); // the held stock stays taken
  });

  test("the same webhook sent twice creates only ONE order", async () => {
    await seedSession();
    await hook(paidEvent());
    const second = await hook(paidEvent());

    expect(second.status).toBe(200);
    expect(await Order.countDocuments()).toBe(1);
    expect(await Payment.countDocuments()).toBe(1);
  });

  test("a wrong signature is refused and nothing happens", async () => {
    await seedSession();
    const res = await hook(paidEvent(), "0".repeat(128));
    expect(res.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
    expect((await CheckoutSession.findOne({ sessionId: SESSION_ID })).status).toBe("CREATED");
  });

  test("a missing signature is refused", async () => {
    await seedSession();
    const res = await request(app).post(`${base}/webhook`).send({ data: paidEvent() });
    expect(res.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
  });

  test("a signature made with another secret is refused", async () => {
    await seedSession();
    const data = paidEvent();
    const forged = crypto.createHmac("sha512", "attacker-secret").update(JSON.stringify(data)).digest("hex");
    expect((await hook(data, forged)).status).toBe(400);
  });

  test("other events are ignored with 200", async () => {
    await seedSession();
    const res = await request(app).post(`${base}/webhook`).send({ data: { type: "something:else" } });
    expect(res.status).toBe(200);
    expect(await Order.countDocuments()).toBe(0);
  });

  test("an unknown session is ignored with 200", async () => {
    const data = paidEvent({ metadata: { order_id: "UNKNOWN000000000" } });
    expect((await hook(data)).status).toBe(200);
    expect(await Order.countDocuments()).toBe(0);
  });

  test("a payment that is not PAID yet changes nothing", async () => {
    await seedSession();
    expect((await hook(paidEvent({ state: "PENDING" }))).status).toBe(200);
    expect((await CheckoutSession.findOne({ sessionId: SESSION_ID })).status).toBe("CREATED");
  });

  test("a tracker that does not match is refused", async () => {
    await seedSession();
    const res = await hook(paidEvent({ tracker: "someone_elses_tracker" }));
    expect(res.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
  });

  test("a wrong amount fails the session and gives the stock back", async () => {
    await seedSession();
    const res = await hook(paidEvent({ amount: 150 }));
    expect(res.status).toBe(200);

    const session = await CheckoutSession.findOne({ sessionId: SESSION_ID });
    expect(session).toMatchObject({ status: "FAILED", failReason: "AMOUNT_MISMATCH" });
    expect(await stockOf()).toBe(5);
    expect(await Order.countDocuments()).toBe(0);
  });

  test("a wrong currency fails the session too", async () => {
    await seedSession();
    await hook(paidEvent({ currency: "USD" }));
    expect((await CheckoutSession.findOne({ sessionId: SESSION_ID })).failReason).toBe("AMOUNT_MISMATCH");
  });

  test("a late payment (hold already ended) still gets its order when the stock is there", async () => {
    await seedSession({ status: "EXPIRED" }, 5); // the stock went back when the hold ended
    const res = await hook(paidEvent());
    expect(res.status).toBe(200);

    expect((await CheckoutSession.findOne({ sessionId: SESSION_ID })).status).toBe("ORDER_PLACED");
    expect(await Order.countDocuments()).toBe(1);
    expect(await stockOf()).toBe(3);
  });

  test("a late payment with no stock left is marked for a refund and makes no order", async () => {
    await seedSession({ status: "EXPIRED" }, 0);
    const res = await hook(paidEvent());
    expect(res.status).toBe(200);

    expect(await CheckoutSession.findOne({ sessionId: SESSION_ID })).toMatchObject({
      status: "FAILED",
      failReason: "OUT_OF_STOCK_AFTER_PAYMENT",
    });
    expect(await Order.countDocuments()).toBe(0);
  });
});

describe("5-minute hold timer: expireHolds()", () => {
  test("an old hold ends and its stock goes back, once", async () => {
    await seedSession({ expiresAt: new Date(Date.now() - 1000) });

    await expireHolds();
    expect((await CheckoutSession.findOne({ sessionId: SESSION_ID })).status).toBe("EXPIRED");
    expect(await stockOf()).toBe(5);

    await expireHolds(); // running again must not give the stock back twice
    expect(await stockOf()).toBe(5);
  });

  test("a hold that is still running is left alone", async () => {
    await seedSession();
    await expireHolds();
    expect((await CheckoutSession.findOne({ sessionId: SESSION_ID })).status).toBe("CREATED");
    expect(await stockOf()).toBe(3);
  });
});

describe("POST /payments/checkout", () => {
  const items = [{ itemId: "CR-001", quantity: 2 }];

  test("only students can pay", async () => {
    const { auth } = await f.asStaff();
    expect((await request(app).post(`${base}/checkout`).set(auth).send({ items })).status).toBe(403);
  });

  test("an empty cart answers 400", async () => {
    const { auth } = await f.asStudent();
    const res = await request(app).post(`${base}/checkout`).set(auth).send({ items: [] });
    expect(res.status).toBe(400);
  });

  test("a return address that is not an app address is refused", async () => {
    const { auth } = await f.asStudent();
    const res = await request(app).post(`${base}/checkout`).set(auth).send({ items, returnUrl: "javascript:alert(1)" });
    expect(res.status).toBe(400);
  });

  test("an unknown item answers 404 and an empty shelf answers 409", async () => {
    const { auth } = await f.asStudent();
    expect((await request(app).post(`${base}/checkout`).set(auth).send({ items })).status).toBe(404);

    await f.createMenuItem({ stockQty: 1 });
    const res = await request(app).post(`${base}/checkout`).set(auth).send({ items });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("OUT_OF_STOCK");
    expect(await CheckoutSession.countDocuments()).toBe(0);
  });

  test("without SERVER_PUBLIC_URL the server answers 500", async () => {
    const saved = process.env.SERVER_PUBLIC_URL;
    delete process.env.SERVER_PUBLIC_URL;
    try {
      const { auth } = await f.asStudent();
      await f.createMenuItem();
      const res = await request(app).post(`${base}/checkout`).set(auth).send({ items });
      expect(res.status).toBe(500);
    } finally {
      process.env.SERVER_PUBLIC_URL = saved;
    }
  });

  // The test has no Safepay account, so the gateway call fails. What matters: the held stock goes back.
  test("when Safepay cannot be reached the answer is 502 and the stock goes back", async () => {
    const { auth } = await f.asStudent();
    await f.createMenuItem({ stockQty: 10 });

    const res = await request(app).post(`${base}/checkout`).set(auth).send({ items });
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("PAYMENT_GATEWAY_ERROR");
    expect(await stockOf()).toBe(10);

    const session = await CheckoutSession.findOne({});
    expect(session).toMatchObject({ status: "FAILED", failReason: "GATEWAY_ERROR" });
  });
});

describe("GET /payments/:sessionId", () => {
  test("the owner can see the status of the payment", async () => {
    await seedSession();
    const { auth } = await f.asStudent();
    const res = await request(app).get(`${base}/abcd1234abcd1234`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "CREATED", total: 200 });
  });

  test("another student gets 404 and an unknown session gets 404", async () => {
    await seedSession();
    const other = await f.asStudent({ studentId: "25-ST-999", email: "other@example.com" });
    expect((await request(app).get(`${base}/${SESSION_ID}`).set(other.auth)).status).toBe(404);
    expect((await request(app).get(`${base}/NOSUCHSESSION0000`).set(other.auth)).status).toBe(404);
  });

  test("the order number shows up once the order is placed", async () => {
    await seedSession();
    await hook(paidEvent());
    const { auth } = await f.asStudent();
    const res = await request(app).get(`${base}/${SESSION_ID}`).set(auth);
    expect(res.body.data.status).toBe("ORDER_PLACED");
    expect(res.body.data.orderId).toMatch(/^CR-/);
  });
});
