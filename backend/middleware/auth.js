const jwt = require("jsonwebtoken");
const Staff = require("../models/Staff");
const Student = require("../models/Student");

// Where to look for a blocked account (the Admin has no block)
const ACCOUNTS = {
  staff: { Model: Staff, idField: "staffId" },
  student: { Model: Student, idField: "studentId" },
};

const fail = (res, status, code, message) =>
  res.status(status).json({ success: false, error: { code, message } });

// Checks the token sent by the app in the header: Authorization: Bearer <token>
module.exports = async function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) return fail(res, 401, "NO_TOKEN", "Please log in first.");

  try {
    // Throws an error if the token is fake or expired
    req.user = jwt.verify(token, process.env.JWT_SECRET); // { id, role }
  } catch (error) {
    return fail(res, 401, "INVALID_TOKEN", "Session expired. Log in again.");
  }

  // A blocked (or deleted) account stops working at once, not after the token expires
  const account = ACCOUNTS[req.user.role];
  if (account) {
    const found = await account.Model.findOne({ [account.idField]: req.user.id }).select("isActive").lean();
    if (!found) return fail(res, 401, "INVALID_TOKEN", "Session expired. Log in again.");
    if (found.isActive === false) {
      return fail(res, 403, "ACCOUNT_INACTIVE", "Your account is not active. Please contact the Admin.");
    }
  }

  next();
};