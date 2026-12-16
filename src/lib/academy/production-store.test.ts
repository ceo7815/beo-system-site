import assert from "node:assert/strict";
import test from "node:test";
import { getStore, resetStoreForTests } from "./store";

test("production academy refuses to start without Supabase", async () => {
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    ACADEMY_SERVER: process.env.ACADEMY_SERVER,
    ACADEMY_SUPABASE_URL: process.env.ACADEMY_SUPABASE_URL,
    ACADEMY_SUPABASE_SERVICE_ROLE_KEY: process.env.ACADEMY_SUPABASE_SERVICE_ROLE_KEY,
    ACADEMY_STORE: process.env.ACADEMY_STORE,
  };
  const env = process.env as Record<string, string | undefined>;
  env.NODE_ENV = "production";
  env.ACADEMY_SERVER = "1";
  delete env.ACADEMY_SUPABASE_URL;
  delete env.ACADEMY_SUPABASE_SERVICE_ROLE_KEY;
  delete env.ACADEMY_STORE;
  resetStoreForTests();
  try {
    await assert.rejects(() => getStore(), /ACADEMY_SUPABASE_URL/);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
    resetStoreForTests();
  }
});
