const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const { sendError } = require("../utils/respond");

// ---------- 1. Input sanitizing (OWASP A03: Injection) ----------
// A request like { "studentId": { "$ne": "" } } can fool a MongoDB query (NoSQL injection).
// We remove every key that starts with "$" or contains "." and the keys used for prototype pollution.
const isBadKey = (key) =>
  key.startsWith("$") || key.includes(".") || key === "__proto__" || key === "constructor" || key === "prototype";

function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value)) {
      if (!isBadKey(key)) out[key] = clean(value[key]);
    }
    return out;
  }
  return value;
}

function sanitizeInput(req, res, next) {
  // Safepay's webhook signature is checked on the exact data it sent, so we leave that one untouched
  if (req.path.startsWith("/api/v1/payments/webhook")) return next();

  if (req.body && typeof req.body === "object") req.body = clean(req.body);
  // In Express 5 req.query can only be replaced, not changed in place
  Object.defineProperty(req, "query", { value: clean({ ...req.query }), writable: true, configurable: true });
  next();
}

// ---------- 2. Rate limits (OWASP A07: Authentication failures, brute force) ----------
function limiter({ windowMs, limit, message, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests, // true = only wrong attempts are counted, so a class of students on one Wi-Fi is not blocked
    standardHeaders: true, // sends the RateLimit-* headers
    legacyHeaders: false,
    handler: (req, res) => sendError(res, 429, "TOO_MANY_REQUESTS", message),
  });
}

const MINUTE = 60 * 1000;

const loginLimiter = limiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
  message: "Too many login attempts. Please wait 15 minutes and try again.",
});
const signupLimiter = limiter({
  windowMs: 60 * MINUTE,
  limit: 20,
  message: "Too many sign-ups from this network. Please try again later.",
});
const forgotLimiter = limiter({
  windowMs: 15 * MINUTE,
  limit: 5,
  message: "Too many reset requests. Please wait 15 minutes and try again.",
});
const otpLimiter = limiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true, // stops guessing the 6-digit code
  message: "Too many wrong codes. Please wait 15 minutes and try again.",
});
const resetLimiter = limiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  message: "Too many attempts. Please wait 15 minutes and try again.",
});
// A wide safety net for the whole API (the app asks the server for the payment status every 3 seconds, so it is generous)
const apiLimiter = rateLimit({
  windowMs: 15 * MINUTE,
  limit: 1500,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path.startsWith("/payments/webhook"), // Safepay's own calls are never blocked
  handler: (req, res) => sendError(res, 429, "TOO_MANY_REQUESTS", "Too many requests. Please slow down."),
});

// ---------- 3. One function that switches everything on ----------
// Call it in server.js right after app.use(express.json()).
function applySecurity(app) {
  // Render sits in front of the server, so this makes req.ip the student's real address
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  // Security headers (OWASP A05: Misconfiguration).
  // CSP and COOP are off because the payment result page uses its own small script and closes itself;
  // cross-origin pictures stay allowed so the web panels can show the menu photos.
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  app.use(sanitizeInput);

  app.use("/api/v1/auth/login", loginLimiter);
  app.use("/api/v1/auth/register", signupLimiter);
  app.use("/api/v1/auth/forgot-password", forgotLimiter);
  app.use("/api/v1/auth/verify-otp", otpLimiter);
  app.use("/api/v1/auth/reset-password", resetLimiter);
  app.use("/api/v1", apiLimiter);
}

module.exports = { applySecurity, sanitizeInput, clean };