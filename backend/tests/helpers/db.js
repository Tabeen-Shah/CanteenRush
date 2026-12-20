const crypto = require("crypto");
const mongoose = require("mongoose");

// Every test file gets its own empty database inside the temporary MongoDB
async function connect() {
  const uri = process.env.MONGO_TEST_URI;
  if (!uri) throw new Error("MONGO_TEST_URI is missing. Run the tests with: npm test");

  const dbName = `canteenrush_test_${crypto.randomBytes(4).toString("hex")}`;
  // Under Jest the driver cannot load the "os" module by itself and would send empty client information,
  // which a real MongoDB server refuses. Giving it the module here fixes that (tests only, not the live server).
  const options = { dbName };
  try {
    await mongoose.connect(uri, { ...options, runtimeAdapters: { os: require("os") } });
  } catch (err) {
    // An older driver does not know this option: connect without it
    if (!/runtimeadapters/i.test(String(err && err.message))) throw err;
    await mongoose.connect(uri, options);
  }

  // Safety guard: never run against a database that is not a test database
  if (!mongoose.connection.name.includes("_test")) {
    throw new Error("Refusing to run: this is not a test database.");
  }

  // Build the unique indexes first, so the duplicate checks behave like the real database
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
}

// Empties every collection but keeps the indexes
async function clear() {
  for (const collection of Object.values(mongoose.connection.collections)) {
    await collection.deleteMany({});
  }
}

async function disconnect() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

module.exports = { connect, clear, disconnect };
