# Contributing to blastmap

Thanks for helping make **blastmap** sharper!

## Great First Contributions

- **New language import parsers** in `src/scanner.ts` (Java, C#, Kotlin, Swift, Ruby, PHP, Elixir).
- **`tsconfig.json` `paths` alias resolver** for monorepos (`@/*`, `~/*`).
- **PR comment formatter & SARIF export** for circular dependencies.

## Development

```bash
git clone https://github.com/musbabaff/blastmap.git
cd blastmap
pnpm install
pnpm verify
```

Keep zero runtime dependencies (`dependencies: {}`) and add regression tests in `test/` using `node:test`.
