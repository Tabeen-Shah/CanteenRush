// "Forgot password": the 6-digit code, 5 tries, one-time reset.
const request = require("supertest");
const jwt = require("jsonwebtoken");
const { buildApp } = require("./helpers/app");
const db = require("./helpers/db");
const f = require("./helpers/factory");
const PasswordReset = require("../models/PasswordReset");

// The e-mail is not really sent in the tests
jest.mock("../utils/mailer", () => ({ sendOtpEmail: jest.fn() }));
const { sendOtpEmail } = require("../utils/mailer");

const app = buildApp();
const base = "/api/v1/auth";
let logSpy;

beforeAll(db.connect);
beforeEach(() => {
  sendOtpEmail.mockReset();
  sendOtpEmail.mockResolvedValue(undefined);
  logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(async () => {
  logSpy.mockRestore();
  await db.clear();
});
afterAll(db.disconnect);

// The server prints the code in the terminal (demo mode); the test reads it from there
const lastOtp = () => {
  const lines = logSpy.mock.calls.map((call) => String(call[0]));
  const hit = lines.reverse().find((line) => /Password reset code for/.test(line));
  return hit ? hit.match(/: (\d{6})$/)[1] : null;
};

const forgot = (id) => request(app).post(`${base}/forgot-password`).send({ id });
const verify = (id, otp) => request(app).post(`${base}/verify-otp`).send({ id, otp });

describe("POST /auth/forgot-password", () => {
  test("a registered ID gets a code and an e-mail is requested", async () => {
    await f.createStudent();
    const res = await forgot("25-st-061");

    expect(res.status).toBe(200);
    expect(await PasswordReset.countDocuments({ studentId: "25-ST-061" })).toBe(1);
    expect(lastOtp()).toMatch(/^\d{6}$/);
    expect(sendOtpEmail).toHaveBeenCalledWith("student@example.com", "Test Student", lastOtp());
  });

  test("the answer is the same for an unknown ID, and no code is created", async () => {
    await f.createStudent();
    const known = await forgot("25-ST-061");
    const unknown = await forgot("25-ST-999");

    expect(unknown.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(await PasswordReset.countDocuments({ studentId: "25-ST-999" })).toBe(0);
  });

  test("a second request within one minute does not send another code", async () => {
    await f.createStudent();
    await forgot("25-ST-061");
    await forgot("25-ST-061");
    expect(sendOtpEmail).toHaveBeenCalledTimes(1);
    expect(await PasswordReset.countDocuments({ studentId: "25-ST-061" })).toBe(1);
  });

  test("a blocked student gets no code", async () => {
    await f.createStudent({ isActive: false });
    const res = await forgot("25-ST-061");
    expect(res.status).toBe(200);
    expect(sendOtpEmail).not.toHaveBeenCalled();
  });

  test("a missing ID answers 400", async () => {
    const res = await request(app).post(`${base}/forgot-password`).send({});
    expect(res.status).toBe(400);
  });
});

describe("POST /auth/verify-otp", () => {
  test("the right code gives a short-lived reset token", async () => {
    await f.createStudent();
    await forgot("25-ST-061");
    const res = await verify("25-ST-061", lastOtp());

    expect(res.status).toBe(200);
    const payload = jwt.verify(res.body.data.resetToken, process.env.JWT_SECRET);
    expect(payload).toMatchObject({ sid: "25-ST-061", purpose: "password-reset" });
  });

  test("a wrong code answers 400 INVALID_OTP", async () => {
    await f.createStudent();
    await forgot("25-ST-061");
    const res = await verify("25-ST-061", "000000"); // a real code never starts with 0
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_OTP");
  });

  test("a code that is not 6 digits answers 400 VALIDATION_ERROR", async () => {
    const res = await verify("25-ST-061", "12");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  test("after 5 wrong tries even the right code is refused", async () => {
    await f.createStudent();
    await forgot("25-ST-061");
    const otp = lastOtp();

    for (let i = 0; i < 5; i++) await verify("25-ST-061", "000000");
    const res = await verify("25-ST-061", otp);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_OTP");
  });

  test("an unknown ID gets the same answer as a wrong code", async () => {
    const res = await verify("25-ST-999", "123456");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_OTP");
  });
});

describe("POST /auth/reset-password", () => {
  const getResetToken = async () => {
    await f.createStudent();
    await forgot("25-ST-061");
    return (await verify("25-ST-061", lastOtp())).body.data.resetToken;
  };

  test("the full flow: code, token, new password, login with it", async () => {
    const resetToken = await getResetToken();
    const res = await request(app).post(`${base}/reset-password`).send({ resetToken, password: "Newpass123" });
    expect(res.status).toBe(200);

    expect((await request(app).post(`${base}/login`).send({ id: "25-ST-061", password: "Newpass123" })).status).toBe(200);
    expect((await request(app).post(`${base}/login`).send({ id: "25-ST-061", password: f.PASSWORD })).status).toBe(401);
  });

  test("the same reset token cannot be used twice", async () => {
    const resetToken = await getResetToken();
    await request(app).post(`${base}/reset-password`).send({ resetToken, password: "Newpass123" });
    const again = await request(app).post(`${base}/reset-password`).send({ resetToken, password: "Another123" });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe("INVALID_TOKEN");
  });

  test("a weak password is refused", async () => {
    const resetToken = await getResetToken();
    const res = await request(app).post(`${base}/reset-password`).send({ resetToken, password: "abc" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  test("a fake token and a token made for another purpose are refused", async () => {
    const fake = await request(app).post(`${base}/reset-password`).send({ resetToken: "nonsense", password: "Newpass123" });
    expect(fake.status).toBe(400);
    expect(fake.body.error.code).toBe("INVALID_TOKEN");

    const loginToken = jwt.sign({ id: "25-ST-061", role: "student" }, process.env.JWT_SECRET);
    const wrongPurpose = await request(app).post(`${base}/reset-password`).send({ resetToken: loginToken, password: "Newpass123" });
    expect(wrongPurpose.status).toBe(400);
    expect(wrongPurpose.body.error.code).toBe("INVALID_TOKEN");
  });
});
