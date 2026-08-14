import { test, before, after } from "node:test";
import assert from "node:assert/strict";

process.env.DB_PATH = ":memory:";
process.env.JWT_SECRET = "test-secret";

const { createApp } = await import("../src/app.js");

let server;
let baseUrl;
let cookie;

const post = (path, body, withCookie) =>
  fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(withCookie && cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });

before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });

  const reg = await post("/api/register", {
    email: "sub@example.com",
    name: "Sub Scriber",
    password: "password123",
  });
  cookie = reg.headers.get("set-cookie").split(";")[0];
});

after(() => server?.close());

test("GET /api/plans returns the plan catalog", async () => {
  const res = await fetch(`${baseUrl}/api/plans`);
  assert.equal(res.status, 200);
  const { plans } = await res.json();
  assert.ok(Array.isArray(plans));
  assert.equal(plans.length, 3);
  assert.ok(plans.find((p) => p.id === "pro"));
});

test("referral validation accepts a seeded code", async () => {
  const res = await post("/api/referral/validate", { code: "welcome10" });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.valid, true);
  assert.equal(json.code, "WELCOME10");
  assert.equal(json.discountPercent, 10);
});

test("referral validation rejects an unknown code", async () => {
  const res = await post("/api/referral/validate", { code: "NOPE999" });
  assert.equal(res.status, 404);
  const json = await res.json();
  assert.equal(json.valid, false);
});

test("checkout requires authentication", async () => {
  const res = await post("/api/subscription/checkout", {
    planId: "pro",
    walletAddress: "0x" + "a".repeat(40),
  });
  assert.equal(res.status, 401);
});

test("checkout without referral charges full price", async () => {
  const res = await post(
    "/api/subscription/checkout",
    { planId: "pro", walletAddress: "0x" + "b".repeat(40) },
    true,
  );
  assert.equal(res.status, 201);
  const { subscription } = await res.json();
  assert.equal(subscription.basePriceUsd, 49);
  assert.equal(subscription.finalPriceUsd, 49);
  assert.equal(subscription.discountPercent, 0);
  assert.match(subscription.txHash, /^0x[a-f0-9]{64}$/);
});

test("checkout applies referral discount", async () => {
  const res = await post(
    "/api/subscription/checkout",
    { planId: "pro", referralCode: "VIP30", walletAddress: "0x" + "c".repeat(40) },
    true,
  );
  assert.equal(res.status, 201);
  const { subscription } = await res.json();
  assert.equal(subscription.discountPercent, 30);
  assert.equal(subscription.finalPriceUsd, 34.3); // 49 * 0.7
  assert.equal(subscription.referralCode, "VIP30");
});

test("checkout rejects an invalid wallet address", async () => {
  const res = await post(
    "/api/subscription/checkout",
    { planId: "pro", walletAddress: "not-a-wallet" },
    true,
  );
  assert.equal(res.status, 400);
});

test("checkout rejects the free plan", async () => {
  const res = await post(
    "/api/subscription/checkout",
    { planId: "starter", walletAddress: "0x" + "d".repeat(40) },
    true,
  );
  assert.equal(res.status, 400);
});

test("subscriptions are listed for the user", async () => {
  const res = await fetch(`${baseUrl}/api/subscriptions`, { headers: { cookie } });
  assert.equal(res.status, 200);
  const { subscriptions } = await res.json();
  assert.ok(subscriptions.length >= 2);
});
