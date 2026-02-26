import { NextRequest, NextResponse } from "next/server";
import { calcSPACE } from "../../../src/metrics/space";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const period = Math.min(
    365,
    Math.max(1, parseInt(searchParams.get("period") ?? "30", 10))
  );

  try {
    const metrics = await calcSPACE(period);
    return NextResponse.json(metrics);
  } catch (err) {
    console.error("[/api/space] Error:", err);
    return NextResponse.json(
      { error: "Failed to calculate SPACE metrics" },
      { status: 500 }
    );
  }
}
