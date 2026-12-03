"use server";

import { db } from "@/lib/db";
import { sql } from "drizzle-orm";

export async function getDatabaseStatus() {
  try {
    const result = await db.execute(
      sql`SELECT NOW()::text AS database_time`
    );

    return {
      success: true,
      databaseTime: result.rows[0]?.database_time,
    };
  } catch (error) {
    console.error("Database query failed:", error);

    return {
      success: false,
      message: "Database connection failed",
    };
  }
}