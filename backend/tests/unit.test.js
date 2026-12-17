// Small tests that need no database: validation rules, error helper, role check.
const { z } = require("zod");
const { nameRule, contactRule, passwordRule, itemsRule } = require("../utils/rules");
const { sendError, issuesToDetails } = require("../utils/respond");
const requireRole = require("../middleware/requireRole");

describe("validation rules", () => {
  test("nameRule accepts real names and rejects digits or very short text", () => {
    expect(nameRule.safeParse("Ayesha Khan").success).toBe(true);
    expect(nameRule.safeParse("Al").success).toBe(false);
    expect(nameRule.safeParse("12345").success).toBe(false);
  });

  test("contactRule needs an 11-digit number that starts with 03", () => {
    expect(contactRule.safeParse("03001234567").success).toBe(true);
    expect(contactRule.safeParse("0300123456").success).toBe(false);
    expect(contactRule.safeParse("13001234567").success).toBe(false);
  });

  test("passwordRule needs 8 characters with a letter and a number", () => {
    expect(passwordRule.safeParse("Passw0rd1").success).toBe(true);
    expect(passwordRule.safeParse("password").success).toBe(false);
    expect(passwordRule.safeParse("12345678").success).toBe(false);
    expect(passwordRule.safeParse("Pass1").success).toBe(false);
  });

  test("itemsRule trims and upper-cases the item ID and checks the quantity", () => {
    const ok = itemsRule.safeParse([{ itemId: " cr-001 ", quantity: 2 }]);
    expect(ok.success).toBe(true);
    expect(ok.data[0].itemId).toBe("CR-001");

    expect(itemsRule.safeParse([]).success).toBe(false); // empty cart
    expect(itemsRule.safeParse([{ itemId: "CR-001", quantity: 0 }]).success).toBe(false);
    expect(itemsRule.safeParse([{ itemId: "CR-001", quantity: 1.5 }]).success).toBe(false);
    const tooMany = Array.from({ length: 31 }, (_, i) => ({ itemId: `CR-${i + 1}`, quantity: 1 }));
    expect(itemsRule.safeParse(tooMany).success).toBe(false);
  });
});

describe("error helpers", () => {
  test("sendError answers in the standard shape", () => {
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    sendError(res, 400, "VALIDATION_ERROR", "Bad input.", [{ field: "a", message: "x" }]);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Bad input.", details: [{ field: "a", message: "x" }] },
    });
  });

  test("issuesToDetails turns Zod problems into a field list", () => {
    const result = z.object({ a: z.string() }).safeParse({});
    expect(issuesToDetails(result.error)).toEqual([{ field: "a", message: expect.any(String) }]);
  });
});

describe("requireRole", () => {
  const run = (role, allowed) => {
    const req = { user: { role } };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();
    requireRole(...allowed)(req, res, next);
    return { res, next };
  };

  test("lets the allowed role through", () => {
    const { next } = run("admin", ["admin"]);
    expect(next).toHaveBeenCalled();
  });

  test("lets any of several roles through", () => {
    expect(run("staff", ["staff", "admin"]).next).toHaveBeenCalled();
  });

  test("answers 403 FORBIDDEN for another role", () => {
    const { res, next } = run("student", ["admin"]);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json.mock.calls[0][0].error.code).toBe("FORBIDDEN");
  });
});
