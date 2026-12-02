<p align="center">
  <img src="./assets/banner.svg" alt="blastmap — Zero-LLM interactive isometric codebase map and blast-radius simulator" width="100%"/>
</p>

<p align="center">
  <a href="https://musbabaff.github.io/blastmap/"><strong>Live Interactive Demo</strong></a> ·
  <a href="https://github.com/musbabaff/blastmap/actions/workflows/ci.yml"><img src="https://github.com/musbabaff/blastmap/actions/workflows/ci.yml/badge.svg" alt="CI"/></a>
  <a href="https://www.npmjs.com/package/blastmap"><img src="https://img.shields.io/npm/v/blastmap?color=ff5e1a" alt="npm version"/></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License"/></a>
  <img src="https://img.shields.io/badge/dependencies-0-22c55e" alt="Zero Dependencies"/>
</p>

# blastmap

**Zero-LLM interactive isometric codebase map, blast-radius simulator, circular dependency detector, and `AGENTS.md` blueprint generator.**

Run `npx blastmap` in any TypeScript, JavaScript, Python, Go, or Rust repository — click any file to trace every downstream route, module, and test it breaks.

- **Zero LLM calls, zero API keys, 100% offline** — pure static dependency graph + Git commit churn analysis in milliseconds.
- **Exact blast-radius tracing** — BFS hop-by-hop impact across direct dependents, transitive dependents, entrypoints, routes, and required tests.
- **Tarjan SCC cycle detection** — pinpoint every circular dependency cycle and fail CI before architecture rots.
- **README-ready Isometric SVG** — export crisp layered architecture blueprints (`npx blastmap svg -o architecture.svg`).
- **Token-saving `AGENTS.md` generator** — hand Claude Code, Codex, and Cursor a compact (<150-line) map of keystones and tests before they burn tokens grepping.

---

## Quick Start

```bash
# Launch the interactive isometric explorer on http://127.0.0.1:4848
npx blastmap

# Check exact blast radius before editing a file
npx blastmap impact src/core/auth.ts

# Compute PR blast radius & required tests vs main
npx blastmap diff origin/main

# Export a README-ready isometric SVG architecture diagram
npx blastmap svg -o docs/architecture.svg

# Generate a compact AGENTS.md architecture map
npx blastmap agents -o docs/AGENTS-MAP.md
```

---

## How It Works

```mermaid
flowchart LR
  A["Local Repo (TS/JS/Py/Go/Rust)"] --> B["Static Import & Export Scanner"]
  A --> C["Git Churn History"]
  B --> D["Directed + Reverse Graph Engine"]
  C --> D
  D --> E["Interactive Isometric Explorer"]
  D --> F["Tarjan Cycle & Orphan Detector"]
  D --> G["AGENTS.md Blueprint + Isometric SVG"]
  D --> H["GitHub Action PR Impact Summary"]
```

---

## GitHub Action (PR Blast-Radius Gate)

Add automatic blast-radius reports and cycle checks to every pull request:

```yaml
name: BlastMap PR Impact
on: [pull_request]
jobs:
  blastmap:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
        with:
          fetch-depth: 0
      - uses: musbabaff/blastmap@v0.1.1
        with:
          base-ref: origin/${{ github.base_ref }}
          fail-on-cycles: 'true'
```

### Install as an Agent Skill

```bash
npx skills add musbabaff/blastmap
```

---

## Programmatic API

```ts
import { analyzeRepository, computeBlastRadius, renderAgentsBlueprint } from 'blastmap';

const graph = analyzeRepository(process.cwd());
const blast = computeBlastRadius(graph, 'src/core/auth.ts');

console.log(blast.riskTier, blast.impactedTests);
console.log(renderAgentsBlueprint(graph));
```

---

## Contributing

Language parser additions (C#, Java, Ruby, PHP, Swift, Kotlin), tsconfig path-alias support, and visualization themes are all welcome! See [CONTRIBUTING.md](./CONTRIBUTING.md) and our [`good first issue`](https://github.com/musbabaff/blastmap/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) list.

---

## License

MIT © [Mustafa Babayev](https://github.com/musbabaff)
