require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Admin = require("../models/Admin");
const Staff = require("../models/Staff");

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);

  // Test admin (created only if it does not exist yet)
  if (!(await Admin.findOne({ adminId: "ADM-001" }))) {
    await Admin.create({
      adminId: "ADM-001",
      name: "Admin",
      contact: "03000000000",
      password: await bcrypt.hash("Admin1234", 10),
    });
    console.log("Admin created: ADM-001 / Admin1234");
  }

  // Test staff member
  if (!(await Staff.findOne({ staffId: "STF-482" })))
     {
        await Staff.create({
      staffId: "STF-482",
      name: "Test Staff",
      idCardNumber: "1234567890123",
      contact: "03111111111",
      email: "staff@test.com",
      age: 25,
      address: "Canteen counter",
      password: await bcrypt.hash("Staff1234", 10),
    });
    
    console.log("Staff created: STF-482 / Staff1234");
  }

  await mongoose.disconnect();
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});