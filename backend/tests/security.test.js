// Week 10 security: helmet headers, NoSQL-injection sanitizer and rate limits.
const request = require("supertest");
const { buildApp } = require("./helpers/app");
const db = require("./helpers/db");
const f = require("./helpers/factory");
const { clean } = require("../middleware/security");

const app = buildApp({ security: true });
beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const base = "/api/v1/auth";

describe("sanitizer: clean()", () => {
  test("removes keys that start with $ or contain a dot", () => {
    const result = clean({ a: { $gt: 1, b: 2 }, "x.y": 1, list: [{ $ne: 1, k: 1 }] });
    expect(result).toEqual({ a: { b: 2 }, list: [{ k: 1 }] });
  });

  test("removes the keys used for prototype pollution", () => {
    const evil = JSON.parse('{"__proto__": {"admin": true}, "constructor": 1, "prototype": 2, "ok": 3}');
    const result = clean(evil);
    expect(result).toEqual({ ok: 3 });
    expect({}.admin).toBeUndefined();
  });

  test("keeps normal values as they are", () => {
    expect(clean({ name: "Ayesha", qty: 2, flag: true, none: null })).toEqual({ name: "Ayesha", qty: 2, flag: true, none: null });
  });
});

describe("helmet headers", () => {
  test("security headers are sent and the server does not say it is Express", async () => {
    const res = await request(app).get(`${base}/me`); // 401, but the headers are still there
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["strict-transport-security"]).toBeDefined();
    expect(res.headers["x-frame-options"]).toBeDefined();
    expect(res.headers["referrer-policy"]).toBeDefined();
    expect(res.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("NoSQL injection", () => {
  test("login with { $ne: '' } as the password does not get in", async () => {
    await f.createStudent();
    const res = await request(app).post(`${base}/login`).send({ id: "25-ST-061", password: { $ne: "" } });
    expect(res.status).toBe(400);
    expect(res.body.data).toBeUndefined();
  });

  test("login with { $ne: '' } as the ID does not get in", async () => {
    await f.createStudent();
    const res = await request(app).post(`${base}/login`).send({ id: { $ne: "" }, password: f.PASSWORD });
    expect(res.status).toBe(400);
  });

  test("signup with an operator instead of the Student ID is refused", async () => {
    const res = await request(app)
      .post(`${base}/register/student`)
      .send({ name: "Ayesha Khan", studentId: { $ne: "" }, email: "a@example.com", contact: "03001234567", password: "Passw0rd1" });
    expect(res.status).toBe(400);
  });

  test("a $ key in the query string does not break the menu", async () => {
    const { auth } = await f.asStudent();
    const res = await request(app).get("/api/v1/menu?$where=1").set(auth);
    expect(res.status).toBe(200);
  });
});

describe("payment webhook is left alone", () => {
  test("it is neither sanitized nor rate limited (Safepay signs the exact data it sends)", async () => {
    const res = await request(app).post("/api/v1/payments/webhook").send({ data: { type: "other", "a.b": 1 } });
    expect(res.status).toBe(200);
  });
});

describe("rate limits", () => {
  // The server trusts one proxy (like on Render), so X-Forwarded-For decides who the client is.
  // Every test uses its own address, so the counters of the tests do not mix.
  const from = (ip) => ({ "X-Forwarded-For": ip });

  test("successful logins are not counted, wrong ones are: the 11th wrong login gets 429", async () => {
    await f.createStudent();

    for (let i = 0; i < 12; i++) {
      const ok = await request(app).post(`${base}/login`).set(from("203.0.113.10")).send({ id: "25-ST-061", password: f.PASSWORD });
      expect(ok.status).toBe(200);
    }

    for (let i = 0; i < 10; i++) {
      const bad = await request(app).post(`${base}/login`).set(from("203.0.113.10")).send({ id: "25-ST-061", password: "Wrong1234" });
      expect(bad.status).toBe(401);
    }

    const blocked = await request(app).post(`${base}/login`).set(from("203.0.113.10")).send({ id: "25-ST-061", password: "Wrong1234" });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("TOO_MANY_REQUESTS");
    expect(blocked.headers["ratelimit-limit"]).toBeDefined();

    // Another student on another network is not affected
    const other = await request(app).post(`${base}/login`).set(from("203.0.113.99")).send({ id: "25-ST-061", password: f.PASSWORD });
    expect(other.status).toBe(200);
  });

  test("forgot-password allows 5 requests, the 6th gets 429", async () => {
    for (let i = 0; i < 5; i++) {
      const res = await request(app).post(`${base}/forgot-password`).set(from("203.0.113.11")).send({ id: "25-ST-999" });
      expect(res.status).toBe(200);
    }
    const blocked = await request(app).post(`${base}/forgot-password`).set(from("203.0.113.11")).send({ id: "25-ST-999" });
    expect(blocked.status).toBe(429);
  });

  test("wrong OTP codes are limited too (10 tries)", async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request(app).post(`${base}/verify-otp`).set(from("203.0.113.12")).send({ id: "25-ST-061", otp: "000000" });
      expect(res.status).toBe(400);
    }
    const blocked = await request(app).post(`${base}/verify-otp`).set(from("203.0.113.12")).send({ id: "25-ST-061", otp: "000000" });
    expect(blocked.status).toBe(429);
  });
});
