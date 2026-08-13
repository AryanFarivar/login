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

  return app;
}
