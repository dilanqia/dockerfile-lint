# dockerfile-lint

[![npm version](https://img.shields.io/npm/v/dockerfile-lint.svg)](https://www.npmjs.com/package/dockerfile-lint)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org/)
[![CI](https://github.com/dilanqia/dockerfile-lint/actions/workflows/ci.yml/badge.svg)](https://github.com/dilanqia/dockerfile-lint/actions)

A fast, extensible linter for Dockerfiles. Catches security issues, enforces best practices, and optimizes image layers before you build.

## Installation

```bash
npm install -g dockerfile-lint
```

Or use locally:

```bash
npx dockerfile-lint Dockerfile
```

## Usage

```bash
# Lint a single file
dockerfile-lint Dockerfile

# Lint with JSON output
dockerfile-lint --format json Dockerfile

# Lint all Dockerfiles in a directory
dockerfile-lint --recursive ./docker/

# Exit with non-zero code on errors (CI-friendly)
dockerfile-lint --strict Dockerfile
```

### Programmatic API

```typescript
import { parse, pinnedVersionsRule, minimizeLayersRule, noSudoRule } from "dockerfile-lint";

const ast = parse(dockerfileContent, "Dockerfile");
const rules = [pinnedVersionsRule, minimizeLayersRule, noSudoRule];

for (const rule of rules) {
  const violations = rule.check(ast);
  for (const v of violations) {
    console.log(`${v.severity}: ${v.message} (line ${v.line})`);
  }
}
```

## Rules

| Rule | Severity | Description |
|------|----------|-------------|
| `pinned-versions` | ⚠️ error / warning | Detects unpinned base images (`FROM node` instead of `FROM node:20.11`) and unpinned package installs (`apt-get`, `npm install`, `pip install`) |
| `minimize-layers` | ℹ️ info / ⚠️ warning | Flags 3+ consecutive `RUN` instructions that could be combined, `apt-get update` in its own layer, and missing apt cache cleanup |
| `no-sudo` | ⚠️ warning | Detects `sudo` usage in `RUN` instructions — use `USER` directive instead |

### `pinned-versions` details

Checks for:
- Base images without version tags (`FROM ubuntu` → `FROM ubuntu:22.04`)
- `FROM image:latest` — explicit `latest` is still unpinned
- `apt-get install` without `=version` pinning
- `npm install` without `--save-exact`
- `pip install` without `==version`
- Accepts digest-pinned images (`@sha256:...`)

### `minimize-layers` details

Checks for:
- 3+ consecutive `RUN` instructions (combine with `&&`)
- `apt-get update` in a separate layer from `apt-get install` (stale cache risk)
- Missing `rm -rf /var/lib/apt/lists/*` after apt installs

### `no-sudo` details

Checks for:
- Any `sudo` usage in `RUN` instructions
- Recommends `USER` directive or multi-stage builds

## Parser

The built-in parser handles:
- Multi-line continuations (trailing `\`)
- Comments and blank lines
- Shell form vs exec form detection
- Flag parsing (`--from=builder`, `--chown=user:group`)

## Development

```bash
git clone https://github.com/dilanqia/dockerfile-lint.git
cd dockerfile-lint
npm install
npm test
```

## License

[MIT](LICENSE) © 2026 [dilanqia](https://github.com/dilanqia)

<!-- history: 2026-05-19 -->

<!-- history: 2026-05-24 -->

<!-- history: 2026-05-25 -->

<!-- history: 2026-05-27 -->

<!-- history: 2026-05-28 -->

<!-- history: 2026-05-29 -->
