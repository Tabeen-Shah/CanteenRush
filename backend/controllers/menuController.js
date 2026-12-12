const fs = require("fs");
const path = require("path");
const { z } = require("zod");
const MenuItem = require("../models/MenuItem");
const { sendError, issuesToDetails } = require("../utils/respond");
const { UPLOAD_DIR } = require("../middleware/uploadImage");

// Deletes a picture file from the disk (only inside our uploads folder)
const removeFile = (imageUrl) => {
  if (imageUrl) fs.unlink(path.join(UPLOAD_DIR, path.basename(imageUrl)), () => {});
};

// ============================ READ (every logged-in user) ============================

// GET /api/v1/menu?category=Fast Food&subCategory=Burgers&search=chick&available=true
exports.getMenu = async (req, res) => {
  const { category, subCategory, search, available } = req.query;
  const filter = {};

  // Only plain text is accepted, so nobody can sneak in database commands
  if (typeof category === "string" && category) filter.category = category;
  if (typeof subCategory === "string" && subCategory) filter.subCategory = subCategory;

  // Students never see a Hidden item (staff can switch an item off, e.g. when the gas is finished)
  if (req.user.role === "student" || available === "true") filter.isAvailable = true;

  if (typeof search === "string" && search.trim()) {
    // Escape special characters, then match the name in any letter case
    const safe = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.name = { $regex: safe, $options: "i" };
  }

  const items = await MenuItem.find(filter).sort({ category: 1, subCategory: 1, name: 1 });

  res.json({ success: true, data: { items } });
};

// GET /api/v1/menu/:itemId
exports.getMenuItem = async (req, res) => {
  const item = await MenuItem.findOne({ itemId: req.params.itemId.toUpperCase() });
  if (!item || (req.user.role === "student" && !item.isAvailable)) {
    return sendError(res, 404, "NOT_FOUND", "Item not found.");
  }

  res.json({ success: true, data: { item } });
};

// ============================ STAFF ONLY: manage the menu ============================

const itemFields = {
  name: z.string().trim().min(2, "Enter the item name.").max(60),
  category: z.string().trim().min(2, "Enter the category.").max(40),
  subCategory: z.string().trim().max(40).optional(),
  description: z.string().trim().max(200).optional(),
  price: z.number().min(1, "Price must be at least 1."),
  stockQty: z.number().int().min(0, "Stock cannot be negative."),
  isPopular: z.boolean().optional(),
};
const createSchema = z.object(itemFields);
const updateSchema = z.object(itemFields).partial(); // for editing, every field is optional

// Next free ID: CR-001, CR-002, CR-003 ...
async function nextItemId() {
  const rows = await MenuItem.find({ itemId: /^CR-\d+$/ }).select("itemId").lean();
  const highest = rows.reduce((max, row) => Math.max(max, parseInt(row.itemId.slice(3), 10)), 0);
  return `CR-${String(highest + 1).padStart(3, "0")}`;
}

// POST /api/v1/menu : add a new product
exports.createItem = async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Please correct the highlighted fields.", issuesToDetails(parsed.error));
  }

  try {
    const item = await MenuItem.create({ itemId: await nextItemId(), ...parsed.data });
    res.status(201).json({ success: true, data: { item } });
  } catch (error) {
    if (error.code === 11000) {
      return sendError(res, 409, "DUPLICATE", "An item with this name already exists.");
    }
    throw error;
  }
};

// PUT /api/v1/menu/:itemId : edit a product (send only the fields that changed)
exports.updateItem = async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Please correct the highlighted fields.", issuesToDetails(parsed.error));
  }
  if (Object.keys(parsed.data).length === 0) {
    return sendError(res, 400, "VALIDATION_ERROR", "Nothing to update.");
  }

  try {
    const item = await MenuItem.findOneAndUpdate(
      { itemId: req.params.itemId.toUpperCase() },
      parsed.data,
      { new: true, runValidators: true }
    );
    if (!item) return sendError(res, 404, "NOT_FOUND", "Item not found.");

    res.json({ success: true, data: { item } });
  } catch (error) {
    if (error.code === 11000) {
      return sendError(res, 409, "DUPLICATE", "An item with this name already exists.");
    }
    throw error;
  }
};

// PATCH /api/v1/menu/:itemId/stock  { "stockQty": 20 } : set or refill the stock
exports.setStock = async (req, res) => {
  const parsed = z.object({ stockQty: z.number().int().min(0) }).safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Stock must be a whole number, 0 or more.");
  }

  const item = await MenuItem.findOneAndUpdate(
    { itemId: req.params.itemId.toUpperCase() },
    { stockQty: parsed.data.stockQty },
    { new: true }
  );
  if (!item) return sendError(res, 404, "NOT_FOUND", "Item not found.");

  res.json({ success: true, data: { item } });
};

// PATCH /api/v1/menu/:itemId/availability  { "isAvailable": false }
exports.setAvailability = async (req, res) => {
  const parsed = z.object({ isAvailable: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, 400, "VALIDATION_ERROR", "Send isAvailable as true or false.");
  }

  const item = await MenuItem.findOneAndUpdate(
    { itemId: req.params.itemId.toUpperCase() },
    { isAvailable: parsed.data.isAvailable },
    { new: true }
  );
  if (!item) return sendError(res, 404, "NOT_FOUND", "Item not found.");

  res.json({ success: true, data: { item } });
};

// POST /api/v1/menu/:itemId/image  (form field "image") : set or replace the picture
exports.setImage = async (req, res) => {
  if (!req.file) {
    return sendError(res, 400, "VALIDATION_ERROR", "Choose a JPG, PNG or WEBP photo.");
  }

  const itemId = req.params.itemId.toUpperCase();
  const old = await MenuItem.findOne({ itemId }).select("imageUrl");
  if (!old) {
    fs.unlink(req.file.path, () => {}); // no product, so the uploaded file is not needed
    return sendError(res, 404, "NOT_FOUND", "Item not found.");
  }

  const item = await MenuItem.findOneAndUpdate(
    { itemId },
    { imageUrl: `/uploads/menu/${req.file.filename}` },
    { new: true }
  );
  removeFile(old.imageUrl); // the old picture is not needed any more

  res.json({ success: true, data: { item } });
};

// DELETE /api/v1/menu/:itemId/image : remove the picture
exports.removeImage = async (req, res) => {
  const itemId = req.params.itemId.toUpperCase();
  const old = await MenuItem.findOne({ itemId }).select("imageUrl");
  if (!old) return sendError(res, 404, "NOT_FOUND", "Item not found.");

  const item = await MenuItem.findOneAndUpdate({ itemId }, { imageUrl: "" }, { new: true });
  removeFile(old.imageUrl);

  res.json({ success: true, data: { item } });
};

// DELETE /api/v1/menu/:itemId : remove a product (and its picture)
exports.deleteItem = async (req, res) => {
  const item = await MenuItem.findOneAndDelete({ itemId: req.params.itemId.toUpperCase() });
  if (!item) return sendError(res, 404, "NOT_FOUND", "Item not found.");

  removeFile(item.imageUrl);
  res.json({ success: true, data: { message: "Item deleted." } });
};