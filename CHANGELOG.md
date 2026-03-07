# Changelog

## [1.0.1](https://github.com/heki1224/team-metrics-tool/compare/v1.0.0...v1.0.1) (2026-03-07)


### Bug Fixes

* **github:** add NaN guard for GITHUB_INITIAL_FETCH_DAYS in all collectors ([4e2eed3](https://github.com/heki1224/team-metrics-tool/commit/4e2eed380ffc44a07792713dc2445d34727b91fe))
* resolve bugs, N+1 queries, and security gaps found in code review ([0ca38d7](https://github.com/heki1224/team-metrics-tool/commit/0ca38d702f33342d0f1afce1059f020291169c70))
* resolve bugs, N+1 queries, and security gaps found in code review ([4515957](https://github.com/heki1224/team-metrics-tool/commit/4515957bf79783c8c7d265da6a998b3e62e843b9))
* **validateEnv:** revert [::1] removal — WHATWG URL preserves brackets in hostname ([7519d8e](https://github.com/heki1224/team-metrics-tool/commit/7519d8e0be392d401ee4c91f337520a455809f9f))

## 1.0.0 (2026-03-01)


### Bug Fixes

* **collectors:** add initial fetch period limit for GitHub and Google Calendar ([0eb10dc](https://github.com/heki1224/team-metrics-tool/commit/0eb10dc922e57347acc073f5b0963edd8471ce3a))
* **deps:** downgrade eslint from v10 to v9 to restore CI ([#8](https://github.com/heki1224/team-metrics-tool/issues/8)) ([9990b8a](https://github.com/heki1224/team-metrics-tool/commit/9990b8a4370585d39f7965dc1a2caa78c00ce7da))
* **jira:** add exponential backoff retry for 429 rate limit errors ([baa5753](https://github.com/heki1224/team-metrics-tool/commit/baa57531312bc949ab76d6ef7132057826d56f45))
* **jira:** enforce minimum 30/60/90s backoff regardless of Retry-After header ([97313f3](https://github.com/heki1224/team-metrics-tool/commit/97313f3dfa7951c689e46195c9dadd212af020d7))
* **jira:** increase retry backoff to 30/60/90s and add 1s page interval ([16eb0ac](https://github.com/heki1224/team-metrics-tool/commit/16eb0accee96eb5a1dc82f8d1d5e7ccc9d82912c))
* **jira:** migrate deprecated /search endpoint to /search/jql ([4bfbaaa](https://github.com/heki1224/team-metrics-tool/commit/4bfbaaa57b6cd8374498039f8bffd0ec0a2a37e8))
* **jira:** migrate to cursor-based pagination (nextPageToken) and fix scheduler hot-reload duplication ([338db1c](https://github.com/heki1224/team-metrics-tool/commit/338db1c1df5ef0a3bb0eaf5d2d8b78ad70bbd6aa))
* **jira:** reduce maxResults to 25 and increase page interval to 2s ([791ca3c](https://github.com/heki1224/team-metrics-tool/commit/791ca3cf15d378bd6ad62c0c47164dc409525022))
* **jira:** support multiple project keys and limit initial fetch period ([15a760d](https://github.com/heki1224/team-metrics-tool/commit/15a760dcd892a1b5b2c1a73c4c25789e6911bbed))


### Reverts

* **jira:** restore maxResults to 100 and page interval to 1s ([6891235](https://github.com/heki1224/team-metrics-tool/commit/68912355d3c81a912a28bea015ff2be8b75b617a))

## [1.1.0](https://github.com/heki1224/team-metrics-tool/compare/v1.0.3...v1.1.0) (2026-02-25)


### Features

* **collectors:** optimize data fetch (delta sync, soft delete, GraphQL) ([#5](https://github.com/heki1224/team-metrics-tool/issues/5)) ([a79c73a](https://github.com/heki1224/team-metrics-tool/commit/a79c73ab518e457f29e927e6c02185178edd6c60))


### Bug Fixes

* clear-text logging of sensitive env vars を修正 ([#20](https://github.com/heki1224/team-metrics-tool/issues/20)) ([e93a7d0](https://github.com/heki1224/team-metrics-tool/commit/e93a7d0823baf44395bae272bce1c0b8eddde610))
* **metrics:** align DORA metrics accuracy (MTTR total incident count) ([#3](https://github.com/heki1224/team-metrics-tool/issues/3)) ([57f8f0a](https://github.com/heki1224/team-metrics-tool/commit/57f8f0aaf6f2ce0bc463bfeed2f161938348aaef))

## [1.0.4](https://github.com/heki1224/team-metrics-tool/compare/v1.0.3...v1.0.4) (2026-02-23)


### Bug Fixes

* clear-text logging of sensitive env vars を修正 ([#20](https://github.com/heki1224/team-metrics-tool/issues/20)) ([e93a7d0](https://github.com/heki1224/team-metrics-tool/commit/e93a7d0823baf44395bae272bce1c0b8eddde610))

## [1.0.3](https://github.com/heki1224/team-metrics-tool/compare/v1.0.2...v1.0.3) (2026-02-22)


### Bug Fixes

* rate limiter メモリリークと GitHub 入力バリデーション不足を修正 ([#16](https://github.com/heki1224/team-metrics-tool/issues/16)) ([fbd004d](https://github.com/heki1224/team-metrics-tool/commit/fbd004d9fd4180362483d894a540f724e4f6365d))

## [1.0.2](https://github.com/heki1224/team-metrics-tool/compare/v1.0.1...v1.0.2) (2026-02-22)


### Bug Fixes

* README と .env.example の記載ミスを修正 ([201087a](https://github.com/heki1224/team-metrics-tool/commit/201087a6afcead0bd1f6b26824709a66c03ba286))
* release-please-action の参照先を googleapis に更新 ([5e38e80](https://github.com/heki1224/team-metrics-tool/commit/5e38e80b936aabccef8928dbdeabb1d41f33253b))

## [1.0.1](https://github.com/heki1224/team-metrics-tool/compare/v1.0.0...v1.0.1) (2026-02-21)


### Bug Fixes

* minimatch overrides で HIGH 脆弱性 14 件を解消 ([4a83ec5](https://github.com/heki1224/team-metrics-tool/commit/4a83ec5ff3c7226ab7f44fd8a3bf8be3d9d34781))

## 1.0.0 (2026-02-21)


### Features

* Four Keys / SPACE dashboard with tests and security hardening ([3258403](https://github.com/heki1224/team-metrics-tool/commit/3258403ef27cc44022c67633ba97bec237cf017b))
* Google Calendar 連携による SPACE E (Efficiency) の補強 ([#1](https://github.com/heki1224/team-metrics-tool/issues/1)) ([5047464](https://github.com/heki1224/team-metrics-tool/commit/50474640f278f1239bbcdcac3e76a0f6aa55ed1c))


### Bug Fixes

* add .env.example to repo and exclude from gitignore wildcard ([098229d](https://github.com/heki1224/team-metrics-tool/commit/098229d4d593031fdd92aa57e9bf5d80833b6ddf))
* afterEach を vitest の import に追加 ([24a68c3](https://github.com/heki1224/team-metrics-tool/commit/24a68c3443ffec0980683f8207d8d2a0612e5b9c))
