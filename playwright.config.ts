import { defineConfig } from "@playwright/test";
import { randomBytes } from "node:crypto";
const baseURL = "http://127.0.0.1:3487";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 60000,
  use: { baseURL, trace: "retain-on-failure", reducedMotion: "reduce", launchOptions: { args: ["--enable-unsafe-swiftshader"] } },
  webServer: {
    command: "npm run start -- -H 127.0.0.1 -p 3487",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      APP_URL: baseURL,
      APP_ENV: "development",
      PGLITE_DIR: ":memory:",
      DATABASE_URL: "",
      AUTH_PROVIDER: "dev",
      SESSION_SECRET: randomBytes(32).toString("hex"),
      ANTHROPIC_API_KEY: "",
      GEMINI_API_KEY: "",
      RAZORPAY_KEY_ID: "",
      RAZORPAY_KEY_SECRET: "",
      RESEND_API_KEY: "",
      WHATSAPP_ACCESS_TOKEN: "",
      GSC_ACCESS_TOKEN: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      CRON_SECRET: "test-only",
    },
  },
});
