interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitMap = new Map<string, RateLimitEntry>();
let callCount = 0;

/**
 * IP ベース in-memory rate limiter。
 * @returns true = リクエスト許可, false = 制限超過
 */
export function checkRateLimit(
  key: string,
  max = 3,
  windowMs = 5 * 60 * 1000
): boolean {
  const now = Date.now();

  // オーバーフロー防止のため 100 万件でリセット
  if (++callCount >= 1_000_000) callCount = 0;

  // 100 回ごとに期限切れエントリをクリーンアップしてメモリリークを防ぐ
  if (callCount % 100 === 0) {
    for (const [k, v] of rateLimitMap) {
      if (now > v.resetAt) rateLimitMap.delete(k);
    }
  }

  const entry = rateLimitMap.get(key);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  if (entry.count >= max) {
    return false;
  }

  entry.count++;
  return true;
}

/** テスト用: 全エントリをリセット */
export function _resetAll(): void {
  rateLimitMap.clear();
  callCount = 0;
}

/** テスト用: マップの現在のエントリ数を返す */
export function _getSize(): number {
  return rateLimitMap.size;
}
