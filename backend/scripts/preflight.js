// Run this before the demo:  node scripts\preflight.js
// It prints OK / WARN / FAIL for everything the demo needs. It never prints a secret.
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Admin = require("../models/Admin");
const Staff = require("../models/Staff");
const Student = require("../models/Student");
const MenuItem = require("../models/MenuItem");
const Promo = require("../models/Promo");

const results = [];
const add = (level, name, detail = "") => results.push({ level, name, detail });

// Names only, the values are never printed
const REQUIRED_ENV = [
  "MONGODB_URI",
  "JWT_SECRET",
  "SAFEPAY_PUBLIC_KEY",
  "SAFEPAY_SECRET_KEY",
  "SAFEPAY_WEBHOOK_SECRET",
  "SERVER_PUBLIC_URL",
  "GMAIL_USER",
  "GMAIL_APP_PASSWORD",
];

function checkEnv() {
  const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
  if (missing.length) add("FAIL", "Settings (.env)", `missing: ${missing.join(", ")}`);
  else add("OK", "Settings (.env)", "all required values are set");

  const hasCloudinary = process.env.CLOUDINARY_URL || process.env.CLOUDINARY_CLOUD_NAME;
  if (hasCloudinary) add("OK", "Cloudinary settings", "found");
  else add("WARN", "Cloudinary settings", "not found in .env, photo upload may not work");
}

// A photo is fine if the https address answers, or the local file exists
async function photoState(imageUrl) {
  if (!imageUrl) return "none";
  if (/^https?:\/\//i.test(imageUrl)) {
    try {
      const response = await fetch(imageUrl, { method: "HEAD", signal: AbortSignal.timeout(8000) });
      return response.ok ? "cloud" : "broken";
    } catch {
      return "broken";
    }
  }
  const file = path.join(__dirname, "..", imageUrl.replace(/^\/+/, ""));
  return fs.existsSync(file) ? "local" : "broken";
}

async function countPhotos(rows) {
  const states = await Promise.all(rows.map((row) => photoState(row.imageUrl)));
  const count = (s) => states.filter((x) => x === s).length;
  return { total: rows.length, cloud: count("cloud"), local: count("local"), broken: count("broken"), none: count("none") };
}

async function checkDatabase() {
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
    add("OK", "Database", `connected (${mongoose.connection.name})`);
  } catch (error) {
    add("FAIL", "Database", `not connected: ${error.message}`);
    return false;
  }

  // Demo accounts
  const accounts = [
    ["Admin ADM-001", Admin.findOne({ adminId: "ADM-001" })],
    ["Staff STF-482", Staff.findOne({ staffId: "STF-482" })],
    ["Student 25-ST-061", Student.findOne({ studentId: "25-ST-061" })],
  ];
  for (const [label, query] of accounts) {
    const doc = await query;
    if (!doc) add("FAIL", label, "account not found (run node scripts\\seedDemo.js)");
    else if (doc.isActive === false) add("FAIL", label, "account is blocked (run node scripts\\seedDemo.js --reset)");
    else add("OK", label, "exists and active");
  }

  // Menu
  const menu = await MenuItem.find().select("name imageUrl stockQty isAvailable isPopular").lean();
  const inStock = menu.filter((m) => m.isAvailable && m.stockQty > 0).length;
  const popular = menu.filter((m) => m.isPopular).length;
  if (menu.length === 0) add("FAIL", "Menu", "no items (run node scripts\\seedDemo.js)");
  else if (inStock < 5) add("WARN", "Menu", `${menu.length} items, only ${inStock} in stock`);
  else add("OK", "Menu", `${menu.length} items, ${inStock} in stock, ${popular} popular`);

  const menuPhotos = await countPhotos(menu);
  if (menuPhotos.broken > 0) add("FAIL", "Menu photos", `${menuPhotos.broken} of ${menuPhotos.total} photos do not open`);
  else if (menuPhotos.local > 0)
    add("WARN", "Menu photos", `${menuPhotos.local} photos are still local files and disappear on free hosting (upload them again from the Staff screen)`);
  else if (menuPhotos.none > 0) add("WARN", "Menu photos", `${menuPhotos.none} items have no photo`);
  else add("OK", "Menu photos", `${menuPhotos.cloud} of ${menuPhotos.total} open from the cloud`);

  // Home banners
  const promos = await Promo.find({ isActive: true }).select("imageUrl").lean();
  if (promos.length === 0) add("WARN", "Banners", "no active banners on the Home screen");
  else {
    const promoPhotos = await countPhotos(promos);
    if (promoPhotos.broken > 0) add("FAIL", "Banner photos", `${promoPhotos.broken} of ${promoPhotos.total} do not open`);
    else if (promoPhotos.local > 0) add("WARN", "Banner photos", `${promoPhotos.local} banners use local files, upload them again`);
    else add("OK", "Banner photos", `${promoPhotos.total} active banners`);
  }
  return true;
}

async function checkServerAddress() {
  const url = process.env.SERVER_PUBLIC_URL;
  if (!url) return;
  if (!/^https:\/\//i.test(url)) add("WARN", "Server address", "should start with https://");
  try {
    const response = await fetch(url, { headers: { "ngrok-skip-browser-warning": "true" }, signal: AbortSignal.timeout(10000) });
    const text = await response.text();
    if (text.includes("API is running")) add("OK", "Server address", "answers: API is running");
    else add("WARN", "Server address", `answers, but not our API (status ${response.status})`);
  } catch {
    add("WARN", "Server address", "no answer (is the backend running and ngrok started?)");
  }
}

async function main() {
  checkEnv();
  await checkDatabase();
  await checkServerAddress();

  console.log("\nCanteenRush pre-flight check\n");
  for (const r of results) console.log(`[${r.level.padEnd(4)}] ${r.name.padEnd(20)} ${r.detail}`);

  const fails = results.filter((r) => r.level === "FAIL").length;
  const warns = results.filter((r) => r.level === "WARN").length;
  console.log(`\n${fails} fail, ${warns} warning.`);
  console.log(fails ? "Fix the FAIL lines before the demo." : "Ready for the demo.");

  await mongoose.disconnect().catch(() => {});
  process.exit(fails ? 1 : 0);
}

main().catch((error) => {
  console.error("Pre-flight crashed:", error.message);
  process.exit(1);
});