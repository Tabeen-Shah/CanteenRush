// Lets the request through only if the logged-in user has one of the given roles
module.exports = function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ success: false, error: { code: "FORBIDDEN", message: "You are not allowed to do this." } });
    }
    next();
  };
};