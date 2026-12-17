// Sends the password-reset code by e-mail through the Brevo HTTP API (port 443).
// Render's free plan blocks the normal SMTP ports, so Gmail/nodemailer cannot be used there.
// Needs BREVO_API_KEY. The sender is GMAIL_USER, and it must be a verified sender in Brevo.

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const page = (name, otp) => `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#FFF8F0;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:420px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #eadfd3;">
    <div style="background:#4F060E;padding:18px 24px;color:#ffffff;font-size:20px;font-weight:bold;">CanteenRush</div>
    <div style="padding:24px;color:#333333;">
      <p style="margin:0 0 12px;">Hello ${escapeHtml(name)},</p>
      <p style="margin:0 0 16px;">Use this code to reset your password:</p>
      <div style="text-align:center;font-size:34px;font-weight:bold;letter-spacing:8px;color:#4F060E;background:#FFF8F0;border-radius:10px;padding:14px 0;">${escapeHtml(otp)}</div>
      <p style="margin:16px 0 0;color:#6B6B6B;font-size:13px;">The code works for 10 minutes. If you did not ask for it, you can ignore this e-mail.</p>
    </div>
  </div>
</body>
</html>`;

async function sendOtpEmail(to, name, otp) {
  const apiKey = process.env.BREVO_API_KEY;
  const sender = process.env.GMAIL_USER; // the verified sender in Brevo
  if (!apiKey || !sender) throw new Error("BREVO_API_KEY or GMAIL_USER is missing");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        sender: { name: "CanteenRush", email: sender },
        to: [{ email: to, name }],
        subject: "Your CanteenRush password reset code",
        htmlContent: page(name, otp),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Brevo answered ${response.status}: ${detail}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { sendOtpEmail };