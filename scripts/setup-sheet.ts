// One-time (safe to re-run) setup of the Google Sheet: adds missing columns and hidden system tabs.
// Usage: npm run setup:sheet   (reads .env.local)
import { pickEnv } from "../src/lib/env";
import { GoogleSheetsApi } from "../src/lib/sheets/api";
import { setupSheet } from "../src/lib/sheets/setup";

process.loadEnvFile(".env.local");
const env = pickEnv(["GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_SERVICE_ACCOUNT_KEY", "SPREADSHEET_ID"]);
const api = GoogleSheetsApi.fromServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_EMAIL, env.GOOGLE_SERVICE_ACCOUNT_KEY, env.SPREADSHEET_ID);

setupSheet(api)
  .then((actions) => console.log(actions.length ? actions.map((a) => `✓ ${a}`).join("\n") : "Sheet already set up — nothing to change."))
  .catch((e) => {
    console.error("Setup failed:", e instanceof Error ? e.message : e);
    process.exit(1);
  });
