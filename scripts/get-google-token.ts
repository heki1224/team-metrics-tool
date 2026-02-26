/**
 * Google OAuth2 refresh_token 取得スクリプト
 *
 * 使い方:
 *   1. Google Cloud Console で OAuth2 クライアントを作成（Installed Application タイプ）
 *   2. GOOGLE_CLIENT_ID と GOOGLE_CLIENT_SECRET を環境変数に設定
 *   3. npm run get-google-token を実行
 *   4. 表示された URL をブラウザで開いて認証
 *   5. リダイレクト先 URL の code パラメータをターミナルに貼り付け
 *   6. 表示された refresh_token を .env に設定
 */

import * as readline from "readline";

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const REDIRECT_URI = "http://localhost";
const SCOPE = "https://www.googleapis.com/auth/calendar.readonly";

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error("Error: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set");
  process.exit(1);
}

const authUrl =
  `https://accounts.google.com/o/oauth2/v2/auth` +
  `?client_id=${encodeURIComponent(CLIENT_ID)}` +
  `&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
  `&response_type=code` +
  `&scope=${encodeURIComponent(SCOPE)}` +
  `&access_type=offline` +
  `&prompt=consent`;

console.log("\n=== Google Calendar OAuth2 Token Setup ===\n");
console.log("1. Open the following URL in your browser:\n");
console.log(authUrl);
console.log(
  "\n2. After authorizing, you will be redirected to http://localhost/?code=...\n"
);
console.log("3. Copy the 'code' parameter value from the URL and paste it below.\n");

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

rl.question("Enter the authorization code: ", async (code) => {
  rl.close();
  const trimmedCode = code.trim();

  try {
    const body = new URLSearchParams({
      code: trimmedCode,
      client_id: CLIENT_ID!,
      client_secret: CLIENT_SECRET!,
      redirect_uri: REDIRECT_URI,
      grant_type: "authorization_code",
    });

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });

    const data = (await res.json()) as Record<string, unknown>;

    if (!res.ok) {
      console.error("\nError exchanging code for token:", data);
      process.exit(1);
    }

    console.log("\n=== Success! Add the following to your .env file ===\n");
    console.log(`GOOGLE_REFRESH_TOKEN=${data.refresh_token}`);
    console.log(`GOOGLE_CALENDAR_ID=primary`);
    console.log(`CALENDAR_TIMEZONE=Asia/Tokyo`);
  } catch (err) {
    console.error("\nFailed to exchange token:", err);
    process.exit(1);
  }
});
