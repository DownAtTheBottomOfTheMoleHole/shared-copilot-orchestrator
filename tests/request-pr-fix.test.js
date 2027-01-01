const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const scriptPath = path.join(__dirname, "..", "scripts", "request-pr-fix.sh");
const actionPath = path.join(__dirname, "..", "action.yml");

test("PR-comment handoff fails closed without invoking GitHub", () => {
  const result = spawnSync("/bin/bash", [scriptPath], {
    encoding: "utf8",
    env: { ...process.env, PATH: "/nonexistent" },
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /disabled because it cannot enforce the reviewed SHA/);
});

test("composite action retains the fail-closed PR-comment handoff", () => {
  const action = fs.readFileSync(actionPath, "utf8");

  assert.match(action, /handoff_mode:/);
  assert.match(action, /pr_comment_url:/);
  assert.match(action, /inputs\.handoff_mode == 'pull_request_comment'/);
  assert.match(action, /scripts\/request-pr-fix\.sh/);
  assert.doesNotMatch(action, /REVIEW_PAYLOAD="\$\(cat "\$\{PAYLOAD_FILE\}"\)"/);
});
