// Signup, login, "who am I" and the Admin's staff management.
const request = require("supertest");
const jwt = require("jsonwebtoken");
const { buildApp } = require("./helpers/app");
const db = require("./helpers/db");
const f = require("./helpers/factory");
const Student = require("../models/Student");
const Staff = require("../models/Staff");

const app = buildApp();
beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);

const base = "/api/v1/auth";

const newStudent = {
  name: "Ayesha Khan",
  studentId: "25-ST-070",
  email: "Ayesha@Example.com",
  contact: "03001234567",
  password: "Passw0rd1",
};

const newStaff = {
  staffId: "STF-482",
  name: "Bilal Ahmed",
  idCardNumber: "12345-6789012-3",
  contact: "03001234567",
  email: "bilal@example.com",
  address: "House 5, Street 2, Lahore",
  password: "Staff1234",
};

describe("POST /auth/register/student", () => {
  test("creates the student and stores only a hash of the password", async () => {
    const res = await request(app).post(`${base}/register/student`).send(newStudent);

    expect(res.status).toBe(201);
    expect(res.body.data.user).toEqual({ studentId: "25-ST-070", name: "Ayesha Khan", email: "ayesha@example.com" });

    const saved = await Student.findOne({ studentId: "25-ST-070" }).select("+password");
    expect(saved.password).not.toBe(newStudent.password);
    expect(saved.password.startsWith("$2")).toBe(true); // a bcrypt hash
  });

  test("rejects missing fields with a list of problems", async () => {
    const res = await request(app).post(`${base}/register/student`).send({ name: "Ayesha Khan" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  test("rejects a weak password", async () => {
    const res = await request(app).post(`${base}/register/student`).send({ ...newStudent, password: "abc" });
    expect(res.status).toBe(400);
    expect(res.body.error.details.some((d) => d.field === "password")).toBe(true);
  });

  test("answers 409 when the Student ID is already registered", async () => {
    await f.createStudent({ studentId: "25-ST-070" });
    const res = await request(app).post(`${base}/register/student`).send(newStudent);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("DUPLICATE");
    expect(res.body.error.details[0].field).toBe("studentId");
  });

  test("answers 409 when the email is already used by another student", async () => {
    await f.createStudent({ studentId: "25-ST-001", email: "ayesha@example.com" });
    const res = await request(app).post(`${base}/register/student`).send(newStudent);
    expect(res.status).toBe(409);
    expect(res.body.error.details[0].field).toBe("email");
  });
});

describe("POST /auth/login", () => {
  test("logs a student in and returns a token with the role", async () => {
    await f.createStudent();
    const res = await request(app).post(`${base}/login`).send({ id: "25-st-061", password: f.PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe("student");
    expect(res.body.data.user.studentId).toBe("25-ST-061");
    expect(res.body.data.user.password).toBeUndefined();

    const payload = jwt.verify(res.body.data.token, process.env.JWT_SECRET);
    expect(payload).toMatchObject({ id: "25-ST-061", role: "student" });
  });

  test("logs a staff member and the admin in through the same endpoint", async () => {
    await f.createStaff();
    await f.createAdmin();

    const staff = await request(app).post(`${base}/login`).send({ id: "STF-482", password: f.PASSWORD });
    expect(staff.status).toBe(200);
    expect(staff.body.data.user.role).toBe("staff");

    const admin = await request(app).post(`${base}/login`).send({ id: "ADM-001", password: f.PASSWORD });
    expect(admin.status).toBe(200);
    expect(admin.body.data.user.role).toBe("admin");
  });

  test("a wrong password and an unknown ID get the SAME answer", async () => {
    await f.createStudent();
    const wrongPassword = await request(app).post(`${base}/login`).send({ id: "25-ST-061", password: "Wrong1234" });
    const unknownId = await request(app).post(`${base}/login`).send({ id: "25-ST-999", password: "Wrong1234" });

    expect(wrongPassword.status).toBe(401);
    expect(unknownId.status).toBe(401);
    expect(unknownId.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(unknownId.body.error.message).toBe(wrongPassword.body.error.message);
  });

  test("an ID with no valid shape is refused", async () => {
    const res = await request(app).post(`${base}/login`).send({ id: "hello", password: "Passw0rd123" });
    expect(res.status).toBe(401);
  });

  test("missing fields answer 400", async () => {
    const res = await request(app).post(`${base}/login`).send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  test("a blocked staff member cannot log in", async () => {
    await f.createStaff({ isActive: false });
    const res = await request(app).post(`${base}/login`).send({ id: "STF-482", password: f.PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("ACCOUNT_INACTIVE");
  });
});

describe("GET /auth/me and the token check", () => {
  test("returns the profile of the logged-in student", async () => {
    const { auth } = await f.asStudent();
    const res = await request(app).get(`${base}/me`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ studentId: "25-ST-061", role: "student" });
  });

  test("works for staff and admin too", async () => {
    const staff = await f.asStaff();
    const admin = await f.asAdmin();
    expect((await request(app).get(`${base}/me`).set(staff.auth)).body.data.user.role).toBe("staff");
    expect((await request(app).get(`${base}/me`).set(admin.auth)).body.data.user.role).toBe("admin");
  });

  test("no token gives 401 NO_TOKEN", async () => {
    const res = await request(app).get(`${base}/me`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("NO_TOKEN");
  });

  test("a fake token gives 401 INVALID_TOKEN", async () => {
    const res = await request(app).get(`${base}/me`).set({ Authorization: "Bearer not-a-real-token" });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_TOKEN");
  });

  test("a token signed with another secret is refused", async () => {
    const forged = jwt.sign({ id: "ADM-001", role: "admin" }, "some-other-secret");
    const res = await request(app).get(`${base}/me`).set({ Authorization: `Bearer ${forged}` });
    expect(res.status).toBe(401);
  });

  test("a token of a deleted account stops working", async () => {
    const res = await request(app).get(`${base}/me`).set(f.bearer("student", "25-ST-404"));
    expect(res.status).toBe(401);
  });

  test("a blocked account stops working at once, even with a valid token", async () => {
    const { user, auth } = await f.asStaff();
    await Staff.updateOne({ staffId: user.staffId }, { isActive: false });
    const res = await request(app).get(`${base}/me`).set(auth);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("ACCOUNT_INACTIVE");
  });

  test("a token with an unknown role is refused by /me", async () => {
    const res = await request(app).get(`${base}/me`).set(f.bearer("ghost", "X-1"));
    expect(res.status).toBe(401);
  });

  test("an admin token whose account does not exist answers 404", async () => {
    const res = await request(app).get(`${base}/me`).set(f.bearer("admin", "ADM-999"));
    expect(res.status).toBe(404);
  });
});

describe("Admin: manage the staff", () => {
  test("the admin creates a staff account (ID card dashes are removed)", async () => {
    const { auth } = await f.asAdmin();
    const res = await request(app).post(`${base}/staff`).set(auth).send(newStaff);

    expect(res.status).toBe(201);
    expect(res.body.data.staff).toMatchObject({ staffId: "STF-482", isActive: true });

    const saved = await Staff.findOne({ staffId: "STF-482" }).select("+password");
    expect(saved.idCardNumber).toBe("1234567890123");
    expect(saved.password).not.toBe(newStaff.password);
  });

  test("a student cannot create staff (403) and no token gives 401", async () => {
    const { auth } = await f.asStudent();
    expect((await request(app).post(`${base}/staff`).set(auth).send(newStaff)).status).toBe(403);
    expect((await request(app).post(`${base}/staff`).send(newStaff)).status).toBe(401);
  });

  test("a taken staff ID answers 409", async () => {
    const { auth } = await f.asAdmin();
    await f.createStaff();
    const res = await request(app).post(`${base}/staff`).set(auth).send(newStaff);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/staff ID/i);
  });

  test("a used email or ID card answers 409", async () => {
    const { auth } = await f.asAdmin();
    await f.createStaff({ staffId: "STF-100", idCardNumber: "9999999999999", email: "bilal@example.com" });
    const res = await request(app).post(`${base}/staff`).set(auth).send(newStaff);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/ID card number or email/i);
  });

  test("a wrong ID card number answers 400", async () => {
    const { auth } = await f.asAdmin();
    const res = await request(app).post(`${base}/staff`).set(auth).send({ ...newStaff, idCardNumber: "123" });
    expect(res.status).toBe(400);
  });

  test("the admin lists the staff and no password is returned", async () => {
    const { auth } = await f.asAdmin();
    await f.createStaff();
    await f.createStaff({ staffId: "STF-100", idCardNumber: "1111111111111", email: "two@example.com" });

    const res = await request(app).get(`${base}/staff`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data.staff.map((s) => s.staffId)).toEqual(["STF-100", "STF-482"]);
    expect(res.body.data.staff[0].password).toBeUndefined();
  });

  test("the admin blocks a staff member and the login stops; unblocking brings it back", async () => {
    const { auth } = await f.asAdmin();
    await f.createStaff();

    const block = await request(app).post(`${base}/staff/stf-482/active`).set(auth).send({ isActive: false });
    expect(block.status).toBe(200);
    expect(block.body.data.staff.isActive).toBe(false);
    expect((await request(app).post(`${base}/login`).send({ id: "STF-482", password: f.PASSWORD })).status).toBe(403);

    await request(app).post(`${base}/staff/STF-482/active`).set(auth).send({ isActive: true });
    expect((await request(app).post(`${base}/login`).send({ id: "STF-482", password: f.PASSWORD })).status).toBe(200);
  });

  test("blocking needs a true/false value and an existing staff member", async () => {
    const { auth } = await f.asAdmin();
    await f.createStaff();
    expect((await request(app).post(`${base}/staff/STF-482/active`).set(auth).send({ isActive: "yes" })).status).toBe(400);
    expect((await request(app).post(`${base}/staff/STF-999/active`).set(auth).send({ isActive: false })).status).toBe(404);
  });

  test("the admin sets a new password for a staff member", async () => {
    const { auth } = await f.asAdmin();
    await f.createStaff();

    const res = await request(app).post(`${base}/staff/STF-482/password`).set(auth).send({ password: "Newpass123" });
    expect(res.status).toBe(200);

    expect((await request(app).post(`${base}/login`).send({ id: "STF-482", password: "Newpass123" })).status).toBe(200);
    expect((await request(app).post(`${base}/login`).send({ id: "STF-482", password: f.PASSWORD })).status).toBe(401);
  });

  test("a weak new password or an unknown staff member is refused", async () => {
    const { auth } = await f.asAdmin();
    await f.createStaff();
    expect((await request(app).post(`${base}/staff/STF-482/password`).set(auth).send({ password: "abc" })).status).toBe(400);
    expect((await request(app).post(`${base}/staff/STF-999/password`).set(auth).send({ password: "Newpass123" })).status).toBe(404);
  });
});
