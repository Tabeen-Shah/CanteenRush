require("dotenv").config();

async function main() {
  const { Safepay } = await import("@sfpy/node-sdk");
  const safepay = new Safepay({
    environment: "sandbox",
    apiKey: process.env.SAFEPAY_PUBLIC_KEY,
    v1Secret: process.env.SAFEPAY_SECRET_KEY,
    webhookSecret: process.env.SAFEPAY_WEBHOOK_SECRET || "not-set-yet",
  });

  const { token } = await safepay.payments.create({ amount: 500, currency: "PKR" });
  console.log("Tracker token:", token);

  const url = safepay.checkout.create({
    token,
    orderId: "TEST-1",
    cancelUrl: `${process.env.SERVER_PUBLIC_URL}/cancel`,
    redirectUrl: `${process.env.SERVER_PUBLIC_URL}/return`,
    source: "custom",
    webhooks: true,
  });
  console.log("Open this link in the browser:");
  console.log(url);
}

main().catch((error) => {
  console.error("FAILED:", error?.response?.data ?? error.message ?? error);
  process.exit(1);
});
