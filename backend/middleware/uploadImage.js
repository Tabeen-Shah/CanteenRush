const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const { sendError } = require("../utils/respond");

// Pictures are saved on this laptop, in backend/uploads/menu
const UPLOAD_DIR = path.join(__dirname, "..", "uploads", "menu");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const EXTENSIONS = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    // A random name every time, so a new picture never shows the old cached one
    filename: (req, file, cb) =>
      cb(null, `${crypto.randomBytes(8).toString("hex")}${EXTENSIONS[file.mimetype]}`),
  }),
  limits: { fileSize: 3 * 1024 * 1024 }, // 3 MB
  fileFilter: (req, file, cb) => cb(null, Boolean(EXTENSIONS[file.mimetype])),
});

// Reads the form field "image". Problems are answered in our standard error shape.
function uploadImage(req, res, next) {
  upload.single("image")(req, res, (err) => {
    if (!err) return next();
    const tooBig = err.code === "LIMIT_FILE_SIZE";
    return sendError(res, 400, "BAD_IMAGE", tooBig ? "The photo is too big (maximum 3 MB)." : "Could not read the photo.");
  });
}

// Deletes a picture file from the disk (only inside our uploads folder)
const removeFile = (imageUrl) => {
  if (imageUrl) fs.unlink(path.join(UPLOAD_DIR, path.basename(imageUrl)), () => {});
};

module.exports = { uploadImage, UPLOAD_DIR, removeFile };