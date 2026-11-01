const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const Student = require("../models/Student");
const Staff = require("../models/Staff");
const Admin = require("../models/Admin");

// Standard error response used by every endpoint
const sendError = (res, status, code, message, details) =>
  res.status(status).json({ success: false, error: { code, message, details } });

const issuesToDetails = (error) =>
  error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }));

// ---------- How the system knows WHO is logging in: the shape of the ID ----------
// To change an ID format later, change only this list.
const ID_PATTERNS = [
  { role: "student", regex: /^\d{2}-[A-Z]{2,3}-\d{3}$/ }, // 24-ST-061
  { role: "staff", regex: /^STF-\d{3,}$/ }, //               STF-482
  { role: "admin", regex: /^ADM-\d{3,}$/ }, //               ADM-001
];
const roleFromId = (id) => ID_PATTERNS.find((pattern) => pattern.regex.test(id))?.role ?? null;

// ---------- One table that describes the 3 kinds of users ----------
// Model = the database collection, idField = the login ID field,
// loginFields = what the login answer returns, profileFields = what /me returns
const ROLES = {
  student: {
    Model: Student,
    idField: "studentId",
    loginFields: ["studentId", "name", "email"],
    profileFields: ["studentId", "name", "email", "contact"],
  },
  staff: {
    Model: Staff,
    idField: "staffId",
    loginFields: ["staffId", "name"],
    profileFields: ["staffId", "name", "contact", "email", "address"],
  },
  admin: {
    Model: Admin,
    idField: "adminId",
    loginFields: ["adminId", "name"],
    profileFields: ["adminId", "name", "contact"],
  },
};

const pick = (account, fields) => Object.fromEntries(fields.map((field) => [field, account[field]]));

// Create a token (digital pass) that carries the user's id and role
const makeToken = (role, id) =>
  jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
  });

// A fake hash. When the ID does not exist we still compare against it, so the response time
// is the same and an attacker cannot find out which IDs are registered.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

// ---------- Shared rules ----------
const nameRule = z
  .string()
  .trim()
  .regex(/^[A-Za-z][A-Za-z .'-]{2,}$/, "Enter the full name (letters only).");
const contactRule = z
  .string()
  .trim()
  .regex(/^03\d{9}$/, "Enter an 11-digit number starting with 03.");
const passwordRule = z
  .string()
  .regex(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/, "At least 8 characters, with a letter and a number.");

// ---------- Student signup (only students sign up by themselves) ----------
const studentSchema = z.object({
  name: nameRule,
  studentId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^\d{2}-[A-Z]{2,3}-\d{3}$/, "Use the format 24-ST-061."),
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  contact: contactRule,
  password: passwordRule,
});

// POST /api/v1/auth/register/student
exports.registerStudent = async (req, res) => {
  const parsed = studentSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Please correct the highlighted fields.", issuesToDetails(parsed.error));
  }

  const { name, studentId, email, contact, password } = parsed.data;

  // Stop duplicates before saving
  const exists = await Student.findOne({ $or: [{ studentId }, { email }] });
  if (exists) {
    return sendError(res, 409, "DUPLICATE", "This ID or email is already registered.");
  }

  // Never store the real password, only its hash
  const hashed = await bcrypt.hash(password, 10);
  const student = await Student.create({ name, studentId, email, contact, password: hashed });

  res.status(201).json({
    success: true,
    data: { user: { studentId: student.studentId, name: student.name, email: student.email } },
  });
};

// ---------- ONE login for everybody ----------
const loginSchema = z.object({
  id: z.string().trim().toUpperCase().min(1),
  password: z.string().min(1),
});

// POST /api/v1/auth/login
exports.login = async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Enter your ID and password.");
  }

  const { id, password } = parsed.data;

  // The shape of the ID tells us if this is a student, a staff member or the admin
  const role = roleFromId(id);
  const config = role ? ROLES[role] : null;

  // The password is hidden by default, so ask for it explicitly here
  const account = config
    ? await config.Model.findOne({ [config.idField]: id }).select("+password")
    : null;

  // Same message and same waiting time for a wrong ID or a wrong password
  const match = await bcrypt.compare(password, account ? account.password : DUMMY_HASH);
  if (!account || !match) {
    return sendError(res, 401, "INVALID_CREDENTIALS", "Wrong ID or password.");
  }

  // The Admin can block any staff account
  if (account.isActive === false) {
    return sendError(res, 403, "ACCOUNT_INACTIVE", "Your account is not active. Please contact the Admin.");
  }

  res.json({
    success: true,
    data: {
      token: makeToken(role, account[config.idField]),
      user: { ...pick(account, config.loginFields), role },
    },
  });
};

// GET /api/v1/auth/me  (needs a valid token; works for all 3 roles)
exports.me = async (req, res) => {
  const config = ROLES[req.user.role];
  if (!config) return sendError(res, 401, "INVALID_TOKEN", "Session expired. Log in again.");

  const account = await config.Model.findOne({ [config.idField]: req.user.id });
  if (!account) return sendError(res, 404, "NOT_FOUND", "Account not found.");

  res.json({
    success: true,
    data: { user: { ...pick(account, config.profileFields), role: req.user.role } },
  });
};

// ============================ ADMIN ONLY: manage the staff ============================

const createStaffSchema = z.object({
  // The Admin chooses the staff ID himself (not a serial number, so it cannot be guessed)
  staffId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^STF-\d{3,}$/, "Use the format STF-482 (STF, a dash and at least 3 digits)."),
  name: nameRule,
  // The ID card number may be typed with dashes; we keep only the 13 digits
  idCardNumber: z
    .string()
    .trim()
    .transform((value) => value.replace(/-/g, ""))
    .pipe(z.string().regex(/^\d{13}$/, "ID card number must have 13 digits.")),
  contact: contactRule,
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  address: z.string().trim().min(5, "Enter the address.").max(200),
  // The Admin chooses the first password and gives it to the staff member
  password: passwordRule,
});

// POST /api/v1/auth/staff : the Admin creates a staff account
exports.createStaff = async (req, res) => {
  const parsed = createStaffSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Please correct the highlighted fields.", issuesToDetails(parsed.error));
  }

  const { password, ...rest } = parsed.data;

  const exists = await Staff.findOne({
    $or: [{ staffId: rest.staffId }, { idCardNumber: rest.idCardNumber }, { email: rest.email }],
  });
  if (exists) {
    const message =
      exists.staffId === rest.staffId
        ? "This staff ID is already taken. Choose another one."
        : "This ID card number or email is already used by a staff member.";
    return sendError(res, 409, "DUPLICATE", message);
  }

  const hashed = await bcrypt.hash(password, 10);
  const staff = await Staff.create({ password: hashed, ...rest });

  res.status(201).json({
    success: true,
    data: {
      staff: {
        staffId: staff.staffId,
        name: staff.name,
        email: staff.email,
        contact: staff.contact,
        isActive: staff.isActive,
      },
      message: "Account created. Give this staff ID and the password to the staff member.",
    },
  });
};

// GET /api/v1/auth/staff : all the staff
exports.listStaff = async (req, res) => {
  const staff = await Staff.find()
    .select("staffId name contact email idCardNumber address isActive createdAt")
    .sort({ staffId: 1 })
    .lean();

  res.json({ success: true, data: { staff } });
};

// POST /api/v1/auth/staff/:staffId/active  { "isActive": true | false } : block or unblock
exports.setStaffActive = async (req, res) => {
  const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Send isActive as true or false.");
  }

  const staff = await Staff.findOneAndUpdate(
    { staffId: String(req.params.staffId).toUpperCase() },
    { isActive: parsed.data.isActive },
    { new: true }
  );
  if (!staff) return sendError(res, 404, "NOT_FOUND", "Staff member not found.");

  res.json({ success: true, data: { staff: { staffId: staff.staffId, isActive: staff.isActive } } });
};

// POST /api/v1/auth/staff/:staffId/password  { "password": "..." } : the Admin sets a new password
exports.resetStaffPassword = async (req, res) => {
  const parsed = z.object({ password: passwordRule }).safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Please correct the password.", issuesToDetails(parsed.error));
  }

  const hashed = await bcrypt.hash(parsed.data.password, 10);
  const staff = await Staff.findOneAndUpdate(
    { staffId: String(req.params.staffId).toUpperCase() },
    { password: hashed },
    { new: true }
  );
  if (!staff) return sendError(res, 404, "NOT_FOUND", "Staff member not found.");

  res.json({ success: true, data: { message: "Password changed." } });
};