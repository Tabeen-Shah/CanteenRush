const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Student = require("../../models/Student");
const Staff = require("../../models/Staff");
const Admin = require("../../models/Admin");
const MenuItem = require("../../models/MenuItem");
const Order = require("../../models/Order");
const OrderItem = require("../../models/OrderItem");
const Payment = require("../../models/Payment");

// The password of every test account (the hash is cheap, so the tests stay fast)
const PASSWORD = "Passw0rd123";
const HASH = bcrypt.hashSync(PASSWORD, 4);

const createStudent = (extra = {}) =>
  Student.create({
    studentId: "25-ST-061",
    name: "Test Student",
    email: "student@example.com",
    contact: "03001234567",
    password: HASH,
    ...extra,
  });

const createStaff = (extra = {}) =>
  Staff.create({
    staffId: "STF-482",
    name: "Test Staff",
    idCardNumber: "1234567890123",
    contact: "03001234567",
    email: "staff@example.com",
    address: "House 1, Lahore",
    password: HASH,
    ...extra,
  });

const createAdmin = (extra = {}) =>
  Admin.create({ adminId: "ADM-001", name: "Test Admin", contact: "03001234567", password: HASH, ...extra });

const createMenuItem = (extra = {}) =>
  MenuItem.create({
    itemId: "CR-001",
    name: "Zinger Burger",
    category: "Fast Food",
    subCategory: "Burgers",
    price: 100,
    stockQty: 10,
    ...extra,
  });

const tokenFor = (role, id) => jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: "1h" });
const bearer = (role, id) => ({ Authorization: `Bearer ${tokenFor(role, id)}` });

// Create an account and return its Authorization header in one step
async function asStudent(extra) {
  const user = await createStudent(extra);
  return { user, auth: bearer("student", user.studentId) };
}
async function asStaff(extra) {
  const user = await createStaff(extra);
  return { user, auth: bearer("staff", user.staffId) };
}
async function asAdmin(extra) {
  const user = await createAdmin(extra);
  return { user, auth: bearer("admin", user.adminId) };
}

// A finished order with its lines and its payment, written straight into the database
async function seedOrder({
  orderId = "CR-AAAAAA",
  studentId = "25-ST-061",
  staffId = null,
  status = "PAID",
  orderType = "Online",
  totalAmount = 200,
  orderDate = new Date(),
  items = [{ itemId: "CR-001", itemName: "Zinger Burger", quantity: 2, unitPrice: 100 }],
} = {}) {
  const walkIn = orderType === "Walk-in";
  await Order.create({
    orderId,
    studentId: walkIn ? null : studentId,
    staffId,
    orderType,
    status,
    totalAmount,
    orderDate,
  });
  await OrderItem.insertMany(items.map((line) => ({ ...line, orderId })));
  await Payment.create({
    orderId,
    amount: totalAmount,
    method: walkIn ? "cash" : "card",
    accountRef: walkIn ? "cash at the counter" : "card ****1111",
    status: "SUCCESS",
    paidAt: orderDate,
  });
}

module.exports = {
  PASSWORD,
  HASH,
  createStudent,
  createStaff,
  createAdmin,
  createMenuItem,
  tokenFor,
  bearer,
  asStudent,
  asStaff,
  asAdmin,
  seedOrder,
};
