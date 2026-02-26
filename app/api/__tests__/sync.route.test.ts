import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// scheduler/sync をモック（DB・GitHub・Jira への依存をカット）
vi.mock("../../../src/scheduler/sync", () => ({
  runSync: vi.fn(),
}));

import { POST } from "../sync/route";
import { runSync } from "../../../src/scheduler/sync";
import { _resetAll } from "../../../src/lib/rateLimit";

const runSyncMock = vi.mocked(runSync);

function makeRequest(ip = "10.0.0.1") {
  return new NextRequest("http://localhost:3000/api/sync", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
  });
}

describe("POST /api/sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    _resetAll(); // rate limit の状態をリセット
  });

  it("POST /api/sync が成功時 200 { success: true } を返す", async () => {
    runSyncMock.mockResolvedValue({
      success: true,
      message: "Sync completed successfully",
    });

    const res = await POST(makeRequest());

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
  });

  it("runSync 失敗時 500 { success: false } を返す", async () => {
    runSyncMock.mockResolvedValue({
      success: false,
      message: "Sync failed",
    });

    const res = await POST(makeRequest());

    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.success).toBe(false);
  });

  it("短時間に4回リクエストで 4回目が 429 を返す（rate limit）", async () => {
    runSyncMock.mockResolvedValue({
      success: true,
      message: "OK",
    });

    const ip = "203.0.113.42"; // テスト専用 IP

    // 最初の 3 回は許可される
    for (let i = 0; i < 3; i++) {
      const res = await POST(makeRequest(ip));
      expect(res.status).not.toBe(429);
    }

    // 4 回目は rate limit に引っかかる
    const res = await POST(makeRequest(ip));
    expect(res.status).toBe(429);
    const json = await res.json();
    expect(json.success).toBe(false);
    expect(json.message).toMatch(/rate limit/i);
  });
});
