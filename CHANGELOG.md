# Changelog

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
