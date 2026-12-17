const express = require("express");
const { applySecurity } = require("../../middleware/security");

// The same routes as server.js, without the web page and without starting a real server.
// security = true also switches on helmet, the sanitizer and the rate limits.
function buildApp({ security = false } = {}) {
  const app = express();
  app.use(express.json());
  if (security) applySecurity(app);

  app.use("/api/v1/auth", require("../../routes/authRoutes"));
  app.use("/api/v1/menu", require("../../routes/menuRoutes"));
  app.use("/api/v1/orders", require("../../routes/orderRoutes"));
  app.use("/api/v1/notifications", require("../../routes/notificationRoutes"));
  app.use("/api/v1/promos", require("../../routes/promoRoutes"));
  app.use("/api/v1/admin", require("../../routes/adminRoutes"));
  app.use("/api/v1/payments", require("../../routes/paymentRoutes"));

  // Same shape as the error handler of server.js
  app.use((err, req, res, next) => {
    res.status(500).json({ success: false, error: { code: "SERVER_ERROR", message: err.message } });
  });

  return app;
}

module.exports = { buildApp };
