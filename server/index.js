
import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import bcrypt from "bcryptjs";
import { createClient } from "@libsql/client";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import rateLimit from "express-rate-limit";

const app = express();
const PORT = process.env.PORT || 4000;

for (const key of ["TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN", "SESSION_SECRET"]) {
  if (!process.env[key]) throw new Error(`Missing environment variable: ${key}`);
}

const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});

const allowedOrigins = (
  process.env.CLIENT_ORIGINS ||
  "http://localhost:5173,http://localhost:5174"
).split(",").map(x => x.trim()).filter(Boolean);

app.set("trust proxy", 1);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error("Origin not allowed"));
  },
  credentials: true
}));

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

const COOKIE_NAME = "schedix_session";
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  path: "/"
};

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

function hashToken(token) {
  return createHmac("sha256", process.env.SESSION_SECRET)
    .update(token)
    .digest("hex");
}

function setSessionCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    ...cookieOptions,
    maxAge: 30 * 24 * 60 * 60 * 1000
  });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions);
}

async function initializeDatabase() {
  await db.batch([
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
    `CREATE TABLE IF NOT EXISTS user_data (
      user_id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`
  ], "write");

  console.log("Schedix database initialized.");
}

app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    const origin = req.get("origin");
    if (!origin || !allowedOrigins.includes(origin)) {
      return res.status(403).json({ error: "Request origin not allowed." });
    }
  }
  next();
});


async function authenticate(req, res, next) {
  try {
    const token = req.cookies[COOKIE_NAME];

    if (!token) {
      return res.status(401).json({ error: "Please log in." });
    }

    const tokenHash = hashToken(token);

    const result = await db.execute({
      sql: `SELECT sessions.user_id, sessions.expires_at,
                   users.email, users.name
            FROM sessions
            JOIN users ON users.id = sessions.user_id
            WHERE sessions.token_hash = ?`,
      args: [tokenHash]
    });

    const session = result.rows[0];

    if (!session || Number(session.expires_at) < Date.now()) {
      await db.execute({
        sql: "DELETE FROM sessions WHERE token_hash = ?",
        args: [tokenHash]
      });

      clearSessionCookie(res);

      return res.status(401).json({
        error: "Session expired. Please log in again."
      });
    }

    // Extend the session by another 30 days.
    const newExpiry = Date.now() + 30 * 24 * 60 * 60 * 1000;

    await db.execute({
      sql: "UPDATE sessions SET expires_at = ? WHERE token_hash = ?",
      args: [newExpiry, tokenHash]
    });

    // Renew the browser's persistent session cookie.
    setSessionCookie(res, token);

    req.user = {
      id: session.user_id,
      email: session.email,
      name: session.name
    };

    req.tokenHash = tokenHash;

    next();
  } catch (error) {
    next(error);
  }
}


app.get("/api/health", async (req, res, next) => {
  try {
    await db.execute("SELECT 1");
    res.json({ status: "ok", database: "connected", app: "Schedix" });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/register", authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const name = String(req.body.name || "").trim().slice(0, 80);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }
    if (password.length < 10 || password.length > 128) {
      return res.status(400).json({
        error: "Password must contain between 10 and 128 characters."
      });
    }

    const existing = await db.execute({
      sql: "SELECT id FROM users WHERE email = ?",
      args: [email]
    });
    if (existing.rows.length) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const userId = randomUUID();
    const passwordHash = await bcrypt.hash(password, 12);

    await db.execute({
      sql: "INSERT INTO users (id, email, password_hash, name) VALUES (?, ?, ?, ?)",
      args: [userId, email, passwordHash, name]
    });

    await db.execute({
      sql: "INSERT INTO user_data (user_id, data_json) VALUES (?, ?)",
      args: [userId, "{}"]
    });

    const token = randomBytes(32).toString("hex");
    const tokenHash = hashToken(token);

    await db.execute({
      sql: "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
      args: [tokenHash, userId, Date.now() + 30 * 24 * 60 * 60 * 1000]
    });

    setSessionCookie(res, token);
    res.status(201).json({ user: { id: userId, email, name } });
  } catch (error) {
    if (error.message?.includes("UNIQUE")) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    next(error);
  }
});

app.post("/api/auth/login", authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    const result = await db.execute({
      sql: "SELECT id, email, password_hash, name FROM users WHERE email = ?",
      args: [email]
    });

    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: "Incorrect email or password." });
    }

    const token = randomBytes(32).toString("hex");
    const tokenHash = hashToken(token);

    await db.execute({
      sql: "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
      args: [tokenHash, user.id, Date.now() + 30 * 24 * 60 * 60 * 1000]
    });

    setSessionCookie(res, token);
    res.json({ user: { id: user.id, email: user.email, name: user.name } });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/me", authenticate, (req, res) => {
  res.json({ user: req.user });
});

app.post("/api/auth/logout", authenticate, async (req, res, next) => {
  try {
    await db.execute({
      sql: "DELETE FROM sessions WHERE token_hash = ?",
      args: [req.tokenHash]
    });
    clearSessionCookie(res);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

app.get("/api/data", authenticate, async (req, res, next) => {
  try {
    const result = await db.execute({
      sql: "SELECT data_json FROM user_data WHERE user_id = ?",
      args: [req.user.id]
    });
    res.json({ data: result.rows[0] ? JSON.parse(result.rows[0].data_json) : {} });
  } catch (error) {
    next(error);
  }
});

app.put("/api/data", authenticate, async (req, res, next) => {
  try {
    const data = req.body.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return res.status(400).json({ error: "Invalid data format." });
    }

    const json = JSON.stringify(data);
    if (Buffer.byteLength(json, "utf8") > 900000) {
      return res.status(413).json({ error: "Data is too large." });
    }

    await db.execute({
      sql: `INSERT INTO user_data (user_id, data_json, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(user_id) DO UPDATE SET
              data_json = excluded.data_json,
              updated_at = CURRENT_TIMESTAMP`,
      args: [req.user.id, json]
    });

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

app.use((error, req, res, next) => {
  console.error("API error:", error.message);
  if (res.headersSent) return next(error);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

async function start() {
  await initializeDatabase();
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Schedix API running on port ${PORT}`);
  });
}

start().catch(error => {
  console.error("Unable to start Schedix API:", error);
  process.exit(1);
});
