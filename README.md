# Team Metrics Tool

[English](README.md) | [日本語](README.ja.md)

> A dashboard for visualizing engineering team performance using the Four Keys (DORA) and SPACE frameworks

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)](https://www.typescriptlang.org)
[![Tests](https://img.shields.io/badge/Tests-82%20passed-brightgreen)](#tests)

---

## Screenshots

### Full Dashboard

![Full Dashboard](docs/screenshots/dashboard-full.png)

### E — Efficiency (with Google Calendar integration)

![E — Efficiency Card](docs/screenshots/space-efficiency-card.png)

---

## Overview

Automatically collects data from GitHub and Jira, and continuously measures engineering organization health using two frameworks.

| Framework | Metrics |
|-----------|---------|
| **Four Keys (DORA)** | Deployment Frequency / Lead Time / Change Failure Rate / MTTR |
| **SPACE** | Satisfaction / Performance / Activity / Communication / **Efficiency** (enhanced with Google Calendar) |

---

## Architecture

```mermaid
graph TD
    subgraph Sources["Data Sources"]
        GH[GitHub API<br/>Deployments / PRs / Commits]
        JR[Jira REST API<br/>Bugs / Incidents / Stories]
        GC[Google Calendar API v3<br/>Events / Meeting Time / 1on1]
    end

    subgraph Collectors["Collectors (src/collectors/)"]
        GHC[github.ts]
        JRC[jira.ts<br/>SSRF Validated]
        GCC[google-calendar.ts<br/>OAuth2 fetch-based]
    end

    subgraph Scheduler["Scheduler"]
        CRON[node-cron<br/>Auto-sync every hour at :00]
        SYNC[src/scheduler/sync.ts<br/>runSync&#40;&#41;]
    end

    subgraph DB["Database"]
        SQLITE[(SQLite<br/>dev.db<br/>Prisma 7)]
    end

    subgraph Metrics["Metrics Calculation (src/metrics/)"]
        FK[four-keys.ts]
        SP[space.ts]
    end

    subgraph API["Next.js API Routes"]
        AM[GET /api/metrics]
        AS[GET /api/space]
        AY[POST /api/sync<br/>Rate Limit: 3 req/5 min]
    end

    subgraph Dashboard["Dashboard (app/dashboard/)"]
        UI[React UI<br/>Recharts Graphs]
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

## Data Flow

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

    Browser->>Dashboard: Page load
    Dashboard->>API: GET /api/metrics?period=30
    Dashboard->>API: GET /api/space?period=30
    API->>Metrics: calcFourKeys(30) / calcSPACE(30)
    Metrics->>DB: Prisma query (filtered by period)
    DB-->>Metrics: Deployment / PullRequest / JiraTicket / CalendarEvent ...
    Metrics-->>API: Calculated result JSON
    API-->>Dashboard: Metrics
    Dashboard-->>Browser: Render charts

    Note over Browser,GoogleCal: Data sync (manual or automatic hourly)
    Browser->>API: POST /api/sync
    API->>GitHub: Octokit (deployments / PRs / commits)
    API->>Jira: fetch (tickets / incidents)
    API->>GoogleCal: fetch + OAuth2 (calendar events)
    GitHub-->>DB: upsert
    Jira-->>DB: upsert
    GoogleCal-->>DB: upsert
```

---

## DB Schema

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

## Setup

### Prerequisites

- Node.js 25+
- GitHub Personal Access Token (`repo` scope)
- Jira API Token (optional)

### Installation

```bash
git clone https://github.com/heki1224/team-metrics-tool.git
cd team-metrics-tool
npm install
```

### Environment Variables

```bash
cp .env.example .env
```

Edit `.env`:

```env
# GitHub (required)
GITHUB_TOKEN=ghp_your_token
GITHUB_ORG=your-org-name
GITHUB_REPOS=repo1,repo2,repo3
GITHUB_INITIAL_FETCH_DAYS=90    # Max days of history to fetch on first run (default: 90)

# Jira (optional)
JIRA_BASE_URL=https://your-domain.atlassian.net
JIRA_EMAIL=your-email@example.com
JIRA_API_TOKEN=your_api_token
JIRA_PROJECT_KEY=PROJ1,PROJ2    # Comma-separated list of project keys
JIRA_INITIAL_FETCH_DAYS=90      # Max days of history to fetch on first run (default: 90)

# Custom Jira SSRF allowed domains (optional, default: atlassian.net)
# ALLOWED_JIRA_DOMAINS=atlassian.net,custom-domain.com

# Google Calendar (optional)
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_REFRESH_TOKEN=your-refresh-token
GOOGLE_CALENDAR_ID=primary
CALENDAR_TIMEZONE=Asia/Tokyo
CALENDAR_INITIAL_FETCH_DAYS=90  # Max days of history to fetch on first run (default: 90)

# DB (default is fine)
DATABASE_URL="file:./dev.db"
```

### Initialize Database

```bash
npx prisma migrate dev
```

### Start Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Usage

### Dashboard

| Action | Description |
|--------|-------------|
| Period Selector | Choose aggregation period: 14 / 30 / 60 / 90 days |
| Sync Now | Manually trigger data collection (up to 3 times per 5 minutes) |
| Four Keys Tab | DORA 4-metric cards + time-series charts |
| SPACE Tab | 5-dimension radar chart + detailed metrics |

### DORA Performance Levels

| Level | Color | Deploy Frequency | Lead Time | Change Failure Rate | MTTR |
|-------|-------|-----------------|-----------|---------------------|------|
| **Elite** | 🟢 | ≥1/day | < 1 day | ≤5% | < 1 hour |
| **High** | 🔵 | ≥1/week | < 1 week | ≤10% | < 1 day |
| **Medium** | 🟡 | ≥1/month | < 1 month | ≤15% | < 1 week |
| **Low** | 🔴 | < 1/month | ≥ 1 month | > 15% | ≥ 1 week |

### Automatic Sync

`instrumentation.ts` registers an hourly cron job at server startup (runs at :00 every hour).
Manual sync is available via `POST /api/sync` or the "Sync Now" button in the UI.

---

## Tests

```bash
npm test              # Run all tests (82 tests)
npm run test:watch    # Watch mode
npm run test:coverage # Coverage report
```

### Test Structure

```
src/
  metrics/__tests__/
    four-keys.test.ts          (6 tests) — DORA metric calculations
    space.test.ts              (6 tests) — SPACE score calculations
  collectors/__tests__/
    github.test.ts             (8 tests) — GitHub collector + initial fetch period
    jira.test.ts               (9 tests) — Jira collector + pagination + multi-project + SSRF validation
    google-calendar.test.ts   (10 tests) — Google Calendar collector + attendeeStatus
  lib/__tests__/
    rateLimit.test.ts          (5 tests) — Rate limiter + cleanup behavior
    validateEnv.test.ts       (26 tests) — GitHub config + Jira URL SSRF validation (169.254/0.0.0.0/::1)
app/api/__tests__/
  metrics.route.test.ts        (4 tests) — /api/metrics route
  space.route.test.ts          (5 tests) — /api/space route + NaN validation
  sync.route.test.ts           (3 tests) — /api/sync + rate limiting
```

> Prisma, Octokit, and fetch are fully mocked — no real DB required.

---

## Security

| Measure | Details |
|---------|---------|
| SSRF Prevention | `JIRA_BASE_URL` restricted to `*.atlassian.net`; blocks all private and link-local IPs (e.g., `127.x.x.x`, `10.x.x.x`, `169.254.x.x`, `::1`) (`src/lib/validateEnv.ts`) |
| GitHub Input Validation | `GITHUB_ORG` / `GITHUB_REPOS` format-validated before Octokit calls; rejects path traversal and special characters (`src/lib/validateEnv.ts`) |
| Rate Limiting | `POST /api/sync` — IP-based, 3 requests per 5 minutes; expired entries auto-cleaned every 100 calls (`src/lib/rateLimit.ts`) |
| Security Headers | `X-Frame-Options: DENY` / `X-Content-Type-Options: nosniff` etc. (`next.config.ts`) |
| Secrets | `.env*` is gitignored. Hardcoding credentials in code is prohibited. |

---

## Tech Stack

| Category | Library |
|----------|---------|
| Framework | [Next.js 16](https://nextjs.org) (App Router) |
| Language | TypeScript 5 (strict mode) |
| ORM | [Prisma 7](https://prisma.io) + better-sqlite3 |
| GitHub API | [@octokit/rest](https://github.com/octokit/rest.js) |
| Styling | [Tailwind CSS 4](https://tailwindcss.com) |
| Charts | [Recharts](https://recharts.org) |
| Scheduler | [node-cron](https://github.com/node-cron/node-cron) |
| Testing | [Vitest 4](https://vitest.dev) + vitest-mock-extended |

---

## License

[MIT](./LICENSE) © 2026 Shigeki Yamato
