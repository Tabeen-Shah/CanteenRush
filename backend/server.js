require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// test route
app.get("/", (req, res) => {
  res.send("API is running...");
});

// All API routes start with /api/v1
app.use("/api/v1/auth", require("./routes/authRoutes"));
app.use("/api/v1/menu", require("./routes/menuRoutes"));
app.use("/api/v1/orders", require("./routes/orderRoutes"));
app.use("/api/v1/notifications", require("./routes/notificationRoutes"));

// Catches any unexpected error and returns it in the standard shape
app.use((err, req, res, next) => {
  console.error(err);
  res
    .status(500)
    .json({ success: false, error: { code: "SERVER_ERROR", message: "Something went wrong." } });
});

// Start server
const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running on port ${PORT}`);
  });
});