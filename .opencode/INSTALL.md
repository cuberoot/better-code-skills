# Installing Better Code for OpenCode

## Prerequisites

- [OpenCode](https://opencode.ai) V2 (2.0.4 or later) or V1
- Node.js 22.20 or later
- Python 3.9 or later (for the `doing` helper)
- Companion skills:
  - [Superpowers](https://github.com/obra/superpowers/blob/main/.opencode/INSTALL.md) OpenCode plugin
  - [Technical Documentation](https://skills.wondel.ai/skills/technical-documentation/):

```bash
npx skills add wondelai/skills --skill technical-documentation --global --agent opencode
```

## Installation

### OpenCode V2 (2.0.4 or later)

Add `better-code` to `plugins` in `~/.config/opencode/opencode.jsonc` (or your project's `opencode.jsonc`):

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "superpowers@git+https://github.com/obra/superpowers.git",
    "better-code@git+https://github.com/stlab/better-code-skills.git"
  ]
}
```

For a local checkout on V2, point `plugins` at the repository directory containing `index.js`.

### OpenCode V1

Add `better-code` to `plugin` in your V1 `opencode.json`:

```json
{
  "plugin": [
    "superpowers@git+https://github.com/obra/superpowers.git",
    "better-code@git+https://github.com/stlab/better-code-skills.git"
  ]
}
```

## Behavior in OpenCode

- All seven skills (`better-code`, `contracts`, `writing`, `algorithm-research`, `doing`, `upstream-workarounds`, `finish-session`) are registered natively with OpenCode's `skill` tool.
- The plugin injects `doing`'s task-tracking reminder on session requests (`context`, `compaction`, and `generate` on V2; `experimental.chat.messages.transform` on V1).
- OpenCode does not dispatch `Stop`/`SubagentStop` blocking hooks. Use `doing`'s explicit completion checkpoint and `finish-session` before closing or handing off a session.

## Updating and Pinning

To pin a release that includes the OpenCode plugin, append its tag to the git spec:

```jsonc
{
  "plugins": [
    "better-code@git+https://github.com/stlab/better-code-skills.git#RELEASE_TAG"
  ]
}
```

Replace `RELEASE_TAG` with a published tag that contains
`.opencode/plugins/better-code.js`. Tags through `v1.3.1` do not include the
OpenCode plugin.
