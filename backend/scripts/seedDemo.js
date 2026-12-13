// One command that makes the demo data ready.
//   node scripts\seedDemo.js            adds what is missing (never deletes anything)
//   node scripts\seedDemo.js --reset    also resets the 3 demo passwords and unblocks the demo accounts
require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Admin = require("../models/Admin");
const Staff = require("../models/Staff");
const Student = require("../models/Student");
const MenuItem = require("../models/MenuItem");

const RESET = process.argv.includes("--reset");

// The three demo accounts (same IDs and passwords as in the handoff)
const ACCOUNTS = [
  {
    label: "Admin",
    Model: Admin,
    key: "adminId",
    password: "Admin1234",
    data: { adminId: "ADM-001", name: "Admin", contact: "03000000000" },
  },
  {
    label: "Staff",
    Model: Staff,
    key: "staffId",
    password: "Staff1234",
    data: {
      staffId: "STF-482",
      name: "Test Staff",
      idCardNumber: "1234567890123",
      contact: "03111111111",
      email: "staff@test.com",
      age: 25,
      address: "Canteen counter",
    },
  },
  {
    label: "Student",
    Model: Student,
    key: "studentId",
    password: "Lubna123",
    data: { studentId: "25-ST-061", name: "Lubna Shah", email: "lubna@test.com", contact: "03221234567" },
  },
];

// Used only when the menu is completely empty (photos are added later from the Staff screen)
const STARTER_MENU = [
  { name: "Chicken Biryani", category: "Desi", price: 250, stockQty: 40, isPopular: true },
  { name: "Daal Chawal", category: "Desi", price: 180, stockQty: 40, isPopular: true },
  { name: "Chicken Samosa", category: "Desi", price: 50, stockQty: 100, isPopular: true },
  { name: "Zinger Burger", category: "Fast Food", subCategory: "Burgers", price: 350, stockQty: 30 },
  { name: "Fries (L)", category: "Fast Food", subCategory: "Fries", price: 200, stockQty: 30 },
  { name: "Pepsi (500ml)", category: "Drinks", price: 120, stockQty: 60 },
  { name: "Ice Cream", category: "Drinks", price: 100, stockQty: 50 },
];

async function ensureAccount({ label, Model, key, password, data }) {
  const id = data[key];
  const existing = await Model.findOne({ [key]: id });
  const hash = await bcrypt.hash(password, 10);

  if (!existing) {
    await Model.create({ ...data, password: hash });
    console.log(`[created] ${label} ${id} / ${password}`);
    return;
  }
  if (RESET) {
    // Admin has no isActive field, so Mongoose ignores it there
    await Model.updateOne({ [key]: id }, { $set: { password: hash, isActive: true } });
    console.log(`[reset]   ${label} ${id} / ${password} (password reset, account active)`);
    return;
  }
  const blocked = existing.isActive === false;
  console.log(`[exists]  ${label} ${id}${blocked ? "  (BLOCKED, run with --reset to unblock)" : ""}`);
}

async function ensureMenu() {
  const count = await MenuItem.countDocuments();
  if (count > 0) {
    console.log(`[menu]    ${count} items already in the menu, nothing added`);
    return;
  }
  let number = 1;
  for (const item of STARTER_MENU) {
    await MenuItem.create({ itemId: `CR-${String(number).padStart(3, "0")}`, ...item });
    number += 1;
  }
  console.log(`[menu]    empty menu, ${STARTER_MENU.length} starter items added (add photos from the Staff screen)`);
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("Connected. Database:", mongoose.connection.name);

  for (const account of ACCOUNTS) await ensureAccount(account);
  await ensureMenu();

  console.log("\nDone. Next: node scripts\\preflight.js");
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error("Seed failed:", error.message);
  process.exit(1);
});