import { test, before, after } from "node:test";
import assert from "node:assert/strict";

// Use an isolated in-memory database for tests.
process.env.DB_PATH = ":memory:";
process.env.JWT_SECRET = "test-secret";

const { createApp } = await import("../src/app.js");

let server;
let baseUrl;

before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(() => {
  server?.close();
});

const post = (path, body, cookie) =>
  fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });

test("health endpoint responds ok", async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.status, "ok");
});

test("register creates a user and sets an auth cookie", async () => {
  const res = await post("/api/register", {
    email: "Alice@Example.com",
    name: "Alice",
    password: "supersecret",
  });
  assert.equal(res.status, 201);
  const json = await res.json();
  assert.equal(json.user.email, "alice@example.com");
  assert.ok(res.headers.get("set-cookie")?.includes("auth_token="));
});

test("duplicate registration is rejected", async () => {
  const res = await post("/api/register", {
    email: "alice@example.com",
    name: "Alice Again",
    password: "supersecret",
  });
  assert.equal(res.status, 409);
});

test("register rejects weak passwords", async () => {
  const res = await post("/api/register", {
    email: "weak@example.com",
    name: "Weak",
    password: "short",
  });
  assert.equal(res.status, 400);
});

test("login succeeds and /me returns the user", async () => {
  const loginRes = await post("/api/login", {
    email: "alice@example.com",
    password: "supersecret",
  });
  assert.equal(loginRes.status, 200);
  const cookie = loginRes.headers.get("set-cookie").split(";")[0];

  const meRes = await fetch(`${baseUrl}/api/me`, { headers: { cookie } });
  assert.equal(meRes.status, 200);
  const me = await meRes.json();
  assert.equal(me.user.email, "alice@example.com");
});

test("login fails with wrong password", async () => {
  const res = await post("/api/login", {
    email: "alice@example.com",
    password: "wrongpassword",
  });
  assert.equal(res.status, 401);
});

test("/me requires authentication", async () => {
  const res = await fetch(`${baseUrl}/api/me`);
  assert.equal(res.status, 401);
});
