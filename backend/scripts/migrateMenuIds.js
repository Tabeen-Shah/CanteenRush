require("dotenv").config();
const mongoose = require("mongoose");
const MenuItem = require("../models/MenuItem");
const OrderItem = require("../models/OrderItem");

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);

  const all = await MenuItem.find().select("itemId").lean();
  const used = new Set(all.map((item) => item.itemId));
  const oldItems = all
    .filter((item) => /^M-\d+$/.test(item.itemId))
    .sort((a, b) => parseInt(a.itemId.slice(2), 10) - parseInt(b.itemId.slice(2), 10));

  let highest = all.reduce((max, item) => {
    const match = /^CR-(\d+)$/.exec(item.itemId);
    return match ? Math.max(max, parseInt(match[1], 10)) : max;
  }, 0);

  const pad = (n) => `CR-${String(n).padStart(3, "0")}`;

  for (const old of oldItems) {
    // Keep the same number when it is free (M-006 -> CR-006), otherwise take the next free number
    let newId = pad(parseInt(old.itemId.slice(2), 10));
    if (used.has(newId)) newId = pad(++highest);
    used.add(newId);
    highest = Math.max(highest, parseInt(newId.slice(3), 10));

    await MenuItem.updateOne({ itemId: old.itemId }, { itemId: newId });
    await OrderItem.updateMany({ itemId: old.itemId }, { itemId: newId }); // old orders keep working
    console.log(`${old.itemId} -> ${newId}`);
  }

  console.log(oldItems.length === 0 ? "Nothing to change." : "Done.");
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});