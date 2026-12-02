#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { renderAgentsBlueprint, renderArchitectureSvg, renderDiffMarkdown } from './generators.js';
import { analyzeDiffImpact, analyzeRepository, computeBlastRadius } from './graph.js';
import { startExplorerServer } from './server.js';

function printHelp(): void {
  console.log(`
blastmap — Zero-LLM interactive isometric codebase map & blast-radius simulator

USAGE
  blastmap [serve] [dir]         Launch interactive isometric explorer (default port 4848)
  blastmap impact <file> [dir]   Calculate exact blast radius of editing <file>
  blastmap diff [baseRef]        Compute PR blast radius vs git base ref (default: HEAD~1)
  blastmap svg [dir] [-o file]   Export isometric architecture SVG for README/docs
  blastmap agents [dir] [-o f]   Generate token-efficient AGENTS.md architecture blueprint
  blastmap scan [dir] [--json]   Print repository summary, keystones, and circular cycles

OPTIONS
  --port <num>                   Port for interactive explorer (default: 4848)
  --json                         Emit machine-readable JSON output
  --fail-on-cycles               Exit with code 1 if circular dependencies exist
  -o, --out <path>               Write output to file instead of stdout
  --help, -h                     Show this help
  --version, -v                  Show version
`);
}

function getFlag(args: string[], ...flags: string[]): string | undefined {
  for (const f of flags) {
    const idx = args.indexOf(f);
    if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  }
  return undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    printHelp();
    return;
  }
  if (args.includes('--version') || args.includes('-v')) {
    console.log('0.1.0');
    return;
  }

  const knownCmds = new Set(['serve', 'impact', 'diff', 'svg', 'agents', 'scan']);
  const cmd = args[0] && knownCmds.has(args[0]) ? args[0] : 'serve';
  const rest = cmd === args[0] ? args.slice(1) : args;
  const positional = rest.filter((a, i) => !a.startsWith('-') && !['--port', '-o', '--out', '--base'].includes(rest[i - 1] ?? ''));
  const asJson = args.includes('--json');
  const outPath = getFlag(args, '-o', '--out');

  if (cmd === 'impact') {
    const target = positional[0];
    if (!target) {
      console.error('Usage: blastmap impact <relative-file-path> [dir]');
      process.exitCode = 1;
      return;
    }
    const dir = positional[1] ?? process.cwd();
    const graph = analyzeRepository(dir);
    const result = computeBlastRadius(graph, target.replaceAll('\\', '/'));
    if (asJson) {
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    console.log(`Target: ${result.target} | Risk: ${result.riskTier} (${result.blastPercent}%)`);
    console.log(`Direct dependents (${result.directDependents.length}): ${result.directDependents.join(', ') || 'none'}`);
    console.log(`Transitive dependents (${result.transitiveDependents.length}): ${result.transitiveDependents.join(', ') || 'none'}`);
    console.log(`Impacted tests (${result.impactedTests.length}): ${result.impactedTests.join(', ') || 'none'}`);
    return;
  }

  if (cmd === 'diff') {
    const baseRef = positional[0] ?? getFlag(args, '--base') ?? 'HEAD~1';
    const dir = positional[1] ?? process.cwd();
    const graph = analyzeRepository(dir);
    const report = analyzeDiffImpact(graph, { baseRef });
    const output = asJson ? JSON.stringify(report, null, 2) : renderDiffMarkdown(report);
    if (outPath) {
      fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
      fs.writeFileSync(outPath, output, 'utf8');
    } else {
      console.log(output);
    }
    if (args.includes('--fail-on-cycles') && report.cycles.length > 0) {
      process.exitCode = 1;
    }
    return;
  }

  if (cmd === 'svg') {
    const dir = positional[0] ?? process.cwd();
    const graph = analyzeRepository(dir);
    const svg = renderArchitectureSvg(graph);
    if (outPath) {
      fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
      fs.writeFileSync(outPath, svg, 'utf8');
      console.log(`Wrote isometric architecture SVG to ${outPath}`);
    } else {
      console.log(svg);
    }
    return;
  }

  if (cmd === 'agents') {
    const dir = positional[0] ?? process.cwd();
    const graph = analyzeRepository(dir);
    const md = renderAgentsBlueprint(graph);
    if (outPath) {
      fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
      fs.writeFileSync(outPath, md, 'utf8');
      console.log(`Wrote AGENTS.md blueprint to ${outPath}`);
    } else {
      console.log(md);
    }
    return;
  }

  if (cmd === 'scan') {
    const dir = positional[0] ?? process.cwd();
    const graph = analyzeRepository(dir);
    if (asJson) {
      console.log(JSON.stringify(graph, null, 2));
    } else {
      console.log(`blastmap // ${graph.repoName}`);
      console.log(`Files: ${graph.stats.totalFiles} | LOC: ${graph.stats.totalLines} | Edges: ${graph.stats.totalEdges} | Cycles: ${graph.stats.cycleCount} | Orphans: ${graph.stats.orphanCount}`);
      const top = [...graph.nodes].sort((a, b) => b.riskScore - a.riskScore).slice(0, 5);
      console.log('\nTop blast-radius keystones:');
      for (const n of top) {
        console.log(`  - ${n.id} (${n.layer}, blast=${n.blastCount}, risk=${n.riskScore})`);
      }
    }
    if (args.includes('--fail-on-cycles') && graph.stats.cycleCount > 0) {
      process.exitCode = 1;
    }
    return;
  }

  // serve
  const dir = positional[0] ?? process.cwd();
  const port = Number(getFlag(args, '--port') ?? 4848);
  const graph = analyzeRepository(dir);
  const running = await startExplorerServer(graph, { port });
  console.log(`\n  BLASTMAP // ${graph.repoName}`);
  console.log(`  Scanned ${graph.stats.totalFiles} files, ${graph.stats.totalEdges} edges, ${graph.stats.cycleCount} cycles.`);
  console.log(`  Interactive Explorer : ${running.url}`);
  console.log(`  Isometric SVG        : ${running.url}/architecture.svg`);
  console.log(`  AGENTS.md Blueprint  : ${running.url}/AGENTS.md`);
  console.log('\n  Press Ctrl+C to stop.\n');

  const shutdown = async () => {
    await running.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
