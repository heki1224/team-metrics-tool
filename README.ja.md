# Team Metrics Tool

[English](README.md) | [日本語](README.ja.md)

> Four Keys (DORA) と SPACE フレームワークで開発チームのパフォーマンスを可視化するダッシュボード

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)](https://www.typescriptlang.org)
[![Tests](https://img.shields.io/badge/Tests-82%20passed-brightgreen)](#テスト)

---

## スクリーンショット

### ダッシュボード全体

![ダッシュボード全体](docs/screenshots/dashboard-full.png)

### E — Efficiency（Google Calendar 連携時）

![E — Efficiency カード](docs/screenshots/space-efficiency-card.png)

---

## 概要

GitHub と Jira のデータを自動収集し、エンジニアリング組織の健全性を2つのフレームワークで継続的に測定します。

| フレームワーク | 測定内容 |
|--------------|---------|
| **Four Keys (DORA)** | デプロイ頻度 / リードタイム / 変更失敗率 / MTTR |
| **SPACE** | Satisfaction / Performance / Activity / Communication / **Efficiency**（Google Calendar 連携で強化） |

---

## アーキテクチャ

```mermaid
graph TD
    subgraph Sources["データソース"]
        GH[GitHub API<br/>Deployments / PRs / Commits]
        JR[Jira REST API<br/>Bugs / Incidents / Stories]
        GC[Google Calendar API v3<br/>Events / 会議時間 / 1on1]
    end

    subgraph Collectors["コレクター (src/collectors/)"]
        GHC[github.ts]
        JRC[jira.ts<br/>SSRF バリデーション済み]
        GCC[google-calendar.ts<br/>OAuth2 fetch ベース]
    end

    subgraph Scheduler["スケジューラー"]
        CRON[node-cron<br/>毎時 0分に自動同期]
        SYNC[src/scheduler/sync.ts<br/>runSync&#40;&#41;]
    end

    subgraph DB["データベース"]
        SQLITE[(SQLite<br/>dev.db<br/>Prisma 7)]
    end

    subgraph Metrics["メトリクス計算 (src/metrics/)"]
        FK[four-keys.ts]
        SP[space.ts]
    end

    subgraph API["Next.js API Routes"]
        AM[GET /api/metrics]
        AS[GET /api/space]
        AY[POST /api/sync<br/>Rate Limit: 3回/5分]
    end

    subgraph Dashboard["ダッシュボード (app/dashboard/)"]
        UI[React UI<br/>Recharts グラフ]
    end

    GH --> GHC
    JR --> JRC
    GC --> GCC
    GHC --> DB
    JRC --> DB
    GCC --> DB
    CRON --> SYNC --> GHC & JRC & GCC
    DB --> FK & SP
    FK --> AM
    SP --> AS
    AM & AS & AY --> UI
    AY --> SYNC
```

---

## データフロー

```mermaid
sequenceDiagram
    participant Browser
    participant Dashboard
    participant API
    participant Metrics
    participant DB
    participant GitHub
    participant Jira
    participant GoogleCal

    Browser->>Dashboard: ページ表示
    Dashboard->>API: GET /api/metrics?period=30
    Dashboard->>API: GET /api/space?period=30
    API->>Metrics: calcFourKeys(30) / calcSPACE(30)
    Metrics->>DB: Prisma クエリ（集計期間でフィルタ）
    DB-->>Metrics: Deployment / PullRequest / JiraTicket / CalendarEvent ...
    Metrics-->>API: 計算結果 JSON
    API-->>Dashboard: メトリクス
    Dashboard-->>Browser: グラフ描画

    Note over Browser,GoogleCal: データ同期（手動 or 毎時自動）
    Browser->>API: POST /api/sync
    API->>GitHub: Octokit (deployments / PRs / commits)
    API->>Jira: fetch (tickets / incidents)
    API->>GoogleCal: fetch + OAuth2 (calendar events)
    GitHub-->>DB: upsert
    Jira-->>DB: upsert
    GoogleCal-->>DB: upsert
```

---

## DB スキーマ

```mermaid
erDiagram
    Deployment {
        String id PK
        String repo
        String environment
        String status
        DateTime createdAt
        String sha
    }
    PullRequest {
        Int id PK
        String repo
        Int number
        String state
        DateTime mergedAt
        Boolean isBugFix
    }
    PRReview {
        Int id PK
        Int pullRequestId FK
        String reviewerLogin
        String state
    }
    PRComment {
        Int id PK
        Int pullRequestId FK
        String authorLogin
    }
    Commit {
        String sha PK
        String repo
        String authorLogin
        DateTime committedAt
    }
    JiraTicket {
        String id PK
        String key
        String issueType
        String status
        DateTime resolvedAt
        Float storyPoints
    }
    CalendarEvent {
        String id PK
        String calendarId
        String summary
        DateTime startTime
        DateTime endTime
        Boolean isAllDay
        Int attendeeCount
        String attendeeStatus
    }
    SyncLog {
        Int id PK
        String source
        String status
        DateTime startedAt
    }

    PullRequest ||--o{ PRReview : "has"
    PullRequest ||--o{ PRComment : "has"
```

---

## セットアップ

### 必要要件

- Node.js 25+
- GitHub Personal Access Token（`repo` スコープ）
- Jira API Token（任意）

### インストール

```bash
git clone https://github.com/heki1224/team-metrics-tool.git
cd team-metrics-tool
npm install
```

### 環境変数の設定

```bash
cp .env.example .env
```

`.env` を編集：

```env
# GitHub（必須）
GITHUB_TOKEN=ghp_your_token
GITHUB_ORG=your-org-name
GITHUB_REPOS=repo1,repo2,repo3
GITHUB_INITIAL_FETCH_DAYS=90    # 初回取得時の上限日数（デフォルト90日）

# Jira（任意）
JIRA_BASE_URL=https://your-domain.atlassian.net
JIRA_EMAIL=your-email@example.com
JIRA_API_TOKEN=your_api_token
JIRA_PROJECT_KEY=PROJ1,PROJ2    # カンマ区切りで複数プロジェクトを指定可能
JIRA_INITIAL_FETCH_DAYS=90      # 初回取得時の上限日数（デフォルト90日）

# Jira SSRF 許可ドメインのカスタマイズ（任意。デフォルト: atlassian.net）
# ALLOWED_JIRA_DOMAINS=atlassian.net,custom-domain.com

# Google Calendar（任意）
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_REFRESH_TOKEN=your-refresh-token
GOOGLE_CALENDAR_ID=primary
CALENDAR_TIMEZONE=Asia/Tokyo
CALENDAR_INITIAL_FETCH_DAYS=90  # 初回取得時の上限日数（デフォルト90日）

# DB（デフォルトのままでOK）
DATABASE_URL="file:./dev.db"
```

### DB 初期化

```bash
npx prisma migrate dev
```

### 開発サーバー起動

```bash
npm run dev
```

[http://localhost:3000](http://localhost:3000) を開く。

---

## 使い方

### ダッシュボード

| 操作 | 説明 |
|------|------|
| 期間セレクター | 14 / 30 / 60 / 90 日から集計期間を選択 |
| Sync Now | 手動でデータ収集を実行（5分間3回まで） |
| Four Keys タブ | DORA 4指標のカード + 時系列グラフ |
| SPACE タブ | 5次元レーダーチャート + 詳細メトリクス |

### DORA レベルの見方

| レベル | 色 | デプロイ頻度 | リードタイム | 変更失敗率 | MTTR |
|-------|----|-------------|-------------|-----------|------|
| **Elite** | 🟢 | 1回/日以上 | 1日未満 | ≤5% | 1時間未満 |
| **High** | 🔵 | 1回/週以上 | 1週間未満 | ≤10% | 1日未満 |
| **Medium** | 🟡 | 1回/月以上 | 1ヶ月未満 | ≤15% | 1週間未満 |
| **Low** | 🔴 | それ以下 | 1ヶ月以上 | それ以上 | それ以上 |

### 自動同期

`instrumentation.ts` により、サーバー起動時に毎時0分の cron ジョブが自動で登録されます。
手動実行は `POST /api/sync` または画面の「Sync Now」ボタンから。

---

## テスト

```bash
npm test              # 全テスト実行（82テスト）
npm run test:watch    # ウォッチモード
npm run test:coverage # カバレッジレポート
```

### テスト構成

```
src/
  metrics/__tests__/
    four-keys.test.ts          (6 tests) — DORA 指標計算
    space.test.ts              (6 tests) — SPACE スコア計算
  collectors/__tests__/
    github.test.ts             (8 tests) — GitHub コレクター
    jira.test.ts               (9 tests) — Jira コレクター + ページネーション + SSRF
    google-calendar.test.ts   (10 tests) — Google Calendar コレクター + attendeeStatus
  lib/__tests__/
    rateLimit.test.ts          (5 tests) — Rate limiter + クリーンアップ挙動
    validateEnv.test.ts       (26 tests) — GitHub 設定 + Jira URL SSRF バリデーション（169.254/0.0.0.0/::1）
app/api/__tests__/
  metrics.route.test.ts        (4 tests) — /api/metrics ルート
  space.route.test.ts          (5 tests) — /api/space ルート + NaN バリデーション
  sync.route.test.ts           (3 tests) — /api/sync + rate limit
```

> Prisma・Octokit・fetch はすべてモックで置換。実 DB 不要。

---

## セキュリティ

| 対策 | 内容 |
|------|------|
| SSRF 防止 | `JIRA_BASE_URL` を `*.atlassian.net` に限定。すべてのプライベートIPおよびリンクローカルIP（例: `127.x.x.x`, `10.x.x.x`, `169.254.x.x`, `::1`）も拒否（`src/lib/validateEnv.ts`） |
| GitHub 入力バリデーション | `GITHUB_ORG` / `GITHUB_REPOS` を Octokit 呼び出し前に形式検証。パストラバーサル・特殊文字を拒否（`src/lib/validateEnv.ts`） |
| Rate Limiting | `POST /api/sync` — IP ベース 5分間3回まで。期限切れエントリを100回ごとに自動削除（`src/lib/rateLimit.ts`） |
| セキュリティヘッダー | `X-Frame-Options: DENY` / `X-Content-Type-Options: nosniff` 等（`next.config.ts`） |
| 機密情報 | `.env*` は gitignore 済み。コードへのハードコード禁止 |

---

## 技術スタック

| カテゴリ | ライブラリ |
|---------|----------|
| フレームワーク | [Next.js 16](https://nextjs.org) (App Router) |
| 言語 | TypeScript 5 (strict mode) |
| ORM | [Prisma 7](https://prisma.io) + better-sqlite3 |
| GitHub API | [@octokit/rest](https://github.com/octokit/rest.js) |
| スタイル | [Tailwind CSS 4](https://tailwindcss.com) |
| グラフ | [Recharts](https://recharts.org) |
| スケジューラー | [node-cron](https://github.com/node-cron/node-cron) |
| テスト | [Vitest 4](https://vitest.dev) + vitest-mock-extended |

---

## ライセンス

[MIT](./LICENSE) © 2026 Shigeki Yamato
