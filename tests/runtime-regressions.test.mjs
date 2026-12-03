import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as claude from "../scripts/claude-bridge.mjs";
import * as antigravity from "../scripts/antigravity-bridge.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const invoke = (provider, ...args) => spawnSync(process.execPath, [
  path.join(root, "scripts", `${provider}-bridge.mjs`), ...args,
], { encoding: "utf8", timeout: 10000 });

test("bundled Claude aliases select current models and retain explicit pins", () => {
  for (const [alias, expected] of [
    ["sonnet", "claude-sonnet-5-5"], ["sonnet5.5", "claude-sonnet-5-5"],
    ["sonnet5", "claude-sonnet-5"],
    ["opus", "claude-opus-5-5"], ["opus5.5", "claude-opus-5-5"],
    ["fable", "claude-fable-5-1"], ["fable 5.1", "claude-fable-5-1"],
    ["opus5", "claude-opus-5"], ["fable5", "claude-fable-5"],
    ["opus4.8", "claude-opus-4-8"], ["custom-model", "custom-model"],
  ]) {
    assert.equal(claude.normalizeModel(alias, "review", false), expected);
  }
  assert.equal(claude.normalizeModel(undefined, "rescue", true), "claude-opus-5-5");
  assert.equal(claude.defaultTimeoutForModel("claude-opus-5-5"), "45m0s");
  assert.equal(claude.defaultTimeoutForModel("claude-fable-5-1"), "60m0s");
});

test("bundled Antigravity selects current defaults and preserves explicit model pins", () => {
  for (const command of ["review", "rescue", "setup"]) {
    assert.equal(antigravity.normalizeModel(undefined, command, false), "gemini-4-hydrogen-medium");
  }
  assert.equal(antigravity.normalizeModel(undefined, "adversarial-review", false), "gemini-4-hydrogen-high");
  assert.equal(antigravity.normalizeModel(undefined, "review", true), "gemini-4-neon-xhigh");
  for (const [alias, expected] of [
    ["flash", "gemini-4-hydrogen-medium"],
    ["flash-high", "gemini-4-hydrogen-high"],
    ["pro", "gemini-4-carbon-high"],
    ["pro-low", "gemini-4-carbon-low"],
    ["hydrogen-xhigh", "gemini-4-hydrogen-xhigh"],
    ["neon-xhigh", "gemini-4-neon-xhigh"],
    ["carbon", "gemini-4-carbon-medium"],
    ["sonnet", "claude-sonnet-5-5-medium"],
    ["opus", "claude-opus-5-5-medium"],
    ["opus5.5", "claude-opus-5-5-medium"],
    ["gemini-3.5-flash-medium", "Gemini 3.5 Flash (Medium)"],
    ["gemini-3.8-flash-high", "Gemini 3.8 Flash (High)"],
    ["gemini-3.1-pro-low", "Gemini 3.1 Pro (Low)"],
    ["claude-opus-4-6", "Claude Opus 4.6 (Thinking)"],
    ["claude-opus-5-5", "claude-opus-5-5"],
    ["claude-sonnet-5-5-high", "claude-sonnet-5-5-high"],
    ["custom-model", "custom-model"],
  ]) {
    assert.equal(antigravity.normalizeModel(alias, "review", false), expected, alias);
  }
});

test("bundled Antigravity never accepts an unrelated transcript for empty stdout", () => {
  const result = antigravity.commandReport({ status: 0, stdout: "", stderr: "" }, {
    transcriptLookup: () => assert.fail("Must not consult global transcripts"),
  });
  assert.equal(result.success, false);
  assert.equal(result.result, "");
  assert.equal(result.transcriptPath, null);
  assert.equal(result.conversationId, null);
});

test("bundled Claude edit permissions require rescue opt-in", () => {
  const read = claude.buildClaudeArgs("investigate");
  assert.equal(read.includes("--allowedTools"), false);
  assert.equal(read[read.indexOf("--tools") + 1], "Read,Glob,Grep,Bash");
  const edit = claude.buildClaudeArgs("fix", { allowEdits: true });
  assert.equal(edit[edit.indexOf("--tools") + 1], "Read,Glob,Grep,Bash,Edit,Write");
  assert.equal(edit[edit.indexOf("--allowedTools") + 1], "Edit,Write");
  for (const command of ["review", "adversarial-review", "setup"]) {
    assert.throws(() => claude.validateCommandOptions(command, { "allow-edits": true }));
  }
  claude.validateCommandOptions("rescue", { "allow-edits": true });
});

for (const [provider, bridge, timeoutKey] of [
  ["claude", claude, "timeout"], ["antigravity", antigravity, "print-timeout"],
]) {
  test(`${provider} setup shares a deadline and skips smoke after failure`, () => {
    for (const mode of ["success", "failed-version", "expired-version", "failed-smoke"]) {
      let now = 0;
      let calls = 0;
      let smokeCalls = 0;
      const result = bridge.runSetupCheck({ [timeoutKey]: "100ms" }, {
        now: () => now,
        run: (_command, args, options) => {
          calls++;
          if (args[0] === "--version") {
            assert.equal(options.timeoutMs, 100);
            now += mode === "expired-version" ? 100 : 30;
            return { status: mode === "failed-version" ? 1 : 0, stdout: "version", stderr: "" };
          }
          smokeCalls++;
          assert.equal(options.timeoutMs, 70);
          return { status: mode === "failed-smoke" ? 1 : 0, stdout: "OK", stderr: "" };
        },
        runPrompt: (options) => {
          smokeCalls++;
          assert.equal(options.timeout, "70ms");
          return { success: mode !== "failed-smoke" };
        },
      });
      assert.equal(result.ready, mode === "success", mode);
      const skipped = mode === "failed-version" || mode === "expired-version";
      assert.equal(smokeCalls, skipped ? 0 : 1, mode);
      if (skipped) {
        assert.equal(calls, 1);
        assert.equal(result.smoke.skipped, true);
      }
    }
  });

  test(`${provider} CLI rejects bad options and timeout values before dry-run`, () => {
    for (const args of [
      ["--unknown", "value"], [`--${timeoutKey}`, "invalid"],
      ["--model", "custom", "--deep"],
    ]) {
      const result = invoke(provider, "review", "--dry-run", ...args);
      assert.equal(result.status, 1, result.stdout);
      assert.match(result.stderr, /Unknown option|Invalid timeout|either/);
    }
  });
}

test("bundled rescue prompt reflects explicit edit authorization", () => {
  for (const allowEdits of [false, true]) {
    const result = invoke("claude", "rescue", "--dry-run", "--json", "--model", "fable",
      ...(allowEdits ? ["--allow-edits"] : []));
    assert.equal(result.status, 0, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.model, "claude-fable-5-1");
    assert.equal(payload.timeout, "60m0s");
    assert.doesNotMatch(payload.prompt, /\{\{[A-Z_]+\}\}/);
    assert.match(payload.prompt, allowEdits ? /Use Edit and Write only within/ : /Do not edit files\. This run is investigation/);
  }
});

test("Claude review timeout defaults and explicit overrides reach rendered prompts", () => {
  for (const [command, model, defaultTimeout] of [
    ["review", "sonnet", "15m0s"],
    ["adversarial-review", "opus", "45m0s"],
    ["rescue", "fable", "60m0s"],
  ]) {
    for (const explicitTimeout of [undefined, "7m30s", "90m0s"]) {
      const expected = explicitTimeout ?? defaultTimeout;
      const result = invoke("claude", command, "--dry-run", "--json", "--model", model,
        ...(explicitTimeout ? ["--timeout", explicitTimeout] : []));
      assert.equal(result.status, 0, result.stderr);
      const payload = JSON.parse(result.stdout);
      assert.equal(payload.timeout, expected);
      assert.ok(payload.prompt.includes(`selected hard timeout (${expected})`));
      assert.doesNotMatch(payload.prompt, /\{\{TIMEOUT\}\}/);
    }
  }
});


test("Antigravity selected timeout reaches every bundled provider prompt", () => {
  for (const command of ["review", "adversarial-review", "rescue"]) {
    for (const timeout of [undefined, "30s", "15m0s"]) {
      const result = invoke("antigravity", command, "--dry-run", "--json",
        ...(timeout ? ["--print-timeout", timeout] : []));
      assert.equal(result.status, 0, result.stderr);
      const payload = JSON.parse(result.stdout);
      assert.equal(payload.timeout, timeout ?? "5m0s");
      assert.ok(payload.prompt.includes(`selected hard timeout (${timeout ?? "5m0s"})`));
      assert.doesNotMatch(payload.prompt, /\{\{TIMEOUT\}\}|within five minutes/);
    }
  }
});
