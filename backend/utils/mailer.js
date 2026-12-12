const nodemailer = require("nodemailer");

// Email is optional: without GMAIL_USER and GMAIL_APP_PASSWORD only the terminal shows the code
const configured = Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);

const transporter = configured
  ? nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD.replace(/\s/g, ""),
      },
    })
  : null;

async function sendOtpEmail(to, name, otp) {
  if (!transporter) {
    console.log("[mail] Gmail is not set in .env, email skipped.");
    return;
  }
  await transporter.sendMail({
    from: `"CanteenRush" <${process.env.GMAIL_USER}>`,
    to,
    subject: "Your CanteenRush password reset code",
    text: `Hello ${name},\n\nYour password reset code is ${otp}. It is valid for 10 minutes.\nIf you did not ask for it, ignore this email.`,
  });
}

module.exports = { sendOtpEmail };