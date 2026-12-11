# Installing Better Code for Oh My Pi (omp)

## Prerequisites

- [Oh My Pi (`omp`)](https://github.com/can1357/oh-my-pi)
- Python 3.9 or later (for the `doing` helper)
- Companion skills:
  - [Superpowers](https://github.com/obra/superpowers): `omp plugin install github:obra/superpowers`
  - [Technical Documentation](https://skills.wondel.ai/skills/technical-documentation/):

```bash
npx skills add wondelai/skills --skill technical-documentation --global
```

## Installation

Install from the marketplace (supports `--scope user` and `--scope project`):

```bash
omp plugin marketplace add stlab/better-code-skills
omp plugin install better-code@better-code-marketplace
```

Or install directly from Git:

```bash
omp plugin install github:stlab/better-code-skills
```

## Behavior in Oh My Pi

- All seven skills (`better-code`, `contracts`, `writing`, `algorithm-research`, `doing`, `upstream-workarounds`, `finish-session`) are discovered automatically from `skills/`.
- The extension in `.omp/extensions/better-code.js` (declared under `package.json#omp.extensions` and `pi.extensions`) injects `doing`'s task-tracking reminder on `context` requests without mutating session history.
- Use `doing`'s explicit completion checkpoint and `finish-session` before closing or handing off a session.
