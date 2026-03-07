/**
 * GitHub 設定のバリデーション。
 * GITHUB_TOKEN・GITHUB_ORG・GITHUB_REPOS の形式を検証し、不正な値はエラーをスロー。
 */
export function validateGithubConfig(): void {
  if (!process.env.GITHUB_TOKEN) {
    throw new Error("GITHUB_TOKEN is not set");
  }

  const org = process.env.GITHUB_ORG;
  if (!org) throw new Error("GITHUB_ORG is not set");
  // GitHub org 名: 先頭英数字・連続ハイフン禁止・最大39文字
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/.test(org)) {
    throw new Error(`GITHUB_ORG contains invalid characters: ${org}`);
  }

  const repos = (process.env.GITHUB_REPOS ?? "")
    .split(",")
    .map((r) => r.trim())
    .filter(Boolean);

  if (repos.length === 0) {
    console.warn("[GitHub] No repos configured in GITHUB_REPOS");
    return;
  }

  for (const repo of repos) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(repo)) {
      throw new Error(`GITHUB_REPOS contains invalid repo name: ${repo}`);
    }
  }
}

/**
 * Google Calendar の認証情報が設定されているか確認する。
 */
export function isGoogleCalendarConfigured(): boolean {
  return !!(
    process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET &&
    process.env.GOOGLE_REFRESH_TOKEN
  );
}

/**
 * JIRA_BASE_URL の SSRF 対策バリデーション。
 * URL が不正・HTTP・内部アドレス・非 atlassian.net の場合はエラーをスロー。
 */
export function validateJiraUrl(url: string | undefined): void {
  if (!url) return; // Jira 未設定は OK（オプション）

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`JIRA_BASE_URL is not a valid URL: ${url}`);
  }

  if (parsed.protocol !== "https:") {
    throw new Error("JIRA_BASE_URL must use HTTPS");
  }

  const hostname = parsed.hostname;

  // プライベート IP / localhost を拒否（IPv4・IPv6・リンクローカル・メタデータエンドポイント含む）
  if (
    /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.0\.0\.0)/.test(hostname) ||
    hostname === "::1" ||
    hostname === "[::1]"
  ) {
    throw new Error(
      "JIRA_BASE_URL must not point to internal addresses (SSRF protection)"
    );
  }

  // atlassian.net 以外を拒否（ALLOWED_JIRA_DOMAINS 環境変数で上書き可能）
  const allowed =
    process.env.ALLOWED_JIRA_DOMAINS?.split(",").map((d) => d.trim()) ?? [
      "atlassian.net",
    ];
  if (!allowed.some((d) => hostname.endsWith(d))) {
    throw new Error(
      `JIRA_BASE_URL hostname must end with: ${allowed.join(", ")}`
    );
  }
}
