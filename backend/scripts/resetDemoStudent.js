require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Student = require("../models/Student");

const DEMO = {
  studentId: "25-ST-061",
  name: "Lubna Shah",
  email: "lubna@test.com",
  contact: "03221234567",
  password: "Lubna123",
};

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  const raw = Student.collection; // raw access, so old documents are also visible

  // 1. Show every student, so we can see what is wrong
  const all = await raw.find({}).toArray();
  console.table(
    all.map((s) => ({
      studentId: s.studentId,
      rollNumber: s.rollNumber,
      name: s.name,
      email: s.email,
      passwordIsHash: typeof s.password === "string" && s.password.startsWith("$2"),
    }))
  );

  // 2. An old unique index on rollNumber breaks new signups, so drop it
  for (const index of await raw.indexes()) {
    if (index.key && index.key.rollNumber) {
      await raw.dropIndex(index.name);
      console.log("Dropped old index:", index.name);
    }
  }

  // 3. Repair the account (found by ID, or by name "Lubna"), or create it
  const hashed = await bcrypt.hash(DEMO.password, 10);
  const target =
    all.find((s) => s.studentId === DEMO.studentId) || all.find((s) => /lubna/i.test(s.name || ""));

  if (target) {
    const set = { studentId: DEMO.studentId, password: hashed, isActive: true };
    if (!target.email) set.email = DEMO.email;
    if (!target.contact) set.contact = DEMO.contact;
    await raw.updateOne({ _id: target._id }, { $set: set, $unset: { rollNumber: "" } });
    console.log("Existing account repaired.");
  } else {
    await Student.create({ ...DEMO, password: hashed });
    console.log("New account created.");
  }

  console.log("Now log in with 25-ST-061 / Lubna123");
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});