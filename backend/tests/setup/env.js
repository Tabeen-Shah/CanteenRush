// Fixed settings for the tests. The real .env is never loaded here.
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-not-for-production";
process.env.JWT_EXPIRES_IN = "1d";
process.env.SAFEPAY_WEBHOOK_SECRET = "test-webhook-secret";
process.env.SERVER_PUBLIC_URL = "http://localhost:5000";
