
import "server-only";

import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";

// Import Drizzle's generated database schema
import * as schema from "../../drizzle/schema";
import * as relations from "../../drizzle/relations";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is missing. Check your root .env file."
  );
}

const globalForNeon = globalThis as typeof globalThis & {
  NourishNetetNeonPool?: Pool;
};

const pool =
  globalForNeon.NourishNetetNeonPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });

if (process.env.NODE_ENV !== "production") {
  globalForNeon.NourishNetetNeonPool = pool;
}

// Combine generated tables and relations
const fullSchema = {
  ...schema,
  ...relations,
};

// Export typed Drizzle database instance
export const db = drizzle({
  client: pool,
  schema: fullSchema,
});
