/** Emits task-tracking instructions without reading prompts or writing a ledger. */
const context = [
  "For every task, invoke better-code:doing (or doing) if not already loaded.",
  "Follow its automatic tracking and completion checkpoint rules.",
  "Reconcile silently; report only tracking errors or ambiguity.",
].join("\n");

process.stdout.write(JSON.stringify({ additionalContext: context }) + "\n");
