require("dotenv").config();
const mongoose = require("mongoose");
const MenuItem = require("../models/MenuItem");

// Same items as the dummy data in the mobile app (src/data/menuData.ts)
const items = [
  { itemId: "M-001", name: "Chicken Burger", category: "Fast Food", subCategory: "Burgers", price: 260, stockQty: 12, isPopular: true },
  { itemId: "M-002", name: "Beef Burger", category: "Fast Food", subCategory: "Burgers", price: 300, stockQty: 4 },
  { itemId: "M-003", name: "Chicken Pizza", category: "Fast Food", subCategory: "Pizza", price: 380, stockQty: 8, isPopular: true },
  { itemId: "M-004", name: "Vegetable Pizza", category: "Fast Food", subCategory: "Pizza", price: 300, stockQty: 0 },
  { itemId: "M-005", name: "Club Sandwich", category: "Fast Food", subCategory: "Sandwiches", price: 220, stockQty: 15 },
  { itemId: "M-006", name: "Chicken Biryani", category: "Desi", subCategory: "Biryani", price: 450, stockQty: 20, isPopular: true },
  { itemId: "M-007", name: "Seekh Kebab", category: "Desi", subCategory: "Kebab", price: 350, stockQty: 6 },
  { itemId: "M-008", name: "Garlic Naan", category: "Desi", subCategory: "Naan", price: 60, stockQty: 30 },
  { itemId: "M-009", name: "Pepsi (500ml)", category: "Drinks", subCategory: "Cold Drinks", price: 120, stockQty: 40, isPopular: true },
  { itemId: "M-010", name: "Mango Juice", category: "Drinks", subCategory: "Juices", price: 150, stockQty: 3 },
  { itemId: "M-011", name: "Lays Chips", category: "Snacks", subCategory: "Chips", price: 80, stockQty: 25 },
  { itemId: "M-012", name: "Chocolate Biscuits", category: "Snacks", subCategory: "Biscuits", price: 50, stockQty: 18 },
];

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);

  // Insert a new item, or update it if the same itemId already exists
  for (const item of items) {
    await MenuItem.updateOne({ itemId: item.itemId }, { $set: item }, { upsert: true });
  }

  console.log(`Menu seeded: ${items.length} items`);
  await mongoose.disconnect();
}

seed().catch((error) => {
  console.error("Seeding failed:", error.message);
  process.exit(1);
});