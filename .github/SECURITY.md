# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| 1.x (latest) | ✅ |
| < 1.0 | ❌ |

Only the latest minor/patch release within the `1.x` line receives security updates.

---

## Reporting a Vulnerability

**Please do NOT report security vulnerabilities through public GitHub Issues or Pull Requests.**

### Preferred: GitHub Private Vulnerability Reporting

Use [GitHub's private vulnerability reporting](https://github.com/heki-daichi/team-metrics-tool/security/advisories/new) to submit a report confidentially. This is the fastest way to reach the maintainers securely.

### Alternative: Email

If GitHub's private reporting is unavailable, contact the maintainer directly via the email address listed in the repository profile.

### What to Include in Your Report

To help us triage and respond quickly, please include:

- **Description** — A clear summary of the vulnerability and its potential impact
- **Steps to reproduce** — Minimal steps or a proof-of-concept to reproduce the issue
- **Affected versions** — Which version(s) are affected
- **Environment** — OS, Node.js version, relevant configuration
- **Suggested fix** (optional) — If you have ideas for a fix

---

## Response Process

| Stage | Timeline |
|-------|----------|
| Acknowledgement | Within 48 hours |
| Triage & severity assessment | Within 5 business days |
| Fix development & testing | Depends on severity (critical: ASAP) |
| Security advisory published | After fix is released |

We follow [Coordinated Vulnerability Disclosure (CVD)](https://en.wikipedia.org/wiki/Coordinated_vulnerability_disclosure). We ask that you keep the vulnerability confidential until a fix has been released.

---

## Security Hardening

This project applies the following security controls:

### Input Validation & SSRF Prevention
- `JIRA_BASE_URL` is validated by `validateJiraUrl()` — only `https://` URIs under `atlassian.net` are permitted (customizable via `ALLOWED_JIRA_DOMAINS`)
- `GITHUB_ORG` and `GITHUB_REPOS` are validated by `validateGithubConfig()` to reject path traversal and special characters

### Rate Limiting
- `POST /api/sync` is protected by an in-memory IP-based rate limiter (3 requests per 5 minutes)
- Expired entries are automatically cleaned up to prevent memory leaks

### Secret Management
- All credentials (GitHub token, Jira API token) are stored in `.env` files — never hardcoded
- `.env*` files are excluded from version control via `.gitignore`

### HTTP Security Headers
- Security headers (CSP, X-Frame-Options, etc.) are configured in `next.config.ts`

### Dependency Management
- [Dependabot](../.github/dependabot.yml) performs weekly dependency scans (every Monday 09:00 JST)
- Known moderate vulnerabilities from `@prisma/dev` (dev-only, no production runtime impact) are tracked and pending upstream resolution

### Development Workflow
- `main` branch is protected: direct pushes are prohibited, PR reviews and CI (Test / Typecheck / Lint / Build) are required
- Release versioning follows [Conventional Commits](https://www.conventionalcommits.org/) and is automated via release-please

---

## Scope

This tool is designed for **self-hosted, internal use** within your own infrastructure. Users are responsible for:

- Securing the SQLite database file (`dev.db`) and restricting file system access
- Rotating credentials (GitHub token, Jira API token) regularly
- Keeping the Node.js runtime and OS up to date
- Network-level access controls (this tool does not include authentication for the dashboard UI)

---

## Out of Scope

The following are **not** considered security vulnerabilities for this project:

- Issues requiring physical access to the host machine
- Vulnerabilities in `node_modules` dependencies already tracked by Dependabot
- Denial-of-service attacks against a publicly exposed instance (this tool is intended for internal networks)
