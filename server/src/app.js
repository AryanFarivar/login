import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import db from "./db.js";

const JWT_SECRET = process.env.JWT_SECRET ?? "dev-only-insecure-secret-change-me";
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const COOKIE_NAME = "auth_token";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Subscription plans. Prices are in USD; the checkout is settled on-chain (USDC).
const PLANS = [
  {
    id: "starter",
    name: "Starter",
    priceUsd: 0,
    period: "forever",
    tagline: "Explore AI market research",
    features: ["Daily market briefings", "5 AI insights / day", "Community access"],
    highlighted: false,
  },
  {
    id: "pro",
    name: "Pro",
    priceUsd: 49,
    period: "month",
    tagline: "For active research & analysis",
    features: [
      "Unlimited AI insights",
      "On-chain analytics dashboards",
      "Custom watchlists & alerts",
      "Priority support",
    ],
    highlighted: true,
  },
  {
    id: "elite",
    name: "Elite",
    priceUsd: 149,
    period: "month",
    tagline: "Full research suite for teams",
    features: [
      "Everything in Pro",
      "Team seats (up to 5)",
      "API access",
      "Dedicated research copilot",
    ],
    highlighted: false,
  },
];

const findPlan = (id) => PLANS.find((p) => p.id === id);
const round2 = (n) => Math.round(n * 100) / 100;

export function createApp() {
  const app = express();

  app.use(express.json());
  app.use(cookieParser());
  app.use(
    cors({
      origin: true,
      credentials: true,
    }),
  );

  const publicUser = (row) => ({
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: row.created_at,
  });

  const signToken = (user) =>
    jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, {
      expiresIn: TOKEN_TTL_SECONDS,
    });

  const setAuthCookie = (res, token) =>
    res.cookie(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      maxAge: TOKEN_TTL_SECONDS * 1000,
    });

  const authRequired = (req, res, next) => {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) return res.status(401).json({ error: "Not authenticated" });
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      const row = db.prepare("SELECT * FROM users WHERE id = ?").get(payload.sub);
      if (!row) return res.status(401).json({ error: "Not authenticated" });
      req.user = row;
      next();
    } catch {
      return res.status(401).json({ error: "Invalid or expired session" });
    }
  };

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  app.post("/api/register", (req, res) => {
    const { email, name, password } = req.body ?? {};

    if (!email || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: "A valid email is required." });
    }
    if (!name || name.trim().length < 2) {
      return res.status(400).json({ error: "Name must be at least 2 characters." });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters." });
    }

    const existing = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(email.toLowerCase());
    if (existing) {
      return res.status(409).json({ error: "An account with that email already exists." });
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    const info = db
      .prepare("INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)")
      .run(email.toLowerCase(), name.trim(), passwordHash);

    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(info.lastInsertRowid);
    const token = signToken(row);
    setAuthCookie(res, token);
    return res.status(201).json({ user: publicUser(row) });
  });

  app.post("/api/login", (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email.toLowerCase());
    if (!row || !bcrypt.compareSync(password, row.password_hash)) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const token = signToken(row);
    setAuthCookie(res, token);
    return res.json({ user: publicUser(row) });
  });

  app.get("/api/me", authRequired, (req, res) => {
    res.json({ user: publicUser(req.user) });
  });

  app.post("/api/logout", (_req, res) => {
    res.clearCookie(COOKIE_NAME);
    res.json({ ok: true });
  });

  app.get("/api/plans", (_req, res) => {
    res.json({ plans: PLANS });
  });

  const lookupReferral = (code) => {
    if (!code) return null;
    return db
      .prepare(
        "SELECT code, discount_percent, label FROM referral_codes WHERE code = ? AND active = 1",
      )
      .get(String(code).trim().toUpperCase());
  };

  app.post("/api/referral/validate", (req, res) => {
    const { code } = req.body ?? {};
    if (!code || !String(code).trim()) {
      return res.status(400).json({ error: "Enter a referral code." });
    }
    const row = lookupReferral(code);
    if (!row) {
      return res.status(404).json({
        valid: false,
        error: "That referral code isn't valid or has expired.",
      });
    }
    return res.json({
      valid: true,
      code: row.code,
      discountPercent: row.discount_percent,
      label: row.label,
    });
  });

  app.post("/api/subscription/checkout", authRequired, (req, res) => {
    const { planId, referralCode, walletAddress, txHash } = req.body ?? {};

    const plan = findPlan(planId);
    if (!plan) {
      return res.status(400).json({ error: "Unknown plan selected." });
    }
    if (plan.priceUsd === 0) {
      return res.status(400).json({ error: "The Starter plan is free — no checkout needed." });
    }
    if (!walletAddress || !/^0x[a-fA-F0-9]{40}$/.test(String(walletAddress))) {
      return res.status(400).json({ error: "A connected wallet address is required." });
    }

    let discountPercent = 0;
    let appliedCode = null;
    if (referralCode && String(referralCode).trim()) {
      const row = lookupReferral(referralCode);
      if (!row) {
        return res.status(400).json({ error: "The referral code is no longer valid." });
      }
      discountPercent = row.discount_percent;
      appliedCode = row.code;
    }

    const basePrice = plan.priceUsd;
    const finalPrice = round2(basePrice * (1 - discountPercent / 100));

    // On-chain settlement is simulated here; a real integration would verify
    // the transaction receipt for `txHash` before persisting the subscription.
    const confirmedTx =
      txHash && /^0x[a-fA-F0-9]{6,}$/.test(String(txHash))
        ? String(txHash)
        : "0x" +
          Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

    const info = db
      .prepare(
        `INSERT INTO subscriptions
           (user_id, plan_id, referral_code, discount_percent, base_price_usd, final_price_usd, wallet_address, tx_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        req.user.id,
        plan.id,
        appliedCode,
        discountPercent,
        basePrice,
        finalPrice,
        String(walletAddress),
        confirmedTx,
      );

    const row = db.prepare("SELECT * FROM subscriptions WHERE id = ?").get(info.lastInsertRowid);

    return res.status(201).json({
      subscription: {
        id: row.id,
        plan: { id: plan.id, name: plan.name, period: plan.period },
        referralCode: row.referral_code,
        discountPercent: row.discount_percent,
        basePriceUsd: row.base_price_usd,
        finalPriceUsd: row.final_price_usd,
        walletAddress: row.wallet_address,
        txHash: row.tx_hash,
        status: row.status,
        createdAt: row.created_at,
      },
    });
  });

  app.get("/api/subscriptions", authRequired, (req, res) => {
    const rows = db
      .prepare("SELECT * FROM subscriptions WHERE user_id = ? ORDER BY id DESC")
      .all(req.user.id);
    res.json({ subscriptions: rows });
  });

  return app;
}
