import assert from "node:assert/strict";
import test from "node:test";
import { ziinaClientIp } from "./payments";
import { getStore, resetStoreForTests } from "./store";
import { handleAcademyApi } from "./http";

test("production academy refuses to start without the database env", async () => {
  const env = process.env as Record<string, string | undefined>;
  const previous = {
    NODE_ENV: env.NODE_ENV,
    ACADEMY_SERVER: env.ACADEMY_SERVER,
    ACADEMY_DATABASE_URL: env.ACADEMY_DATABASE_URL,
    ACADEMY_SUPABASE_URL: env.ACADEMY_SUPABASE_URL,
    ACADEMY_SUPABASE_SERVICE_ROLE_KEY: env.ACADEMY_SUPABASE_SERVICE_ROLE_KEY,
    ACADEMY_DB_DRIVER: env.ACADEMY_DB_DRIVER,
    ACADEMY_STORE: env.ACADEMY_STORE,
  };
  env.NODE_ENV = "production";
  env.ACADEMY_SERVER = "1";
  delete env.ACADEMY_DATABASE_URL;
  delete env.ACADEMY_SUPABASE_URL;
  delete env.ACADEMY_SUPABASE_SERVICE_ROLE_KEY;
  delete env.ACADEMY_DB_DRIVER;
  delete env.ACADEMY_STORE;
  resetStoreForTests();
  try {
    await assert.rejects(() => getStore(), /ACADEMY_DATABASE_URL/);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
    resetStoreForTests();
  }
});

test("ACADEMY_DB_DRIVER=postgres reads ACADEMY_DATABASE_URL", async () => {
  const env = process.env as Record<string, string | undefined>;
  const previous = {
    NODE_ENV: env.NODE_ENV,
    ACADEMY_SERVER: env.ACADEMY_SERVER,
    ACADEMY_DATABASE_URL: env.ACADEMY_DATABASE_URL,
    ACADEMY_DB_DRIVER: env.ACADEMY_DB_DRIVER,
    ACADEMY_STORE: env.ACADEMY_STORE,
  };
  env.NODE_ENV = "development";
  delete env.ACADEMY_SERVER;
  delete env.ACADEMY_DATABASE_URL;
  env.ACADEMY_DB_DRIVER = "postgres";
  delete env.ACADEMY_STORE;
  resetStoreForTests();
  try {
    await assert.rejects(() => getStore(), /ACADEMY_DATABASE_URL/);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
    resetStoreForTests();
  }
});

test("ziina uses cf-connecting-ip before x-forwarded-for", () => {
  const request = new Request("https://beosystem.com/academy/api/webhooks/ziina", {
    headers: { "cf-connecting-ip": "3.29.184.186", "x-forwarded-for": "203.0.113.9" },
  });
  assert.equal(ziinaClientIp(request), "3.29.184.186");
  const forwarded = new Request("https://beosystem.com/academy/api/webhooks/ziina", {
    headers: { "x-forwarded-for": "20.233.47.127, 10.0.0.4" },
  });
  assert.equal(ziinaClientIp(forwarded), "20.233.47.127");
});

test("origin https://beosystem.com is accepted behind the proxy host", async () => {
  const response = await handleAcademyApi(
    new Request("http://10.0.0.8/academy/api/auth/login", {
      method: "POST",
      headers: {
        origin: "https://beosystem.com",
        host: "10.0.0.8",
        "content-type": "application/json",
      },
      body: JSON.stringify({ email: "nobody@example.com", password: "not-the-password" }),
    }),
  );
  assert.notEqual(response.status, 403);
  const blocked = await handleAcademyApi(
    new Request("http://10.0.0.8/academy/api/auth/login", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        host: "10.0.0.8",
        "content-type": "application/json",
      },
      body: "{}",
    }),
  );
  assert.equal(blocked.status, 403);
});
