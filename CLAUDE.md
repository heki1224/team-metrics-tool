# Team Metrics Tool — CLAUDE.md

Four Keys (DORA) / SPACE フレームワーク対応のチームメトリクスダッシュボード。
GitHub・Jira からデータを収集し、SQLite に蓄積して可視化する。

---

## 技術スタック

| 役割 | 採用技術 |
|------|---------|
| フレームワーク | Next.js 16 (App Router) |
| 言語 | TypeScript 5 (strict) |
| DB | SQLite (Prisma 7 + better-sqlite3 adapter) |
| スタイル | Tailwind CSS 4 |
| グラフ | Recharts |
| GitHub API | @octokit/rest |
| テスト | Vitest 4 + vi.hoisted モックパターン |
| ランタイム | Node.js 25 |

---

## ディレクトリ構成

```
app/
  api/
    metrics/route.ts   # GET /api/metrics?period=N → calcFourKeys()
    space/route.ts     # GET /api/space?period=N   → calcSPACE()
    sync/route.ts      # POST /api/sync             → runSync() + rate limit
    __tests__/         # ルートハンドラのユニットテスト
  dashboard/
    page.tsx           # メインダッシュボード
    components/        # FourKeysSection / SPACESection / MetricCard / PeriodSelector
  generated/prisma/    # Prisma 自動生成（編集禁止）
  layout.tsx
  page.tsx             # / → /dashboard へリダイレクト

src/
  collectors/
    github.ts          # Octokit で GitHub データ収集・Prisma upsert
    jira.ts            # fetch で Jira REST API 収集・SSRF バリデーション済み
    __tests__/
  metrics/
    four-keys.ts       # DORA 4指標（DeploymentFreq / LeadTime / CFR / MTTR）
    space.ts           # SPACE 5次元（S/P/A/C/E）スコア計算
    __tests__/
  scheduler/
    sync.ts            # runSync() / initScheduler() — hourly cron
  db/
    client.ts          # Prisma クライアントシングルトン
  lib/
    validateEnv.ts     # SSRF 対策: JIRA_BASE_URL を atlassian.net に限定 / GitHub 設定バリデーション
    rateLimit.ts       # in-memory IP ベース rate limiter（5分間3回）+ 期限切れエントリ自動クリーンアップ
    __tests__/         # rateLimit・validateEnv のユニットテスト
  test/
    setup.ts           # テスト用環境変数のセット

prisma/
  schema.prisma        # DB スキーマ（Deployment / PullRequest / Commit / JiraTicket 等）

vitest.config.ts       # Vitest 設定（environment: node / coverage: v8）
next.config.ts         # セキュリティヘッダー設定
instrumentation.ts     # Next.js 起動時に initScheduler() を呼ぶ
```

---

## 開発コマンド

```bash
npm run dev          # 開発サーバー起動 (http://localhost:3000)
npm test             # ユニットテスト実行（vitest run）
npm run test:watch   # ウォッチモード
npm run test:coverage # カバレッジレポート（src/metrics・src/collectors・src/lib）
npm run build        # プロダクションビルド
```

---

## 環境変数（.env）

```env
# GitHub
GITHUB_TOKEN=ghp_...
GITHUB_ORG=your-org
GITHUB_REPOS=repo1,repo2

# Jira（省略可）
JIRA_BASE_URL=https://your-domain.atlassian.net   # atlassian.net のみ許可
JIRA_EMAIL=email@example.com
JIRA_API_TOKEN=...
JIRA_PROJECT_KEY=PROJ

# DB
DATABASE_URL="file:./dev.db"

# SSRF 許可ドメインのカスタマイズ（任意）
ALLOWED_JIRA_DOMAINS=atlassian.net,custom-domain.com
```

---

## DB 操作

```bash
# スキーマ変更後にマイグレーション生成
npx prisma migrate dev --name <変更名>

# Prisma Studio でデータ確認
npx prisma studio

# クライアント再生成（schema.prisma 変更時）
npx prisma generate
```

**注意**: PrismaClient は `app/generated/prisma/client` から import する（`@prisma/client` ではない）。

---

## テスト方針

### モックパターン（必ず守ること）

```typescript
// vi.hoisted でホイスト前にモックを生成し、vi.mock ファクトリから参照
const prismaMock = vi.hoisted(() => ({
  deployment: { findMany: vi.fn(), upsert: vi.fn() },
  // ...
}));
vi.mock("../../db/client", () => ({ prisma: prismaMock }));

// Octokit はコンストラクタなので通常関数で mockImplementation
vi.mock("@octokit/rest", () => ({
  Octokit: vi.fn().mockImplementation(function () { return octokitMethods; }),
}));
```

### beforeEach の使い分け

- `vi.clearAllMocks()` — call 履歴のみリセット（mockOnce キューは残る）
- `vi.resetAllMocks()` — キューも含めて完全リセット。**複数テストで同じモックを使うファイルはこちらを使う**（github.test.ts など）

### fetch モック

```typescript
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);
```

### 新しいコレクターを追加する場合

1. `src/collectors/<name>.ts` に収集ロジックを書く
2. `src/scheduler/sync.ts` の `runSync()` から呼び出す
3. `src/collectors/__tests__/<name>.test.ts` にテストを追加する

---

## セキュリティ上の注意

- `JIRA_BASE_URL` は `validateJiraUrl()` が `https://` かつ `atlassian.net` のみ許可。変更時は `src/lib/validateEnv.ts` を更新。
- `GITHUB_ORG` / `GITHUB_REPOS` は `validateGithubConfig()` で形式検証済み（`syncAllRepos()` 冒頭で呼び出し）。パストラバーサル・特殊文字を含む値はエラーをスローする。
- `POST /api/sync` には IP ベースの rate limiter が適用済み（5分間3回）。期限切れエントリを 100 回呼び出しごとに自動削除しメモリリークを防いでいる。
- APIキー等は `.env` ファイルに記載し、コードにハードコードしない。`.env*` は gitignore 済み。
- `app/generated/prisma/` は gitignore 済み（`npx prisma generate` で再生成）。
- `package.json` の `overrides.minimatch` で ReDoS 脆弱性を抑制済み（ESLint 系 devDep）。
- `@prisma/dev` 由来の moderate 脆弱性 8件は本番ランタイム非影響・Prisma 側対応待ち。

---

## リリース・バージョニング

- **release-please** で自動バージョニング（`.github/workflows/release.yml`）
- Conventional Commits に基づき semver を自動決定: `fix:` → patch / `feat:` → minor / `BREAKING CHANGE:` → major
- main にマージされると Release PR が自動生成・更新される。PR をマージした時点でタグ・GitHub Release・CHANGELOG が作成される
- **Dependabot** で依存パッケージを週次チェック（月曜 09:00 JST）

## main ブランチ保護ルール

- PR 必須（直接 push 禁止）・レビュー 1名以上
- CI（`Test / Typecheck / Lint / Build`）パス必須
- `strict: true`（マージ前に最新 main との同期必須）
- force push・ブランチ削除禁止

---

## 既知の制約・TODO

- SPACE の S (Satisfaction) スコアは常に 0（サーベイデータ未連携）
- Jira のカスタムフィールド ID `customfield_10016`（ストーリーポイント）はインスタンスによって異なる場合がある
- rate limiter は in-memory のためサーバー再起動でリセットされる（本番では Redis 等を検討）
- テスト用 DB は使用せず、Prisma を完全にモックで置換する方針
- ESLint v10 は `eslint-config-next` との非互換で保留中（Next.js 側対応待ち）
