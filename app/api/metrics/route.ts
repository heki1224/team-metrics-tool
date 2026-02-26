import { NextRequest, NextResponse } from "next/server";
import { calcFourKeys } from "../../../src/metrics/four-keys";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const raw = parseInt(searchParams.get("period") ?? "30", 10);
  const period = Math.min(365, Math.max(1, isNaN(raw) ? 30 : raw));

  try {
    const metrics = await calcFourKeys(period);
    return NextResponse.json(metrics);
  } catch (err) {
    console.error("[/api/metrics] Error:", err);
    return NextResponse.json(
      { error: "Failed to calculate metrics" },
      { status: 500 }
    );
  }
}
