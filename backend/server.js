require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");
const CheckoutSession = require("./models/CheckoutSession");
const { expireHolds } = require("./controllers/paymentController");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
require("./middleware/security").applySecurity(app);
// Product and deal pictures are public files (the phone loads them like normal images)
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
// The logo used on the payment result page
app.use("/public", express.static(path.join(__dirname, "public")));

// test route
// Health check for the uptime monitor: answers 200 only when the database is connected
app.get("/health", (req, res) => {
  const dbOk = require("mongoose").connection.readyState === 1;
  res.status(dbOk ? 200 : 503).json({
    success: dbOk,
    data: {
      status: dbOk ? "ok" : "degraded",
      database: dbOk ? "connected" : "disconnected",
      uptimeSeconds: Math.round(process.uptime()),
    },
  });
});

app.get("/", (req, res) => {
  res.send("API is running...");
});

// The page Safepay sends the student to: maroon header with a wave edge and the small logo,
// a tick circle on the edge, soft food doodles on the cream body, and the orange waves at the bottom.
// The header color is copied from the logo's own corner pixel, so the logo has no visible box.
// Phone: it opens the app again (deep link). Browser (laptop): it closes its own tab.
// preview = true only shows the page (no jump back), to look at the design.
const returnPage = ({ ok, title, message, appUrl, preview }) => {
  const icon = ok
    ? `<circle cx="50" cy="50" r="48" fill="#FFF8F0" />
       <circle class="ring" cx="50" cy="50" r="46" pathLength="1" transform="rotate(-90 50 50)" />
       <path class="mark" d="M32 52 L45 65 L69 36" pathLength="1" />`
    : `<circle cx="50" cy="50" r="48" fill="#FFF8F0" />
       <circle class="ring ring-soft" cx="50" cy="50" r="46" pathLength="1" transform="rotate(-90 50 50)" />
       <path class="mark" d="M36 36 L64 64 M64 36 L36 64" pathLength="1" />`;

  const button =
    appUrl || preview
      ? `<a class="btn" href="${appUrl || "#"}">Back to the app</a>`
      : `<a class="btn" href="#" onclick="window.close(); return false;">Close this tab</a>`;

  const hint = appUrl
    ? `<p class="hint">Taking you back to CanteenRush...</p>
       <p class="hint late" id="late">If the app did not open, switch back to CanteenRush yourself. Your receipt opens there by itself.</p>`
    : `<p class="hint">You can close this tab and go back to CanteenRush.</p>`;

  const script = preview
    ? ""
    : appUrl
      ? `setTimeout(function () { window.location.replace(${JSON.stringify(appUrl)}); }, 1800);
         setTimeout(function () { var late = document.getElementById("late"); if (late) late.style.display = "block"; }, 3500);`
      : `setTimeout(function () { window.close(); }, 3000);`;

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CanteenRush</title>
  <style>
    :root { --top: #4F060E; }
    * { box-sizing: border-box; }
    html, body { margin: 0; min-height: 100%; background: #FFF8F0; }
    body { min-height: 100vh; font-family: Arial, Helvetica, sans-serif; display: flex; flex-direction: column; }

    /* Maroon header with a wave edge */
    .top { position: relative; z-index: 1; height: 190px; background: var(--top); flex-shrink: 0; }
    .logo { position: absolute; top: 22px; left: 20px; width: 72px; height: auto; animation: rise 0.6s ease-out both; }
    .edge { position: absolute; left: 0; right: 0; bottom: -1px; width: 100%; height: 56px; display: block; }

    /* Food doodles behind the cream body */
    .doodles { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 0; pointer-events: none; }

    .main { position: relative; z-index: 2; flex: 1; display: flex; flex-direction: column; align-items: center;
            text-align: center; padding: 0 24px 130px; }
    .badge { width: 96px; height: 96px; margin-top: -58px; margin-bottom: 6px; }
    .badge svg { width: 100%; height: 100%; overflow: visible; }
    .ring { fill: none; stroke: #FF7A1A; stroke-width: 4; stroke-linecap: round;
            stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw 0.8s ease-in-out 0.15s forwards; }
    .ring-soft { stroke: #F9A04A; }
    .mark { fill: none; stroke: #4F060E; stroke-width: 7; stroke-linecap: round; stroke-linejoin: round;
            stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw 0.55s ease-in-out 0.75s forwards; }
    .content { width: 100%; max-width: 380px; display: flex; flex-direction: column; align-items: center; }
    h1 { color: #4F060E; font-size: 26px; font-weight: 800; margin: 14px 0 8px; animation: rise 0.6s ease-out 1s both; }
    .sub { color: #6B6B6B; font-size: 15px; line-height: 1.55; margin: 0 0 26px; animation: rise 0.6s ease-out 1.1s both; }
    .btn { display: block; width: 100%; background: #4F060E; color: #FFFFFF; border-radius: 12px; padding: 15px 20px;
           font-size: 17px; font-weight: 800; text-decoration: none; animation: rise 0.6s ease-out 1.2s both; }
    .hint { color: #6B6B6B; font-size: 12px; margin: 12px 0 0; }
    .late { display: none; color: #E8590C; font-weight: 700; }
    .waves { position: fixed; z-index: 1; left: 0; right: 0; bottom: 0; width: 100%; height: 90px; pointer-events: none; }
    @keyframes draw { to { stroke-dashoffset: 0; } }
    @keyframes rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
  </style>
</head>
<body>
  <!-- Food doodles: pizza, cup, burger, donut, fork, fries, cookie.
       Pizza and cup sit beside the tick circle (above the title), so they never touch any text. -->
  <svg class="doodles" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <g stroke="#FF7A1A" stroke-width="2.5" opacity="0.28">
      <!-- pizza slice (small, left of the tick) -->
      <g transform="translate(22 196) rotate(-14) scale(0.7)">
        <path d="M0 0 L46 0 L23 54 Z" />
        <path d="M0 0 Q23 -10 46 0" />
        <circle cx="14" cy="14" r="4" /><circle cx="30" cy="16" r="4" /><circle cx="22" cy="34" r="3.5" />
      </g>
      <!-- cup with straw (small, right of the tick) -->
      <g transform="translate(326 198) rotate(8) scale(0.7)">
        <path d="M0 0 h30 l-4 46 h-22 z" />
        <path d="M-3 0 h36" />
        <path d="M15 0 l6 -18 h11" />
      </g>
      <!-- donut -->
      <g transform="translate(318 540)">
        <circle cx="0" cy="0" r="19" /><circle cx="0" cy="0" r="6" />
        <path d="M-10 -12 l4 3 M8 -13 l-3 4 M12 6 l-4 -2" />
      </g>
      <!-- fries -->
      <g transform="translate(290 690) rotate(-6)">
        <path d="M0 22 h32 l-4 36 h-24 z" />
        <path d="M7 22 v-16 M14 22 v-20 M21 22 v-16 M28 22 v-10" />
      </g>
    </g>
    <g stroke="#4F060E" stroke-width="2.5" opacity="0.16">
      <!-- burger -->
      <g transform="translate(58 580) rotate(6)">
        <path d="M0 16 a24 15 0 0 1 48 0 z" />
        <path d="M-3 23 q6 -5 12 0 t12 0 t12 0 t12 0" />
        <path d="M2 31 h44 v5 a4 4 0 0 1 -4 4 h-36 a4 4 0 0 1 -4 -4 z" />
        <path d="M14 8 v1 M24 5 v1 M34 8 v1" />
      </g>
      <!-- fork -->
      <g transform="translate(190 628) rotate(10)">
        <path d="M0 0 v18 M7 0 v18 M14 0 v18 M0 18 q7 9 14 0 M7 27 v38" />
      </g>
      <!-- cookie -->
      <g transform="translate(120 690)">
        <circle cx="0" cy="0" r="16" />
        <circle cx="-5" cy="-4" r="2" /><circle cx="6" cy="-6" r="2" /><circle cx="3" cy="6" r="2" /><circle cx="-7" cy="7" r="1.8" />
      </g>
      <!-- small stars and dots -->
      <path d="M368 470 v14 M361 477 h14" />
      <path d="M24 520 v14 M17 527 h14" />
      <path d="M240 580 v14 M233 587 h14" />
      <circle cx="372" cy="620" r="5" /><circle cx="22" cy="720" r="5" /><circle cx="200" cy="740" r="4" />
    </g>
  </svg>

  <div class="top">
    <img class="logo" id="logo" src="/public/logo-dark.png" alt="CanteenRush" onerror="this.style.display='none'" />
    <svg class="edge" viewBox="0 0 400 56" preserveAspectRatio="none">
      <path d="M0 56 L0 30 C60 4 110 4 170 26 S300 52 400 14 L400 56 Z" fill="#FFF8F0" />
    </svg>
  </div>

  <div class="main">
    <div class="badge"><svg viewBox="0 0 100 100">${icon}</svg></div>
    <div class="content">
      <h1>${title}</h1>
      <p class="sub">${message}</p>
      ${button}
      ${hint}
    </div>
  </div>

  <svg class="waves" viewBox="0 0 400 90" preserveAspectRatio="none">
    <path d="M0 35 C80 5 145 20 220 38 S340 48 400 25 L400 90 L0 90 Z" fill="#F9A04A" opacity="0.5" />
    <path d="M0 48 C80 25 155 48 230 48 S340 35 400 45 L400 90 L0 90 Z" fill="#FF7A1A" opacity="0.8" />
    <path d="M0 62 C90 48 160 68 240 60 S350 55 400 62 L400 90 L0 90 Z" fill="#E8590C" />
  </svg>

  <script>
    // Copy the logo's own corner color to the header (exact same shade, no visible box)
    (function () {
      var img = document.getElementById("logo");
      function paint() {
        try {
          var canvas = document.createElement("canvas");
          canvas.width = 1;
          canvas.height = 1;
          var ctx = canvas.getContext("2d");
          ctx.drawImage(img, 2, 2, 1, 1, 0, 0, 1, 1);
          var d = ctx.getImageData(0, 0, 1, 1).data;
          if (d[3] > 200) {
            document.documentElement.style.setProperty("--top", "rgb(" + d[0] + "," + d[1] + "," + d[2] + ")");
          }
        } catch (e) {}
      }
      if (img.complete && img.naturalWidth) paint();
      else img.addEventListener("load", paint);
    })();
  </script>
  <script>${script}</script>
</body>
</html>`;
};

// Safepay adds ?order_id=<our session ID>, so we know which app address to send the student to.
// If Safepay sends no order_id (for example on Cancel), the latest phone payment of the last 15 minutes is used.
async function appAddressOf(req) {
  const sessionId = String(req.query.order_id || "").toUpperCase();
  if (sessionId) {
    const session = await CheckoutSession.findOne({ sessionId }).select("returnUrl").lean();
    return session?.returnUrl || "";
  }
  const latest = await CheckoutSession.findOne({
    returnUrl: { $ne: "" },
    createdAt: { $gt: new Date(Date.now() - 15 * 60 * 1000) },
  })
    .sort({ createdAt: -1 })
    .select("returnUrl")
    .lean();
  return latest?.returnUrl || "";
}

app.get("/return", async (req, res) => {
  const preview = req.query.preview === "1";
  const appUrl = preview ? "" : await appAddressOf(req);
  res.send(
    returnPage({
      ok: true,
      title: "Payment Successful",
      message: "Thank you! Your receipt is ready in CanteenRush.",
      appUrl,
      preview,
    })
  );
});

app.get("/cancel", async (req, res) => {
  const preview = req.query.preview === "1";
  const appUrl = preview ? "" : await appAddressOf(req);
  res.send(
    returnPage({
      ok: false,
      title: "Payment Cancelled",
      message: "Nothing was charged. You can go back to CanteenRush.",
      appUrl,
      preview,
    })
  );
});

// All API routes start with /api/v1
app.use("/api/v1/auth", require("./routes/authRoutes"));
app.use("/api/v1/menu", require("./routes/menuRoutes"));
app.use("/api/v1/orders", require("./routes/orderRoutes"));
app.use("/api/v1/notifications", require("./routes/notificationRoutes"));
app.use("/api/v1/promos", require("./routes/promoRoutes"));
app.use("/api/v1/admin", require("./routes/adminRoutes"));
app.use("/api/v1/payments", require("./routes/paymentRoutes"));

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

  // Stock held for a payment that never came goes back after 5 minutes.
  // Runs once at start (holds left over from a restart) and then every 30 seconds.
  const releaseHolds = () => expireHolds().catch((err) => console.error("expireHolds failed:", err));
  releaseHolds();
  setInterval(releaseHolds, 30 * 1000);
});