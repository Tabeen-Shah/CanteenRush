const fs = require("fs");
const path = require("path");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const { sendError } = require("../utils/respond");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const FOLDER = "canteenrush";
// Old pictures (saved on the laptop before Cloudinary) are in this folder
const UPLOAD_DIR = path.join(__dirname, "..", "uploads", "menu");

const TYPES = ["image/jpeg", "image/png", "image/webp"];

const upload = multer({
  storage: multer.memoryStorage(), // the photo stays in memory until it is sent to Cloudinary
  limits: { fileSize: 3 * 1024 * 1024 }, // 3 MB
  fileFilter: (req, file, cb) => cb(null, TYPES.includes(file.mimetype)),
});

// Reads the form field "image". Problems are answered in our standard error shape.
function uploadImage(req, res, next) {
  upload.single("image")(req, res, (err) => {
    if (!err) return next();
    const tooBig = err.code === "LIMIT_FILE_SIZE";
    return sendError(res, 400, "BAD_IMAGE", tooBig ? "The photo is too big (maximum 3 MB)." : "Could not read the photo.");
  });
}

// Sends the photo to Cloudinary and returns its full https address
const saveImage = (file) =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder: FOLDER, resource_type: "image" }, (error, result) =>
        error ? reject(error) : resolve(result.secure_url)
      )
      .end(file.buffer);
  });

// Deletes a picture that is not needed any more (on Cloudinary, or an old one on the disk)
const removeFile = (imageUrl) => {
  if (!imageUrl) return;

  if (imageUrl.startsWith("https://res.cloudinary.com/")) {
    // ".../upload/v123/canteenrush/abc.jpg" -> "canteenrush/abc"
    const publicId = imageUrl.match(/\/upload\/(?:v\d+\/)?(.+)\.\w+$/)?.[1];
    if (publicId) {
      cloudinary.uploader.destroy(publicId).catch((err) => console.error("Cloudinary delete failed:", err.message));
    }
    return;
  }

  fs.unlink(path.join(UPLOAD_DIR, path.basename(imageUrl)), () => {});
};

module.exports = { uploadImage, saveImage, removeFile, UPLOAD_DIR };