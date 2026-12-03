
import { db } from "@/lib/db";
import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  // This is a temporary development-only endpoint.
  if (process.env.NODE_ENV === "production") {
    return new NextResponse(null, { status: 404 });
  }

  try {
    const result = await db.execute(
      sql`
        SELECT
          NOW()::text AS database_time,
          current_database() AS database_name
      `
    );

    const row = result.rows[0] as
      | {
          database_time: string;
          database_name: string;
        }
      | undefined;

    return NextResponse.json({
      success: true,
      message: "NourishNet is connected to Neon PostgreSQL.",
      database: row?.database_name,
      databaseTime: row?.database_time,
    });

  } catch (error) {
    console.error("NourishNet database check failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Database connection failed. Check server logs.",
      },
      { status: 500 }
    );
  }
}
