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
    ["sonnet", "claude-sonnet-5-6"], ["sonnet5.6", "claude-sonnet-5-6"],
    ["Claude Sonnet 5.6", "claude-sonnet-5-6"], ["Claude Opus 5.5", "claude-opus-5-5"],
    ["opus", "claude-opus-5-6"], ["opus5.6", "claude-opus-5-6"],
    ["fable", "claude-fable-5-2"], ["fable 5.2", "claude-fable-5-2"],
    ["sonnet5.5", "claude-sonnet-5-5"], ["claude-sonnet-5-5", "claude-sonnet-5-5"],
    ["opus5.5", "claude-opus-5-5"], ["claude-opus-5-5", "claude-opus-5-5"],
    ["fable5.1", "claude-fable-5-1"], ["claude-fable-5-1", "claude-fable-5-1"],
    ["haiku5.5", "claude-haiku-5-5"], ["haiku", "haiku"], ["haiku9", "haiku9"],
    ["Haiku 4.5", "claude-haiku-4-5-20251001"], ["claude-haiku-4-5", "claude-haiku-4-5"],
    ["Opus 4.7", "claude-opus-4-7"], ["Opus 4.6", "claude-opus-4-6"],
    ["Mythos 5.2", "claude-mythos-5-2"], ["Mythos 5.1", "claude-mythos-5-1"],
    ["mythos", "mythos"], ["Claude Opus 5.9", "Claude Opus 5.9"],
    ["sonnet5", "claude-sonnet-5"],
    ["opus5", "claude-opus-5"], ["fable5", "claude-fable-5"],
    ["opus4.8", "claude-opus-4-8"], ["custom-model", "custom-model"],
  ]) {
    assert.equal(claude.normalizeModel(alias, "review", false), expected);
  }
  assert.equal(claude.normalizeModel(undefined, "rescue", true), "claude-opus-5-6");
  assert.equal(claude.defaultTimeoutForModel("claude-opus-5-6"), "45m0s");
  assert.equal(claude.defaultTimeoutForModel("claude-fable-5-2"), "60m0s");
});

test("Claude can delegate a family alias to the CLI without overriding the bridge pins", () => {
  for (const family of ["sonnet", "opus", "haiku", "fable"]) {
    const model = claude.normalizeModel(`cli:${family}`, "review", false);
    const args = claude.buildClaudeArgs("check", { model });
    assert.equal(args[args.indexOf("--model") + 1], family);
  }
  for (const custom of ["cli:custom", "cli:opus5.5", "cli:sonnet-preview"]) {
    assert.equal(claude.normalizeModel(custom, "review", false), custom);
  }
});

test("Antigravity resolves CLI display names and keeps each model's effort", () => {
  for (const [name, id, levels] of [
    ["Gemini Helium", "gemini-helium", ["Low", "Medium", "High", "XHigh"]],
    ["Gemini Hydrogen", "gemini-4-hydrogen", ["Low", "Medium", "High", "XHigh"]],
    ["Gemini Neon", "gemini-4-neon", ["Low", "Medium", "High", "XHigh"]],
    ["Gemini Carbon", "gemini-4-carbon", ["Low", "Medium", "High"]],
    ["Claude Sonnet 5.5", "claude-sonnet-5-5", ["Low", "Medium", "High"]],
    ["Claude Opus 5.5", "claude-opus-5-5", ["Low", "Medium", "High"]],
  ]) {
    for (const level of levels) {
      const expected = `${id}-${level.toLowerCase()}`;
      for (const input of [expected, `${name} (${level})`]) {
        assert.equal(antigravity.normalizeModel(input, "review", false), expected, input);
      }
    }
  }
  assert.equal(antigravity.normalizeModel("Orchestrator (Carbon)"), "gemini-pro-orchestrator");
  assert.equal(antigravity.normalizeModel("Orchestrator (Neon)"), "gemini-pro-orchestrator-neon");
});

test("bundled Antigravity selects current defaults and preserves explicit model pins", () => {
  for (const command of ["review", "rescue", "setup"]) {
    assert.equal(antigravity.normalizeModel(undefined, command, false), "gemini-helium-medium");
  }
  assert.equal(antigravity.normalizeModel(undefined, "adversarial-review", false), "gemini-helium-high");
  assert.equal(antigravity.normalizeModel(undefined, "review", true), "gemini-4-neon-xhigh");
  for (const [alias, expected] of [
    ["helium", "gemini-helium-medium"],
    ["helium-low", "gemini-helium-low"],
    ["helium-medium", "gemini-helium-medium"],
    ["helium-high", "gemini-helium-high"],
    ["helium-xhigh", "gemini-helium-xhigh"],
    ["Gemini Helium (XHigh)", "gemini-helium-xhigh"],
    ["helium-custom", "helium-custom"],
    ["hydrogen", "gemini-4-hydrogen-medium"],
    ["hydrogen-high", "gemini-4-hydrogen-high"],
    ["gemini-4-hydrogen-medium", "gemini-4-hydrogen-medium"],
    ["gemini-flash-low", "gemini-helium-low"],
    ["flash", "gemini-helium-medium"],
    ["flash-high", "gemini-helium-high"],
    ["pro", "gemini-4-carbon-high"],
    ["pro-medium", "gemini-4-carbon-medium"],
    ["pro-low", "gemini-4-carbon-low"],
    ["hydrogen-xhigh", "gemini-4-hydrogen-xhigh"],
    ["neon-xhigh", "gemini-4-neon-xhigh"],
    ["carbon", "gemini-4-carbon-medium"],
    ["sonnet", "claude-sonnet-5-5-medium"],
    ["opus", "claude-opus-5-5-medium"],
    ["opus5.5", "claude-opus-5-5-medium"],
    ["Claude Opus 5.5", "claude-opus-5-5-medium"],
    ["Claude Sonnet 5.5 (Thinking)", "claude-sonnet-5-5-medium"],
    ["claude/opus-5-5-high", "claude/opus-5-5-high"],
    ["gemini:neon-high", "gemini:neon-high"],
    ["opus-high", "claude-opus-5-5-high"],
    ["sonnet5.5-low", "claude-sonnet-5-5-low"],
    ["sonnet-high", "claude-sonnet-5-5-high"],
    ["sonnet5.6-high", "sonnet5.6-high"],
    ["opus-xhigh", "opus-xhigh"],
    ["carbon-xhigh", "carbon-xhigh"],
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
          assert.equal(args[args.indexOf("--model") + 1], "claude-sonnet-5-6");
          assert.equal(options.timeoutMs, 70);
          return { status: mode === "failed-smoke" ? 1 : 0, stdout: "OK", stderr: "" };
        },
        runPrompt: (options) => {
          smokeCalls++;
          assert.equal(options.model, "gemini-helium-medium");
          assert.equal(options.timeout, "70ms");
          return { success: mode !== "failed-smoke" };
        },
      });
      assert.equal(result.model, provider === "claude" ? "claude-sonnet-5-6" : "gemini-helium-medium");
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
    assert.equal(payload.model, "claude-fable-5-2");
    assert.equal(payload.timeout, "60m0s");
    assert.doesNotMatch(payload.prompt, /\{\{[A-Z_]+\}\}/);
    assert.match(payload.prompt, allowEdits ? /Use Edit and Write only within/ : /Do not edit files\. This run is investigation/);
  }
});

test("Claude arguments forward only the selected effort level", () => {
  const bridge = claude;
  for (const effort of ["low", "medium", "high", "xhigh", "max"]) {
    const { options } = bridge.parseArgs(["--effort", effort]);
    bridge.validateCommandOptions("adversarial-review", options);
    const args = bridge.buildClaudeArgs("check", options);
    assert.equal(args[args.indexOf("--effort") + 1], effort);
  }
  assert.equal(bridge.buildClaudeArgs("check").includes("--effort"), false);
  assert.throws(() => bridge.parseArgs(["--effort"]), /Missing value/);
  assert.throws(() => bridge.validateCommandOptions("setup", { effort: "low" }), /not valid/);
  assert.throws(() => bridge.validateCommandOptions("review", { effort: "ultracode" }), /Invalid --effort/);
});

test("Claude effort overrides take precedence over deep and adversarial defaults", () => {
  const dryRun = (command, ...flags) => invoke("claude", command, "--dry-run", "--json", ...flags);
  for (const [command, flags, model, timeout, effort] of [
    ["review", [], "claude-sonnet-5-6", "15m0s", undefined],
    ["rescue", [], "claude-sonnet-5-6", "15m0s", undefined],
    ["review", ["--model", "opus"], "claude-opus-5-6", "45m0s", undefined],
    ["review", ["--model", "cli:opus"], "opus", "45m0s", undefined],
    ["rescue", ["--model", "cli:fable"], "fable", "60m0s", undefined],
    ["adversarial-review", ["--model", "cli:sonnet"], "sonnet", "15m0s", "high"],
    ["review", ["--deep"], "claude-opus-5-6", "45m0s", "xhigh"],
    ["rescue", ["--deep"], "claude-opus-5-6", "45m0s", "xhigh"],
    ["adversarial-review", [], "claude-opus-5-6", "45m0s", "high"],
    ["adversarial-review", ["--deep"], "claude-opus-5-6", "45m0s", "xhigh"],
    ["adversarial-review", ["--model", "sonnet"], "claude-sonnet-5-6", "15m0s", "high"],
    ["adversarial-review", ["--effort", "low"], "claude-opus-5-6", "45m0s", "low"],
    ["adversarial-review", ["--deep", "--effort", "max", "--timeout", "8m"], "claude-opus-5-6", "8m", "max"],
  ]) {
    const result = dryRun(command, ...flags);
    assert.equal(result.status, 0, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.model, model);
    assert.equal(payload.effort, effort);
    assert.equal(payload.timeout, timeout);
    assert.ok(payload.prompt.includes(`selected hard timeout (${timeout})`));
  }
  const invalid = dryRun("adversarial-review", "--effort", "typo");
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Invalid --effort/);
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


test("Antigravity setup keeps its own one-minute deadline even for Neon XHigh", () => {
  const result = antigravity.runSetupCheck({ deep: true }, {
    now: () => 0,
    run: (_command, _args, options) => {
      assert.equal(options.timeoutMs, 60_000);
      return { status: 1 };
    },
  });
  assert.equal(result.timeout, "1m0s");
  assert.equal(result.smoke.skipped, true);
});

test("Antigravity selected timeout reaches every bundled provider prompt", () => {
  for (const command of ["review", "adversarial-review", "rescue"]) {
    for (const [flags, expected] of [
      [[], "15m0s"],
      [["--deep"], "45m0s"],
      [["--model", "neon-xhigh"], "45m0s"],
      [["--model", "helium-xhigh"], "15m0s"],
      [["--print-timeout", "30m0s"], "30m0s"],
      [["--deep", "--print-timeout", "30s"], "30s"],
    ]) {
      const result = invoke("antigravity", command, "--dry-run", "--json", ...flags);
      assert.equal(result.status, 0, result.stderr);
      const payload = JSON.parse(result.stdout);
      assert.equal(payload.timeout, expected);
      assert.ok(payload.prompt.includes(`selected hard timeout (${expected})`));
      assert.doesNotMatch(payload.prompt, /\{\{TIMEOUT\}\}|within five minutes/);
    }
  }
});
