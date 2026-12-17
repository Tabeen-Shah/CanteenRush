// A student edits the profile and changes the password.
const request = require("supertest");
const { buildApp } = require("./helpers/app");
const db = require("./helpers/db");
const f = require("./helpers/factory");
const Student = require("../models/Student");

const app = buildApp();
beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const base = "/api/v1/auth";

describe("PATCH /auth/me", () => {
  test("changes the name and the contact", async () => {
    const { auth } = await f.asStudent();
    const res = await request(app).patch(`${base}/me`).set(auth).send({ name: "Sara Malik", contact: "03111234567" });

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ name: "Sara Malik", contact: "03111234567", role: "student" });

    const saved = await Student.findOne({ studentId: "25-ST-061" });
    expect(saved.name).toBe("Sara Malik");
  });

  test("a wrong contact number answers 400", async () => {
    const { auth } = await f.asStudent();
    const res = await request(app).patch(`${base}/me`).set(auth).send({ name: "Sara Malik", contact: "123" });
    expect(res.status).toBe(400);
  });

  test("staff cannot use the student profile route", async () => {
    const { auth } = await f.asStaff();
    const res = await request(app).patch(`${base}/me`).set(auth).send({ name: "Sara Malik", contact: "03111234567" });
    expect(res.status).toBe(403);
  });
});

describe("POST /auth/change-password", () => {
  const change = (auth, body) => request(app).post(`${base}/change-password`).set(auth).send(body);

  test("changes the password when the old one is right", async () => {
    const { auth } = await f.asStudent();
    const res = await change(auth, { oldPassword: f.PASSWORD, newPassword: "Newpass123" });
    expect(res.status).toBe(200);

    expect((await request(app).post(`${base}/login`).send({ id: "25-ST-061", password: "Newpass123" })).status).toBe(200);
  });

  test("a wrong old password answers 400 WRONG_PASSWORD", async () => {
    const { auth } = await f.asStudent();
    const res = await change(auth, { oldPassword: "Wrong1234", newPassword: "Newpass123" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("WRONG_PASSWORD");
  });

  test("the new password must be different", async () => {
    const { auth } = await f.asStudent();
    const res = await change(auth, { oldPassword: f.PASSWORD, newPassword: f.PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("SAME_PASSWORD");
  });

  test("a weak new password is refused", async () => {
    const { auth } = await f.asStudent();
    const res = await change(auth, { oldPassword: f.PASSWORD, newPassword: "abc" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
