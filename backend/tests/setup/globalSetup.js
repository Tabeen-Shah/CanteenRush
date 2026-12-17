// Runs the tests on a temporary database inside Atlas (the real "canteenrush" database is never used).
// Every test file creates its own database named canteenrush_test_xxxx and drops it at the end
// (tests/helpers/db.js refuses to run on any name that does not contain "_test").
require("dotenv").config({ quiet: true });

module.exports = async () => {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing in backend/.env");
  process.env.MONGO_TEST_URI = process.env.MONGODB_URI;
  // tests/setup/globalTeardown.js expects a server object with stop()
  globalThis.__MONGO_SERVER__ = { stop: async () => {}, cleanup: async () => {} };
};