const mongoose = require("mongoose");
const { z } = require("zod");
const Promo = require("../models/Promo");
const { sendError, issuesToDetails } = require("../utils/respond");
const { saveImage, removeFile } = require("../middleware/uploadImage");

const fieldsSchema = z.object({
  title: z.string().trim().max(40, "The title can have at most 40 letters.").default(""),
  subtitle: z.string().trim().max(80, "The subtitle can have at most 80 letters.").default(""),
});

// Sends the photo to Cloudinary. If that fails, it answers with an error and returns null.
async function uploadPhoto(req, res) {
  try {
    return await saveImage(req.file);
  } catch (err) {
    console.error("Photo upload failed:", err.message);
    sendError(res, 502, "UPLOAD_FAILED", "Could not upload the photo. Please try again.");
    return null;
  }
}

// Finds the promo of :id, or answers 404 and returns null
async function findPromo(req, res) {
  const { id } = req.params;
  const promo = mongoose.isValidObjectId(id) ? await Promo.findById(id) : null;
  if (!promo) {
    sendError(res, 404, "NOT_FOUND", "Deal not found.");
    return null;
  }
  return promo;
}

// GET /api/v1/promos  (students: active deals only; staff with ?all=true: every deal)
exports.listPromos = async (req, res) => {
  const all = req.user.role === "staff" && req.query.all === "true";
  const promos = await Promo.find(all ? {} : { isActive: true }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: { promos } });
};

// POST /api/v1/promos  (form: title, subtitle, image)
exports.createPromo = async (req, res) => {
  const parsed = fieldsSchema.safeParse({ title: req.body?.title, subtitle: req.body?.subtitle });
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Please correct the fields.", issuesToDetails(parsed.error));
  }
  if (!parsed.data.title && !req.file) {
    return sendError(res, 400, "VALIDATION_ERROR", "Add a title or a photo.");
  }

  let imageUrl = "";
  if (req.file) {
    imageUrl = await uploadPhoto(req, res);
    if (!imageUrl) return;
  }

  const promo = await Promo.create({ ...parsed.data, imageUrl });
  res.status(201).json({ success: true, data: { promo } });
};

// POST /api/v1/promos/:id  (form: title, subtitle, image, removeImage)
exports.updatePromo = async (req, res) => {
  const promo = await findPromo(req, res);
  if (!promo) return;

  const parsed = fieldsSchema.safeParse({ title: req.body?.title, subtitle: req.body?.subtitle });
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Please correct the fields.", issuesToDetails(parsed.error));
  }

  const oldImage = promo.imageUrl;
  const removing = !req.file && req.body?.removeImage === "true";
  if (!parsed.data.title && !req.file && (removing || !oldImage)) {
    return sendError(res, 400, "VALIDATION_ERROR", "A deal needs a title or a photo.");
  }

  let imageUrl = removing ? "" : oldImage;
  if (req.file) {
    imageUrl = await uploadPhoto(req, res);
    if (!imageUrl) return;
  }

  promo.title = parsed.data.title;
  promo.subtitle = parsed.data.subtitle;
  promo.imageUrl = imageUrl;
  await promo.save();
  if (imageUrl !== oldImage) removeFile(oldImage); // the old picture is not needed any more

  res.json({ success: true, data: { promo } });
};

// PATCH /api/v1/promos/:id/active  { "isActive": false }
exports.setActive = async (req, res) => {
  const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, "VALIDATION_ERROR", "Send isActive as true or false.");

  const promo = await findPromo(req, res);
  if (!promo) return;
  promo.isActive = parsed.data.isActive;
  await promo.save();

  res.json({ success: true, data: { promo } });
};

// DELETE /api/v1/promos/:id
exports.deletePromo = async (req, res) => {
  const promo = await findPromo(req, res);
  if (!promo) return;

  await promo.deleteOne();
  removeFile(promo.imageUrl);
  res.json({ success: true, data: { message: "Deal deleted." } });
};