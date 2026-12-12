const { z } = require("zod");

// Shared validation rules (written once, used by every controller)
const nameRule = z
  .string()
  .trim()
  .regex(/^[A-Za-z][A-Za-z .'-]{2,}$/, "Enter the full name (letters only).");
const contactRule = z
  .string()
  .trim()
  .regex(/^03\d{9}$/, "Enter an 11-digit number starting with 03.");
const passwordRule = z
  .string()
  .regex(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/, "At least 8 characters, with a letter and a number.");

// The cart of an order: item IDs and quantities
const itemsRule = z
  .array(
    z.object({
      itemId: z.string().trim().toUpperCase().min(1),
      quantity: z.number().int().min(1).max(100),
    })
  )
  .min(1, "The cart is empty.")
  .max(30);

module.exports = { nameRule, contactRule, passwordRule, itemsRule };