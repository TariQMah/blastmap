---
name: blastmap
description: Analyze codebase blast radius, circular dependencies, impacted tests, and generate a compact AGENTS.md architecture map without wasting LLM tokens.
---

# BlastMap Agent Skill

Use this skill BEFORE editing unfamiliar files or core modules so you immediately know every route, entrypoint, and test affected by your change.

## Commands

1. **Check blast radius of a file before editing it:**
   ```bash
   npx blastmap impact src/core/auth.ts --json
   ```

2. **Check PR impact and exact tests to run against `main`:**
   ```bash
   npx blastmap diff origin/main
   ```

3. **Generate a token-efficient `AGENTS.md` architecture map:**
   ```bash
   npx blastmap agents -o docs/ARCHITECTURE-MAP.md
   ```

4. **Launch the interactive isometric explorer locally:**
   ```bash
   npx blastmap
   ```
