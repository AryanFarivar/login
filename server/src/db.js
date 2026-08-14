import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Allow tests / ephemeral runs to use an in-memory database.
const DB_PATH = process.env.DB_PATH ?? resolve(__dirname, "../data/app.db");

if (DB_PATH !== ":memory:") {
  mkdirSync(dirname(DB_PATH), { recursive: true });
}

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS referral_codes (
    code TEXT PRIMARY KEY,
    discount_percent INTEGER NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    label TEXT
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    plan_id TEXT NOT NULL,
    referral_code TEXT,
    discount_percent INTEGER NOT NULL DEFAULT 0,
    base_price_usd REAL NOT NULL,
    final_price_usd REAL NOT NULL,
    wallet_address TEXT NOT NULL,
    tx_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Seed a few demo referral codes (idempotent).
const seedReferral = db.prepare(
  `INSERT INTO referral_codes (code, discount_percent, label)
   VALUES (@code, @discount, @label)
   ON CONFLICT(code) DO NOTHING`,
);
for (const r of [
  { code: "WELCOME10", discount: 10, label: "Welcome offer" },
  { code: "FRIEND20", discount: 20, label: "Friend referral" },
  { code: "VIP30", discount: 30, label: "VIP partner" },
]) {
  seedReferral.run(r);
}

export default db;
