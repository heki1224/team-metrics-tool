import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { validateGithubConfig, validateJiraUrl } from "../validateEnv";

const originalEnv = process.env;

beforeEach(() => {
  process.env = {
    ...originalEnv,
    GITHUB_TOKEN: "ghp_testtoken",
    GITHUB_ORG: "my-org",
    GITHUB_REPOS: "repo1,repo2",
  };
});

afterEach(() => {
  process.env = originalEnv;
});

describe("validateJiraUrl", () => {
  it("undefined は許可（Jira 未設定は OK）", () => {
    expect(() => validateJiraUrl(undefined)).not.toThrow();
  });

  it("有効な atlassian.net URL は許可", () => {
    expect(() => validateJiraUrl("https://my-org.atlassian.net")).not.toThrow();
  });

  it("HTTP は拒否", () => {
    expect(() => validateJiraUrl("http://my-org.atlassian.net")).toThrow("HTTPS");
  });

  it("非 atlassian.net ドメインは拒否", () => {
    expect(() => validateJiraUrl("https://evil.example.com")).toThrow("atlassian.net");
  });

  it("127.x.x.x（ループバック）は拒否", () => {
    expect(() => validateJiraUrl("https://127.0.0.1")).toThrow("internal");
  });

  it("169.254.x.x（AWS メタデータエンドポイント）は拒否", () => {
    expect(() => validateJiraUrl("https://169.254.169.254")).toThrow("internal");
  });

  it("0.0.0.0 は拒否", () => {
    expect(() => validateJiraUrl("https://0.0.0.0")).toThrow("internal");
  });

  it("IPv6 ::1（ループバック）は拒否", () => {
    expect(() => validateJiraUrl("https://[::1]")).toThrow("internal");
  });
});

describe("validateGithubConfig", () => {
  describe("GITHUB_TOKEN", () => {
    it("throws when GITHUB_TOKEN is not set", () => {
      delete process.env.GITHUB_TOKEN;
      expect(() => validateGithubConfig()).toThrow("GITHUB_TOKEN is not set");
    });

    it("passes with a token set", () => {
      expect(() => validateGithubConfig()).not.toThrow();
    });
  });

  describe("GITHUB_ORG", () => {
    it("throws when GITHUB_ORG is not set", () => {
      delete process.env.GITHUB_ORG;
      expect(() => validateGithubConfig()).toThrow("GITHUB_ORG is not set");
    });

    it("passes with a valid single-char org name", () => {
      process.env.GITHUB_ORG = "a";
      expect(() => validateGithubConfig()).not.toThrow();
    });

    it("passes with a valid org name", () => {
      process.env.GITHUB_ORG = "valid-org-123";
      expect(() => validateGithubConfig()).not.toThrow();
    });

    it("throws when org name contains a space", () => {
      process.env.GITHUB_ORG = "my org";
      expect(() => validateGithubConfig()).toThrow(
        "GITHUB_ORG contains invalid characters"
      );
    });

    it("throws when org name contains a slash", () => {
      process.env.GITHUB_ORG = "my/org";
      expect(() => validateGithubConfig()).toThrow(
        "GITHUB_ORG contains invalid characters"
      );
    });

    it("throws when org name starts with a hyphen", () => {
      process.env.GITHUB_ORG = "-invalid";
      expect(() => validateGithubConfig()).toThrow(
        "GITHUB_ORG contains invalid characters"
      );
    });

    it("throws when org name ends with a hyphen", () => {
      process.env.GITHUB_ORG = "invalid-";
      expect(() => validateGithubConfig()).toThrow(
        "GITHUB_ORG contains invalid characters"
      );
    });

    it("throws when org name contains consecutive hyphens", () => {
      process.env.GITHUB_ORG = "my--org";
      expect(() => validateGithubConfig()).toThrow(
        "GITHUB_ORG contains invalid characters"
      );
    });

    it("throws when org name exceeds 39 characters", () => {
      process.env.GITHUB_ORG = "a".repeat(40);
      expect(() => validateGithubConfig()).toThrow(
        "GITHUB_ORG contains invalid characters"
      );
    });

    it("passes with an org name of exactly 39 characters", () => {
      process.env.GITHUB_ORG = "a".repeat(39);
      expect(() => validateGithubConfig()).not.toThrow();
    });
  });

  describe("GITHUB_REPOS", () => {
    it("warns but does not throw when GITHUB_REPOS is empty", () => {
      process.env.GITHUB_REPOS = "";
      expect(() => validateGithubConfig()).not.toThrow();
    });

    it("passes with valid repo names", () => {
      process.env.GITHUB_REPOS = "repo-1,my.repo,repo_name";
      expect(() => validateGithubConfig()).not.toThrow();
    });

    it("throws when a repo name contains a slash", () => {
      process.env.GITHUB_REPOS = "valid-repo,../evil";
      expect(() => validateGithubConfig()).toThrow(
        "GITHUB_REPOS contains invalid repo name"
      );
    });

    it("throws when a repo name contains path traversal", () => {
      process.env.GITHUB_REPOS = "repo/../secret";
      expect(() => validateGithubConfig()).toThrow(
        "GITHUB_REPOS contains invalid repo name"
      );
    });

    it("throws when a repo name contains special characters", () => {
      process.env.GITHUB_REPOS = "repo;rm -rf /";
      expect(() => validateGithubConfig()).toThrow(
        "GITHUB_REPOS contains invalid repo name"
      );
    });

    it("throws when a repo name exceeds 100 characters", () => {
      process.env.GITHUB_REPOS = "a".repeat(101);
      expect(() => validateGithubConfig()).toThrow(
        "GITHUB_REPOS contains invalid repo name"
      );
    });
  });
});
