// Orders: student history, staff queue and status steps, cancel, walk-in billing, weekly report.
const request = require("supertest");
const { buildApp } = require("./helpers/app");
const db = require("./helpers/db");
const f = require("./helpers/factory");
const MenuItem = require("../models/MenuItem");
const Order = require("../models/Order");
const OrderItem = require("../models/OrderItem");
const Payment = require("../models/Payment");
const Notification = require("../models/Notification");

const app = buildApp();
beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const base = "/api/v1/orders";
const stockOf = async (itemId) => (await MenuItem.findOne({ itemId })).stockQty;
const minutesAgo = (n) => new Date(Date.now() - n * 60 * 1000);

describe("student: order history", () => {
  test("a student sees only his own orders, with the items and the payment", async () => {
    const { auth } = await f.asStudent();
    await f.seedOrder({ orderId: "CR-AAAAAA" });
    await f.seedOrder({ orderId: "CR-BBBBBB", studentId: "25-ST-999" });

    const res = await request(app).get(`${base}/my`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data.orders).toHaveLength(1);

    const order = res.body.data.orders[0];
    expect(order.orderId).toBe("CR-AAAAAA");
    expect(order.items).toEqual([{ itemId: "CR-001", itemName: "Zinger Burger", quantity: 2, unitPrice: 100 }]);
    expect(order.payment).toMatchObject({ method: "card", accountRef: "card ****1111" });
    expect(order.studentId).toBeUndefined(); // staff-only fields are not shown to students
  });

  test("one order: the owner sees it, another student gets 404", async () => {
    const owner = await f.asStudent();
    const other = await f.asStudent({ studentId: "25-ST-999", email: "other@example.com" });
    await f.seedOrder({ orderId: "CR-AAAAAA" });

    expect((await request(app).get(`${base}/cr-aaaaaa`).set(owner.auth)).status).toBe(200);
    const stranger = await request(app).get(`${base}/CR-AAAAAA`).set(other.auth);
    expect(stranger.status).toBe(404);
    expect(stranger.body.error.code).toBe("ORDER_NOT_FOUND");
  });

  test("only finished orders can be hidden, and they disappear from the history", async () => {
    const { auth } = await f.asStudent();
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "COLLECTED" });
    await f.seedOrder({ orderId: "CR-BBBBBB", status: "PAID" });
    await Notification.create({ orderId: "CR-AAAAAA", studentId: "25-ST-061", kind: "paid", message: "Paid." });

    const res = await request(app).post(`${base}/hide`).set(auth).send({ orderIds: ["cr-aaaaaa", "CR-BBBBBB"] });
    expect(res.status).toBe(200);
    expect(res.body.data.hiddenIds).toEqual(["CR-AAAAAA"]);
    expect(res.body.data.skippedCount).toBe(1);

    const history = await request(app).get(`${base}/my`).set(auth);
    expect(history.body.data.orders.map((o) => o.orderId)).toEqual(["CR-BBBBBB"]);
    expect((await Notification.findOne({ orderId: "CR-AAAAAA" })).hiddenByStudent).toBe(true);
    expect(await Order.countDocuments({ orderId: "CR-AAAAAA" })).toBe(1); // still in the database
  });

  test("hiding with an empty list answers 400", async () => {
    const { auth } = await f.asStudent();
    expect((await request(app).post(`${base}/hide`).set(auth).send({ orderIds: [] })).status).toBe(400);
  });
});

describe("staff: the queue and the status steps", () => {
  test("the queue shows PAID, CONFIRMED and READY orders, oldest first, with staff-only fields", async () => {
    const { auth } = await f.asStaff();
    await f.seedOrder({ orderId: "CR-CCCCCC", status: "READY", orderDate: minutesAgo(1) });
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "PAID", orderDate: minutesAgo(3) });
    await f.seedOrder({ orderId: "CR-BBBBBB", status: "CONFIRMED", orderDate: minutesAgo(2) });
    await f.seedOrder({ orderId: "CR-DDDDDD", status: "COLLECTED" });
    await f.seedOrder({ orderId: "CR-EEEEEE", status: "CANCELLED" });

    const res = await request(app).get(`${base}/queue`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data.orders.map((o) => o.orderId)).toEqual(["CR-AAAAAA", "CR-BBBBBB", "CR-CCCCCC"]);
    expect(res.body.data.orders[0].studentId).toBe("25-ST-061");
  });

  test("a student cannot open the queue", async () => {
    const { auth } = await f.asStudent();
    expect((await request(app).get(`${base}/queue`).set(auth)).status).toBe(403);
  });

  test("confirm, ready and collected move the order forward and tell the student", async () => {
    const { auth } = await f.asStaff();
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "PAID" });

    const confirmed = await request(app).post(`${base}/cr-aaaaaa/confirm`).set(auth).send({ etaMinutes: 10 });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.order).toMatchObject({ status: "CONFIRMED", etaMinutes: 10, staffId: "STF-482" });

    const ready = await request(app).post(`${base}/CR-AAAAAA/ready`).set(auth);
    expect(ready.body.data.order.status).toBe("READY");

    const collected = await request(app).post(`${base}/CR-AAAAAA/collected`).set(auth);
    expect(collected.body.data.order.status).toBe("COLLECTED");
    expect(collected.body.data.order.collectedAt).toBeTruthy();

    const kinds = (await Notification.find({ orderId: "CR-AAAAAA" })).map((n) => n.kind).sort();
    expect(kinds).toEqual(["confirmed", "ready"]);
  });

  test("pressing confirm twice: the second one answers 409 ALREADY_HANDLED", async () => {
    const { auth } = await f.asStaff();
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "PAID" });
    await request(app).post(`${base}/CR-AAAAAA/confirm`).set(auth).send({ etaMinutes: 10 });

    const again = await request(app).post(`${base}/CR-AAAAAA/confirm`).set(auth).send({ etaMinutes: 10 });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("ALREADY_HANDLED");
    expect(again.body.error.message).toMatch(/already confirmed/);
  });

  test("a step cannot be skipped (READY needs CONFIRMED first)", async () => {
    const { auth } = await f.asStaff();
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "PAID" });
    const res = await request(app).post(`${base}/CR-AAAAAA/ready`).set(auth);
    expect(res.status).toBe(409);
  });

  test("a bad waiting time or an unknown order is refused", async () => {
    const { auth } = await f.asStaff();
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "PAID" });
    expect((await request(app).post(`${base}/CR-AAAAAA/confirm`).set(auth).send({ etaMinutes: 500 })).status).toBe(400);
    expect((await request(app).post(`${base}/CR-AAAAAA/confirm`).set(auth).send({})).status).toBe(400);
    const unknown = await request(app).post(`${base}/CR-ZZZZZZ/confirm`).set(auth).send({ etaMinutes: 10 });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("ORDER_NOT_FOUND");
  });

  test("a student cannot confirm an order", async () => {
    const { auth } = await f.asStudent();
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "PAID" });
    expect((await request(app).post(`${base}/CR-AAAAAA/confirm`).set(auth).send({ etaMinutes: 10 })).status).toBe(403);
  });
});

describe("staff: cancel an order", () => {
  test("cancelling gives the stock back and notifies the student", async () => {
    const { auth } = await f.asStaff();
    await f.createMenuItem({ stockQty: 5 });
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "PAID" }); // 2 burgers

    const res = await request(app).post(`${base}/CR-AAAAAA/cancel`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data.order.status).toBe("CANCELLED");
    expect(await stockOf("CR-001")).toBe(7);
    expect(await Notification.countDocuments({ kind: "cancelled" })).toBe(1);
  });

  test("the stock goes back only once, even if cancel is pressed twice", async () => {
    const { auth } = await f.asStaff();
    await f.createMenuItem({ stockQty: 5 });
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "PAID" });

    await request(app).post(`${base}/CR-AAAAAA/cancel`).set(auth);
    const again = await request(app).post(`${base}/CR-AAAAAA/cancel`).set(auth);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("CANNOT_CANCEL");
    expect(await stockOf("CR-001")).toBe(7);
  });

  test("a finished order, a walk-in bill or an unknown order cannot be cancelled", async () => {
    const { auth } = await f.asStaff();
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "COLLECTED" });
    await f.seedOrder({ orderId: "CR-BBBBBB", status: "PAID", orderType: "Walk-in" });

    expect((await request(app).post(`${base}/CR-AAAAAA/cancel`).set(auth)).status).toBe(409);
    expect((await request(app).post(`${base}/CR-BBBBBB/cancel`).set(auth)).status).toBe(409);
    expect((await request(app).post(`${base}/CR-ZZZZZZ/cancel`).set(auth)).status).toBe(404);
  });
});

describe("staff: walk-in bill (cash)", () => {
  const bill = [
    { itemId: "cr-001", quantity: 2 },
    { itemId: "CR-002", quantity: 1 },
  ];

  const seedItems = async () => {
    await f.createMenuItem();
    await f.createMenuItem({ itemId: "CR-002", name: "Fries", price: 50 });
  };

  test("saves a finished cash order and reduces the stock", async () => {
    await seedItems();
    const { auth } = await f.asStaff();
    const res = await request(app).post(`${base}/walk-in`).set(auth).send({ items: bill });

    expect(res.status).toBe(201);
    expect(res.body.data.order.totalAmount).toBe(250);

    const order = await Order.findOne({ orderId: res.body.data.order.orderId });
    expect(order).toMatchObject({ orderType: "Walk-in", status: "COLLECTED", staffId: "STF-482", studentId: null });
    expect((await Payment.findOne({ orderId: order.orderId })).method).toBe("cash");
    expect(await OrderItem.countDocuments({ orderId: order.orderId })).toBe(2);
    expect(await stockOf("CR-001")).toBe(8);
    expect(await stockOf("CR-002")).toBe(9);
  });

  test("not enough stock answers 409 and changes nothing", async () => {
    await f.createMenuItem({ stockQty: 1 });
    const { auth } = await f.asStaff();
    const res = await request(app).post(`${base}/walk-in`).set(auth).send({ items: [{ itemId: "CR-001", quantity: 5 }] });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe("Only 1 left of Zinger Burger.");
    expect(await stockOf("CR-001")).toBe(1);
  });

  test("a switched-off item cannot be sold", async () => {
    await f.createMenuItem({ isAvailable: false });
    const { auth } = await f.asStaff();
    const res = await request(app).post(`${base}/walk-in`).set(auth).send({ items: [{ itemId: "CR-001", quantity: 1 }] });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/not available/);
  });

  test("an unknown item answers 404 ITEM_NOT_FOUND", async () => {
    const { auth } = await f.asStaff();
    const res = await request(app).post(`${base}/walk-in`).set(auth).send({ items: [{ itemId: "CR-999", quantity: 1 }] });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("ITEM_NOT_FOUND");
  });

  test("if the second item fails, the stock of the first one is given back", async () => {
    await seedItems();
    const { auth } = await f.asStaff();
    const res = await request(app)
      .post(`${base}/walk-in`)
      .set(auth)
      .send({ items: [{ itemId: "CR-001", quantity: 2 }, { itemId: "CR-002", quantity: 99 }] });

    expect(res.status).toBe(409);
    expect(await stockOf("CR-001")).toBe(10);
    expect(await stockOf("CR-002")).toBe(10);
    expect(await Order.countDocuments()).toBe(0);
  });

  test("an empty bill answers 400 and a student cannot bill", async () => {
    const staff = await f.asStaff();
    const student = await f.asStudent();
    expect((await request(app).post(`${base}/walk-in`).set(staff.auth).send({ items: [] })).status).toBe(400);
    expect((await request(app).post(`${base}/walk-in`).set(student.auth).send({ items: bill })).status).toBe(403);
  });
});

describe("report of the last 7 days", () => {
  test("counts sales per day, splits online and walk-in, ignores cancelled and old orders", async () => {
    const { auth } = await f.asStaff();
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "PAID", totalAmount: 200 });
    await f.seedOrder({
      orderId: "CR-BBBBBB",
      status: "COLLECTED",
      orderType: "Walk-in",
      totalAmount: 150,
      items: [{ itemId: "CR-002", itemName: "Fries", quantity: 3, unitPrice: 50 }],
    });
    await f.seedOrder({ orderId: "CR-CCCCCC", status: "CANCELLED", totalAmount: 999 });
    await f.seedOrder({ orderId: "CR-DDDDDD", status: "COLLECTED", totalAmount: 500, orderDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) });

    const res = await request(app).get(`${base}/report`).set(auth);
    expect(res.status).toBe(200);

    const { days, totals, topItems } = res.body.data;
    expect(days).toHaveLength(7);
    expect(totals).toEqual({ orders: 2, revenue: 350, online: 1, walkIn: 1 });
    expect(days[6]).toMatchObject({ orders: 2, revenue: 350 }); // today is the last bucket
    expect(topItems.map((row) => [row.name, row.quantity])).toEqual([
      ["Fries", 3],
      ["Zinger Burger", 2],
    ]);
  });

  test("the admin can read it, a student cannot", async () => {
    const admin = await f.asAdmin();
    const student = await f.asStudent();
    expect((await request(app).get(`${base}/report`).set(admin.auth)).status).toBe(200);
    expect((await request(app).get(`${base}/report`).set(student.auth)).status).toBe(403);
  });
});