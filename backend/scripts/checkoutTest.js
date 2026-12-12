// Test: logs in as the demo student, starts a Safepay checkout and waits for the webhook to mark it PAID.
const BASE = "http://localhost:5000/api/v1";

async function call(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  return response.json();
}

async function main() {
  const login = await call("/auth/login", {
    method: "POST",
    body: JSON.stringify({ id: "25-ST-061", password: "Lubna123" }),
  });
  if (!login.success) throw new Error("Login failed: " + login.error?.message);
  const auth = { Authorization: `Bearer ${login.data.token}` };

  const menu = await call("/menu", { headers: auth });
  const item = menu.data.items.find((i) => i.isAvailable && i.stockQty >= 1);
  if (!item) throw new Error("No available item with stock in the menu.");
  console.log(`Using item: ${item.itemId} ${item.name} (Rs. ${item.price})`);

  const checkout = await call("/payments/checkout", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ items: [{ itemId: item.itemId, quantity: 1 }] }),
  });
  if (!checkout.success) throw new Error("Checkout failed: " + JSON.stringify(checkout.error));

  const { sessionId, checkoutUrl, total } = checkout.data;
  console.log("Session:", sessionId, "Total: Rs.", total);
  console.log("Open this link and pay:");
  console.log(checkoutUrl);

  // Check the status every 3 seconds for 2 minutes
  for (let i = 0; i < 40; i++) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const status = await call(`/payments/${sessionId}`, { headers: auth });
    console.log("Status:", status.data?.status);
    if (status.data?.status !== "CREATED") break;
  }
}

main().catch((error) => {
  console.error("FAILED:", error.message);
  process.exit(1);
});
