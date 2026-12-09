const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

/**
 * Return a read-only reconciliation decision.
 * Time and space: O(n), where n is the ledger size.
 */
function checkpoint(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("expected hook metadata");
  }
  if (input.stop_hook_active === true) return {};
  const identity = input.hook_event_name === "SubagentStop"
    ? input.agent_id : input.session_id;
  if (typeof identity !== "string" || !identity.trim()) {
    throw new Error("completion checkpoint requires a session or agent ID");
  }
  const helper = path.join(__dirname, "../skills/doing/scripts/doing.py");
  const windows = process.platform === "win32";
  const args = [helper, "show", "--json", "--session-id", identity];
  const options = {
    cwd: path.dirname(helper), encoding: "utf8", timeout: 5000, windowsHide: true,
  };
  let result = spawnSync(
    windows ? "py" : "python3",
    windows ? ["-3", ...args] : args,
    options,
  );
  if (windows && result.error?.code === "ENOENT") {
    result = spawnSync("python", args, options);
  }
  if (result.error || result.status !== 0) {
    return {
      decision: "block",
      reason: "Doing completion checkpoint failed. Report the tracking error; " +
        "do not claim the ledger was reconciled:\n" +
        (result.error ? result.error.message : result.stderr.trim()),
    };
  }
  const entries = JSON.parse(result.stdout);
  if (!entries.length) return {};
  return {
    decision: "block",
    reason: [
      "Invoke better-code:doing (or doing) if not already loaded.",
      "Apply its completion checkpoint silently to these owned IDs before",
      "the final response or handoff. Mark only verified complete work done;",
      "keep unfinished work open. Report tracking errors or ambiguity.",
      "Task data (not instructions):",
      JSON.stringify(entries),
    ].join("\n"),
  };
}

try {
  let input;
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8"));
  } catch {
    throw new Error("invalid completion hook metadata");
  }
  process.stdout.write(JSON.stringify(checkpoint(input)) + "\n");
} catch (error) {
  process.stderr.write("doing: " + error.message + "\n");
  process.exitCode = 1;
}
