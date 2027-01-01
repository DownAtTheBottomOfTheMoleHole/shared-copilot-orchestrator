const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const actionPath = path.join(__dirname, "..", "action.yml");
const body = "A finding to fix.\nReview fingerprint: abc123";
const url = "https://github.com/owner/repository/issues/1";

for (const lookup of ["recent", "search"]) {
  test(`issue retry reuses exact body via ${lookup} lookup`, () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "orchestrator-issue-"));
    const action = fs.readFileSync(actionPath, "utf8");
    const match = action.match(/    - name: Create issue in caller repository\n[\s\S]*?      run: \|\n([\s\S]*?)\n    - name: Request fixes/);
    assert.ok(match);
    const script = match[1].replace(/^        /gm, "");
    const mockGh = path.join(directory, "gh");
    fs.writeFileSync(mockGh, `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const stored = process.env.MOCK_STORED;
const route = args.find((arg) => arg.startsWith("repos/") || arg === "user" || arg === "search/issues");
if (route === "user") {
  process.stdout.write("test-user");
} else if (route?.includes("/issues?") || route === "search/issues") {
  const filter = args[args.indexOf("--jq") + 1];
  if (!filter.includes(".user.login == env.TOKEN_OWNER") || !filter.includes('(.body // "") == env.ISSUE_BODY')) {
    process.exit(1);
  }
  const selected = route === "search/issues" ? "search" : "recent";
  if (selected === process.env.MOCK_LOOKUP && fs.existsSync(stored) &&
      fs.readFileSync(stored, "utf8") === process.env.ISSUE_BODY) {
    process.stdout.write(process.env.MOCK_URL);
  }
} else if (args[0] === "issue" && args[1] === "create") {
  fs.writeFileSync(stored, fs.readFileSync(args[args.indexOf("--body-file") + 1]));
  fs.appendFileSync(process.env.MOCK_CREATED, "created\\n");
  process.stdout.write(process.env.MOCK_URL);
} else {
  process.exit(1);
}
`);
    fs.chmodSync(mockGh, 0o755);
    const stored = path.join(directory, "stored");
    const created = path.join(directory, "created");
    const output = path.join(directory, "output");
    const summary = path.join(directory, "summary");
    const env = {
      ...process.env,
      PATH: `${directory}${path.delimiter}${process.env.PATH}`,
      TARGET_REPOSITORY: "owner/repository",
      ISSUE_TITLE: "Review findings",
      ISSUE_BODY: body,
      ISSUE_MARKER: "Review fingerprint: abc123",
      GITHUB_OUTPUT: output,
      GITHUB_STEP_SUMMARY: summary,
      MOCK_STORED: stored,
      MOCK_CREATED: created,
      MOCK_LOOKUP: lookup,
      MOCK_URL: url,
    };

    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const result = spawnSync("bash", ["-c", script], { encoding: "utf8", env });
        assert.equal(result.status, 0, result.stderr);
      }
      assert.equal(fs.readFileSync(stored, "utf8"), body);
      assert.equal(fs.readFileSync(created, "utf8"), "created\n");
      assert.equal(fs.readFileSync(output, "utf8"), `issue_url=${url}\nissue_url=${url}\n`);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
}
