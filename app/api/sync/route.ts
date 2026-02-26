import { NextRequest, NextResponse } from "next/server";
import { runSync } from "../../../src/scheduler/sync";
import { checkRateLimit } from "../../../src/lib/rateLimit";

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for") ??
    req.headers.get("x-real-ip") ??
    "unknown";

  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { success: false, message: "Rate limit exceeded. Try again later." },
      { status: 429 }
    );
  }

  try {
    const result = await runSync();
    return NextResponse.json(result, {
      status: result.success ? 200 : 500,
    });
  } catch (err) {
    console.error("[/api/sync] Error:", err);
    return NextResponse.json(
      { success: false, message: "Sync failed unexpectedly" },
      { status: 500 }
    );
  }
}
