// Test database set-up.
// On the developer's computer (backend/.env has MONGODB_URI): every test file uses its own temporary database
// named canteenrush_test_xxxx inside Atlas and drops it at the end. The real "canteenrush" database is never used
// (tests/helpers/db.js refuses to run on any name that does not contain "_test").
// On GitHub Actions (no .env, no secrets): a temporary MongoDB is started in memory and thrown away afterwards.
require("dotenv").config({ quiet: true });

module.exports = async () => {
  if (process.env.MONGODB_URI) {
    process.env.MONGO_TEST_URI = process.env.MONGODB_URI;
    // tests/setup/globalTeardown.js expects a server object with stop()
    globalThis.__MONGO_SERVER__ = { stop: async () => {}, cleanup: async () => {} };
    return;
  }

  const { MongoMemoryServer } = require("mongodb-memory-server");
  const server = await MongoMemoryServer.create({ binary: { version: "7.0.14" } });
  process.env.MONGO_TEST_URI = server.getUri();
  globalThis.__MONGO_SERVER__ = {
    stop: async () => { await server.stop(); },
    cleanup: async () => {},
  };
};
