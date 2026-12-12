// Standard error response used by every endpoint
const sendError = (res, status, code, message, details) =>
  res.status(status).json({ success: false, error: { code, message, details } });

// Turns the Zod problems into a simple list: [{ field, message }]
const issuesToDetails = (error) =>
  error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }));

module.exports = { sendError, issuesToDetails };