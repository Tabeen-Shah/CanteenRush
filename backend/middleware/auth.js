const jwt = require("jsonwebtoken");

// Checks the token sent by the app in the header: Authorization: Bearer <token>
module.exports = function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res
      .status(401)
      .json({ success: false, error: { code: "NO_TOKEN", message: "Please log in first." } });
  }

  try {
    // Throws an error if the token is fake or expired
    req.user = jwt.verify(token, process.env.JWT_SECRET); // { id, role }
    next();
  } catch (error) {
    res
      .status(401)
      .json({ success: false, error: { code: "INVALID_TOKEN", message: "Session expired. Log in again." } });
  }
};  