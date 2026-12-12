const fs = require("fs");
const mongoose = require("mongoose");
const { z } = require("zod");
const Promo = require("../models/Promo");
const { sendError, issuesToDetails } = require("../utils/respond");
const { removeFile } = require("../middleware/uploadImage");

const fieldsSchema = z.object({
  title: z.string().trim().max(40, "The title can have at most 40 letters.").default(""),
  subtitle: z.string().trim().max(80, "The subtitle can have at most 80 letters.").default(""),
});

const imagePath = (file) => `/uploads/menu/${file.filename}`;
// An uploaded file that we do not keep (the request failed)
const discardUpload = (req) => {
  if (req.file) fs.unlink(req.file.path, () => {});
};

// Finds the promo of :id, or answers 404 and returns null
async function findPromo(req, res) {
  const { id } = req.params;
  const promo = mongoose.isValidObjectId(id) ? await Promo.findById(id) : null;
  if (!promo) {
    discardUpload(req);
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
    discardUpload(req);
    return sendError(res, 400, "VALIDATION_ERROR", "Please correct the fields.", issuesToDetails(parsed.error));
  }
  if (!parsed.data.title && !req.file) {
    return sendError(res, 400, "VALIDATION_ERROR", "Add a title or a photo.");
  }

  const promo = await Promo.create({ ...parsed.data, imageUrl: req.file ? imagePath(req.file) : "" });
  res.status(201).json({ success: true, data: { promo } });
};

// POST /api/v1/promos/:id  (form: title, subtitle, image, removeImage)
exports.updatePromo = async (req, res) => {
  const promo = await findPromo(req, res);
  if (!promo) return;

  const parsed = fieldsSchema.safeParse({ title: req.body?.title, subtitle: req.body?.subtitle });
  if (!parsed.success) {
    discardUpload(req);
    return sendError(res, 400, "VALIDATION_ERROR", "Please correct the fields.", issuesToDetails(parsed.error));
  }

  const oldImage = promo.imageUrl;
  let imageUrl = oldImage;
  if (req.file) imageUrl = imagePath(req.file);
  else if (req.body?.removeImage === "true") imageUrl = "";

  if (!parsed.data.title && !imageUrl) {
    discardUpload(req);
    return sendError(res, 400, "VALIDATION_ERROR", "A deal needs a title or a photo.");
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