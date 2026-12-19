// Sends the password-reset code by e-mail over HTTPS (Render's free plan blocks the normal e-mail ports).
//
// 1) Gmail API (recommended): the mail is sent from your own Gmail address to ANY student, no domain needed.
//    Settings: GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, MAIL_FROM (your Gmail address)
// 2) Brevo API (fallback, only if the Gmail settings are missing): BREVO_API_KEY, MAIL_FROM
// If nothing is set, the e-mail is skipped (the code is still written in the server log by the controller).

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

const SUBJECT = "Your CanteenRush password reset code";
const bodyText = (name, otp) =>
  `Hello ${name},\n\nYour password reset code is ${otp}. It is valid for 10 minutes.\nIf you did not ask for it, ignore this email.\n\nCanteenRush`;

// Header values must never contain a line break (it would let a user inject extra headers)
const oneLine = (value) => String(value).replace(/[\r\n]+/g, " ").trim();
const base64Url = (buffer) => buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// ---------------- Gmail API ----------------
let cachedToken = { value: null, expiresAt: 0 };

async function getGmailAccessToken() {
  if (cachedToken.value && Date.now() < cachedToken.expiresAt - 60000) return cachedToken.value;

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GMAIL_CLIENT_ID,
      client_secret: process.env.GMAIL_CLIENT_SECRET,
      refresh_token: process.env.GMAIL_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(10000),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || !json.access_token) {
    throw new Error(`Google token answered ${response.status} ${json.error || ""} ${json.error_description || ""}`.trim());
  }
  cachedToken = { value: json.access_token, expiresAt: Date.now() + (json.expires_in || 3600) * 1000 };
  return cachedToken.value;
}

function buildRawMessage(from, to, name, otp) {
  const body = Buffer.from(bodyText(name, otp), "utf8").toString("base64").replace(/(.{76})/g, "$1\r\n");
  const message = [
    `From: CanteenRush <${oneLine(from)}>`,
    `To: ${oneLine(to)}`,
    `Subject: ${SUBJECT}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    body,
  ].join("\r\n");
  return base64Url(Buffer.from(message, "utf8"));
}

async function sendWithGmail(to, name, otp, from) {
  const accessToken = await getGmailAccessToken();
  const response = await fetch(GMAIL_SEND_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ raw: buildRawMessage(from, to, name, otp) }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    if (response.status === 401) cachedToken = { value: null, expiresAt: 0 }; // fetch a new token next time
    const detail = await response.text().catch(() => "");
    throw new Error(`Gmail answered ${response.status} ${detail.slice(0, 200)}`);
  }
}

// ---------------- Brevo API (fallback) ----------------
async function sendWithBrevo(to, name, otp, from) {
  const response = await fetch(BREVO_URL, {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "CanteenRush", email: from },
      to: [{ email: to, name }],
      subject: SUBJECT,
      textContent: bodyText(name, otp),
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Brevo answered ${response.status} ${detail.slice(0, 200)}`);
  }
}

async function sendOtpEmail(to, name, otp) {
  // Read the settings at send time, so a changed Render variable is always picked up
  const from = process.env.MAIL_FROM || process.env.GMAIL_USER;
  const gmailReady =
    process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN;

  if (from && gmailReady) return sendWithGmail(to, name, otp, from);
  if (from && process.env.BREVO_API_KEY) return sendWithBrevo(to, name, otp, from);

  console.log(
    `[mail] email skipped. sender set: ${Boolean(from)}, Gmail settings set: ${Boolean(gmailReady)}, Brevo key set: ${Boolean(process.env.BREVO_API_KEY)}`
  );
}

module.exports = { sendOtpEmail };