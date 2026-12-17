// Jest settings for the CanteenRush backend tests.
// The tests run on a temporary MongoDB that lives only in memory (it never touches Atlas).
module.exports = {
  testEnvironment: "node",
  globalSetup: "<rootDir>/tests/setup/globalSetup.js",
  globalTeardown: "<rootDir>/tests/setup/globalTeardown.js",
  setupFiles: ["<rootDir>/tests/setup/env.js"],
  testMatch: ["<rootDir>/tests/**/*.test.js"],
  testTimeout: 60000, // the first start of the temporary database can be slow
  silent: true, // the server prints many [PAYMENT] lines; hide them in the test report

  // Coverage is measured on the domain logic: controllers, middleware, models, routes and utils.
  // Left out on purpose: photo upload (multer/Cloudinary) and e-mail sending, which talk to outside services.
  collectCoverageFrom: [
    "controllers/**/*.js",
    "middleware/**/*.js",
    "models/**/*.js",
    "routes/**/*.js",
    "utils/**/*.js",
    "!middleware/uploadImage.js",
    "!utils/mailer.js",
  ],
  coverageDirectory: "coverage",
  coverageReporters: ["text", "text-summary", "html"],
};
