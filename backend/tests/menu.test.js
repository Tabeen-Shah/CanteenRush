// The menu: everybody reads it, only staff change it.
const request = require("supertest");
const { buildApp } = require("./helpers/app");
const db = require("./helpers/db");
const f = require("./helpers/factory");
const MenuItem = require("../models/MenuItem");

const app = buildApp();
beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const base = "/api/v1/menu";

async function seedMenu() {
  await f.createMenuItem();
  await f.createMenuItem({ itemId: "CR-002", name: "Fries", category: "Snacks", subCategory: "Sides", price: 50 });
  await f.createMenuItem({ itemId: "CR-003", name: "Gas Tea", category: "Drinks", subCategory: "Hot", price: 30, isAvailable: false });
}

describe("reading the menu", () => {
  test("a student sees only the available items", async () => {
    await seedMenu();
    const { auth } = await f.asStudent();
    const res = await request(app).get(base).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data.items.map((i) => i.itemId).sort()).toEqual(["CR-001", "CR-002"]);
  });

  test("staff see every item, also the hidden ones", async () => {
    await seedMenu();
    const { auth } = await f.asStaff();
    const res = await request(app).get(base).set(auth);
    expect(res.body.data.items).toHaveLength(3);
  });

  test("staff can still ask for available items only", async () => {
    await seedMenu();
    const { auth } = await f.asStaff();
    const res = await request(app).get(`${base}?available=true`).set(auth);
    expect(res.body.data.items).toHaveLength(2);
  });

  test("filters by category and by search text", async () => {
    await seedMenu();
    const { auth } = await f.asStudent();

    const byCategory = await request(app).get(`${base}?category=Snacks`).set(auth);
    expect(byCategory.body.data.items.map((i) => i.name)).toEqual(["Fries"]);

    const bySub = await request(app).get(`${base}?category=Fast%20Food&subCategory=Burgers`).set(auth);
    expect(bySub.body.data.items.map((i) => i.name)).toEqual(["Zinger Burger"]);

    const bySearch = await request(app).get(`${base}?search=zing`).set(auth);
    expect(bySearch.body.data.items.map((i) => i.name)).toEqual(["Zinger Burger"]);
  });

  test("special characters in the search text do not crash the server", async () => {
    await seedMenu();
    const { auth } = await f.asStudent();
    const res = await request(app).get(`${base}?search=(`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data.items).toEqual([]);
  });

  test("one item: found, hidden from students, or missing", async () => {
    await seedMenu();
    const student = await f.asStudent();
    const staff = await f.asStaff();

    expect((await request(app).get(`${base}/cr-001`).set(student.auth)).status).toBe(200);
    expect((await request(app).get(`${base}/CR-003`).set(student.auth)).status).toBe(404);
    expect((await request(app).get(`${base}/CR-003`).set(staff.auth)).status).toBe(200);
    expect((await request(app).get(`${base}/CR-999`).set(student.auth)).status).toBe(404);
  });

  test("the menu needs a login", async () => {
    expect((await request(app).get(base)).status).toBe(401);
  });
});

describe("staff manage the menu", () => {
  const burger = { name: "Chicken Burger", category: "Fast Food", subCategory: "Burgers", price: 250, stockQty: 20 };

  test("adds an item and numbers it CR-001, CR-002 ...", async () => {
    const { auth } = await f.asStaff();
    const first = await request(app).post(base).set(auth).send(burger);
    const second = await request(app).post(base).set(auth).send({ ...burger, name: "Beef Burger" });

    expect(first.status).toBe(201);
    expect(first.body.data.item.itemId).toBe("CR-001");
    expect(second.body.data.item.itemId).toBe("CR-002");
  });

  test("a student cannot add an item", async () => {
    const { auth } = await f.asStudent();
    expect((await request(app).post(base).set(auth).send(burger)).status).toBe(403);
  });

  test("a bad price or a missing name answers 400", async () => {
    const { auth } = await f.asStaff();
    expect((await request(app).post(base).set(auth).send({ ...burger, price: 0 })).status).toBe(400);
    expect((await request(app).post(base).set(auth).send({ category: "Fast Food" })).status).toBe(400);
  });

  test("the same name twice answers 409", async () => {
    const { auth } = await f.asStaff();
    await request(app).post(base).set(auth).send(burger);
    const again = await request(app).post(base).set(auth).send(burger);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("DUPLICATE");
  });

  test("edits an item (only the sent fields change)", async () => {
    const { auth } = await f.asStaff();
    await f.createMenuItem();
    const res = await request(app).put(`${base}/cr-001`).set(auth).send({ price: 180 });
    expect(res.status).toBe(200);
    expect(res.body.data.item.price).toBe(180);
    expect(res.body.data.item.name).toBe("Zinger Burger");
  });

  test("editing with nothing, a missing item or a taken name is refused", async () => {
    const { auth } = await f.asStaff();
    await f.createMenuItem();
    await f.createMenuItem({ itemId: "CR-002", name: "Fries" });

    expect((await request(app).put(`${base}/CR-001`).set(auth).send({})).status).toBe(400);
    expect((await request(app).put(`${base}/CR-999`).set(auth).send({ price: 10 })).status).toBe(404);
    expect((await request(app).put(`${base}/CR-001`).set(auth).send({ name: "Fries" })).status).toBe(409);
  });

  test("sets the stock", async () => {
    const { auth } = await f.asStaff();
    await f.createMenuItem();
    const res = await request(app).patch(`${base}/CR-001/stock`).set(auth).send({ stockQty: 42 });
    expect(res.status).toBe(200);
    expect((await MenuItem.findOne({ itemId: "CR-001" })).stockQty).toBe(42);

    expect((await request(app).patch(`${base}/CR-001/stock`).set(auth).send({ stockQty: -1 })).status).toBe(400);
    expect((await request(app).patch(`${base}/CR-999/stock`).set(auth).send({ stockQty: 5 })).status).toBe(404);
  });

  test("switches an item off and on", async () => {
    const { auth } = await f.asStaff();
    await f.createMenuItem();
    const off = await request(app).patch(`${base}/CR-001/availability`).set(auth).send({ isAvailable: false });
    expect(off.body.data.item.isAvailable).toBe(false);

    expect((await request(app).patch(`${base}/CR-001/availability`).set(auth).send({ isAvailable: "no" })).status).toBe(400);
    expect((await request(app).patch(`${base}/CR-999/availability`).set(auth).send({ isAvailable: true })).status).toBe(404);
  });

  test("deletes an item", async () => {
    const { auth } = await f.asStaff();
    await f.createMenuItem();
    expect((await request(app).delete(`${base}/CR-001`).set(auth)).status).toBe(200);
    expect(await MenuItem.countDocuments()).toBe(0);
    expect((await request(app).delete(`${base}/CR-001`).set(auth)).status).toBe(404);
  });
});
