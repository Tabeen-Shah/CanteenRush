// Admin screens, student notifications and the deals (promos) of the Home slider.
const request = require("supertest");
const { buildApp } = require("./helpers/app");
const db = require("./helpers/db");
const f = require("./helpers/factory");
const Order = require("../models/Order");
const Notification = require("../models/Notification");

const app = buildApp();
beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const ymd = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

describe("admin: staff summary", () => {
  test("shows the sales of every staff member and the orders nobody has confirmed yet", async () => {
    const { auth } = await f.asAdmin();
    await f.createStaff();
    await f.createStaff({ staffId: "STF-100", idCardNumber: "1111111111111", email: "two@example.com" });
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "COLLECTED", orderType: "Walk-in", staffId: "STF-482", totalAmount: 150 });
    await f.seedOrder({ orderId: "CR-BBBBBB", status: "PAID", totalAmount: 200 }); // not confirmed by anybody

    const res = await request(app).get("/api/v1/admin/staff-summary").set(auth);
    expect(res.status).toBe(200);

    const byId = Object.fromEntries(res.body.data.staff.map((s) => [s.staffId, s]));
    expect(byId["STF-482"]).toMatchObject({ todayOrders: 1, todayRevenue: 150, weekOrders: 1, weekRevenue: 150 });
    expect(byId["STF-100"]).toMatchObject({ todayOrders: 0, weekRevenue: 0 });
    expect(res.body.data.unassigned).toMatchObject({ weekOrders: 1, weekRevenue: 200 });
  });

  test("staff and students are not allowed", async () => {
    const staff = await f.asStaff();
    const student = await f.asStudent();
    expect((await request(app).get("/api/v1/admin/staff-summary").set(staff.auth)).status).toBe(403);
    expect((await request(app).get("/api/v1/admin/orders").set(student.auth)).status).toBe(403);
  });
});

describe("admin: all orders", () => {
  const list = (auth, query = "") => request(app).get(`/api/v1/admin/orders${query}`).set(auth);

  async function seedThree() {
    await f.seedOrder({ orderId: "CR-AAAAAA", status: "PAID", studentId: "25-ST-061", totalAmount: 200 });
    await f.seedOrder({ orderId: "CR-BBBBBB", status: "COLLECTED", studentId: "25-ST-062", staffId: "STF-482", totalAmount: 300 });
    await f.seedOrder({ orderId: "CR-CCCCCC", status: "CANCELLED", studentId: "25-ST-063", totalAmount: 999 });
    await Order.updateOne({ orderId: "CR-CCCCCC" }, { hiddenByStudent: true });
  }

  test("the admin sees every order (also hidden ones) and the revenue counts only sales", async () => {
    const { auth } = await f.asAdmin();
    await seedThree();

    const res = await list(auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ total: 3, page: 1, pages: 1, revenue: 500, saleCount: 2 });
    expect(res.body.data.orders[0].items.length).toBeGreaterThan(0);
  });

  test("filters by status, staff ID and student ID", async () => {
    const { auth } = await f.asAdmin();
    await seedThree();

    expect((await list(auth, "?status=COLLECTED")).body.data.total).toBe(1);
    expect((await list(auth, "?staffId=stf-482")).body.data.total).toBe(1);
    expect((await list(auth, "?studentId=062")).body.data.total).toBe(1);
  });

  test("filters by date", async () => {
    const { auth } = await f.asAdmin();
    await seedThree();
    const today = new Date();
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);

    expect((await list(auth, `?from=${ymd(today)}&to=${ymd(today)}`)).body.data.total).toBe(3);
    expect((await list(auth, `?to=${ymd(yesterday)}`)).body.data.total).toBe(0);
  });

  test("a second page is empty when there are few orders", async () => {
    const { auth } = await f.asAdmin();
    await seedThree();
    const res = await list(auth, "?page=2");
    expect(res.body.data.orders).toEqual([]);
    expect(res.body.data.page).toBe(2);
  });

  test("a wrong status, a bad date format or a date that does not exist answers 400", async () => {
    const { auth } = await f.asAdmin();
    expect((await list(auth, "?status=NOPE")).status).toBe(400);
    expect((await list(auth, "?from=yesterday")).status).toBe(400);
    const missing = await list(auth, "?from=2026-13-45");
    expect(missing.status).toBe(400);
    expect(missing.body.error.message).toMatch(/does not exist/);
  });
});

describe("student notifications", () => {
  const seedNotifications = async () => {
    await Notification.create({ orderId: "CR-AAAAAA", studentId: "25-ST-061", kind: "paid", message: "Paid.", sentAt: new Date(Date.now() - 60000) });
    await Notification.create({ orderId: "CR-AAAAAA", studentId: "25-ST-061", kind: "confirmed", message: "Confirmed." });
    await Notification.create({ orderId: "CR-BBBBBB", studentId: "25-ST-999", kind: "paid", message: "Not mine." });
  };

  test("a student sees only his own notifications, newest first, all unread", async () => {
    const { auth } = await f.asStudent();
    await seedNotifications();

    const res = await request(app).get("/api/v1/notifications").set(auth);
    expect(res.status).toBe(200);
    const list = res.body.data.notifications;
    expect(list.map((n) => n.kind)).toEqual(["confirmed", "paid"]);
    expect(list.every((n) => n.read === false)).toBe(true);
  });

  test("marks some notifications as read, then all", async () => {
    const { auth } = await f.asStudent();
    await seedNotifications();
    const [first] = (await request(app).get("/api/v1/notifications").set(auth)).body.data.notifications;

    await request(app).post("/api/v1/notifications/read").set(auth).send({ ids: [first.id, "not-an-id"] });
    let list = (await request(app).get("/api/v1/notifications").set(auth)).body.data.notifications;
    expect(list.filter((n) => n.read)).toHaveLength(1);

    await request(app).post("/api/v1/notifications/read").set(auth).send({ all: true });
    list = (await request(app).get("/api/v1/notifications").set(auth)).body.data.notifications;
    expect(list.every((n) => n.read)).toBe(true);
    expect((await Notification.findOne({ studentId: "25-ST-999" })).isRead).toBe(false); // somebody else's stays unread
  });

  test("a bad request answers 400 and staff are refused", async () => {
    const student = await f.asStudent();
    const staff = await f.asStaff();
    expect((await request(app).post("/api/v1/notifications/read").set(student.auth).send({ ids: "x" })).status).toBe(400);
    expect((await request(app).get("/api/v1/notifications").set(staff.auth)).status).toBe(403);
    expect((await request(app).post("/api/v1/notifications/read").set(staff.auth).send({ all: true })).status).toBe(403);
  });
});

describe("deals (promos) of the Home slider", () => {
  const base = "/api/v1/promos";

  test("staff add a deal; empty or too long text is refused", async () => {
    const { auth } = await f.asStaff();
    const ok = await request(app).post(base).set(auth).send({ title: "Lunch deal", subtitle: "20% off" });
    expect(ok.status).toBe(201);
    expect(ok.body.data.promo).toMatchObject({ title: "Lunch deal", isActive: true });

    expect((await request(app).post(base).set(auth).send({})).status).toBe(400);
    expect((await request(app).post(base).set(auth).send({ title: "x".repeat(41) })).status).toBe(400);
  });

  test("a student cannot add a deal", async () => {
    const { auth } = await f.asStudent();
    expect((await request(app).post(base).set(auth).send({ title: "Mine" })).status).toBe(403);
  });

  test("students see only active deals, staff can ask for all of them", async () => {
    const staff = await f.asStaff();
    const student = await f.asStudent();
    const made = await request(app).post(base).set(staff.auth).send({ title: "Old deal" });
    await request(app).post(base).set(staff.auth).send({ title: "New deal" });
    await request(app).patch(`${base}/${made.body.data.promo._id}/active`).set(staff.auth).send({ isActive: false });

    expect((await request(app).get(base).set(student.auth)).body.data.promos).toHaveLength(1);
    expect((await request(app).get(base).set(staff.auth)).body.data.promos).toHaveLength(1);
    expect((await request(app).get(`${base}?all=true`).set(staff.auth)).body.data.promos).toHaveLength(2);
  });

  test("edits a deal, and a deal cannot end up with no title and no photo", async () => {
    const { auth } = await f.asStaff();
    const made = await request(app).post(base).set(auth).send({ title: "Lunch deal" });
    const id = made.body.data.promo._id;

    const edited = await request(app).post(`${base}/${id}`).set(auth).send({ title: "Dinner deal", subtitle: "Tonight" });
    expect(edited.status).toBe(200);
    expect(edited.body.data.promo).toMatchObject({ title: "Dinner deal", subtitle: "Tonight" });

    expect((await request(app).post(`${base}/${id}`).set(auth).send({ title: "" })).status).toBe(400);
    expect((await request(app).post(`${base}/not-an-id`).set(auth).send({ title: "x" })).status).toBe(404);
  });

  test("switch on/off needs a true/false value; delete works once", async () => {
    const { auth } = await f.asStaff();
    const made = await request(app).post(base).set(auth).send({ title: "Lunch deal" });
    const id = made.body.data.promo._id;

    expect((await request(app).patch(`${base}/${id}/active`).set(auth).send({ isActive: "no" })).status).toBe(400);
    expect((await request(app).delete(`${base}/${id}`).set(auth)).status).toBe(200);
    expect((await request(app).delete(`${base}/${id}`).set(auth)).status).toBe(404);
  });
});
