import { describe, it, expect, beforeEach, vi } from "vitest";
import { checkRateLimit, _resetAll, _getSize } from "../rateLimit";

beforeEach(() => {
  _resetAll();
  vi.useFakeTimers();
});

describe("checkRateLimit", () => {
  it("allows requests within the limit", () => {
    expect(checkRateLimit("ip-1", 3, 60_000)).toBe(true);
    expect(checkRateLimit("ip-1", 3, 60_000)).toBe(true);
    expect(checkRateLimit("ip-1", 3, 60_000)).toBe(true);
  });

  it("blocks requests exceeding the limit", () => {
    checkRateLimit("ip-2", 3, 60_000);
    checkRateLimit("ip-2", 3, 60_000);
    checkRateLimit("ip-2", 3, 60_000);
    expect(checkRateLimit("ip-2", 3, 60_000)).toBe(false);
  });

  it("resets after the window expires", () => {
    checkRateLimit("ip-3", 3, 60_000);
    checkRateLimit("ip-3", 3, 60_000);
    checkRateLimit("ip-3", 3, 60_000);

    vi.advanceTimersByTime(61_000);

    expect(checkRateLimit("ip-3", 3, 60_000)).toBe(true);
  });
});

describe("cleanup on every 100 calls", () => {
  it("removes expired entries after 100 calls", () => {
    // ウィンドウが 1ms の IP を 50 個登録してすぐ期限切れにする
    for (let i = 0; i < 50; i++) {
      checkRateLimit(`expired-${i}`, 3, 1);
    }
    expect(_getSize()).toBe(50);

    // 1ms 経過させて全エントリを期限切れにする
    vi.advanceTimersByTime(2);

    // さらに 50 回呼び出して合計 100 回に到達させる（新しい IP で）
    for (let i = 0; i < 50; i++) {
      checkRateLimit(`fresh-${i}`, 3, 60_000);
    }
    // 100 回目でクリーンアップが走り、期限切れの 50 件が削除される
    // マップには fresh-* の 50 件だけ残る
    expect(_getSize()).toBe(50);
  });

  it("does not remove non-expired entries during cleanup", () => {
    // 有効な IP を 50 個登録
    for (let i = 0; i < 50; i++) {
      checkRateLimit(`valid-${i}`, 3, 60_000);
    }

    // 期限切れになる短いウィンドウの IP を 50 個登録
    for (let i = 0; i < 50; i++) {
      checkRateLimit(`short-${i}`, 3, 1);
    }
    expect(_getSize()).toBe(100);

    // short-* を期限切れにする
    vi.advanceTimersByTime(2);

    // あと 100 回呼び出してクリーンアップをトリガー
    for (let i = 0; i < 100; i++) {
      checkRateLimit("trigger", 3, 60_000);
    }

    // valid-* 50件 + trigger 1件 = 51件が残る
    expect(_getSize()).toBe(51);
  });
});
