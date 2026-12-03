
import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const databaseUrl = process.env.DATABASE_URL_UNPOOLED;

if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL_UNPOOLED is missing from .env"
  );
}

export default defineConfig({
  dialect: "postgresql",

  // Generated schema
  schema: "./drizzle/schema.ts",

  // Migration output
  out: "./drizzle",

  dbCredentials: {
    url: databaseUrl,
  },

  schemaFilter: ["public"],
  extensionsFilters: ["postgis"],
});
