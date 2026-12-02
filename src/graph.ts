import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { scanRepositoryFiles } from './scanner.js';
import type {
  ArchLayer,
  BlastRadiusResult,
  DependencyEdge,
  DiffImpactReport,
  FileNode,
  RepoGraph,
} from './types.js';

function classifyRiskTier(blastCount: number, blastPercent: number, impactedEntries: number): BlastRadiusResult['riskTier'] {
  if (blastPercent >= 40 || blastCount >= 20 || (impactedEntries >= 2 && blastPercent >= 25)) return 'CRITICAL';
  if (blastPercent >= 20 || blastCount >= 8 || impactedEntries >= 2) return 'HIGH';
  if (blastCount >= 3 || impactedEntries >= 1) return 'MODERATE';
  return 'LOW';
}

/**
 * Finds all circular dependency cycles using Tarjan's Strongly Connected Components algorithm.
 */
export function findCircularDependencies(nodes: FileNode[], edges: DependencyEdge[]): string[][] {
  const adj = new Map<string, string[]>();
  for (const n of nodes) adj.set(n.id, []);
  for (const e of edges) {
    adj.get(e.from)?.push(e.to);
  }

  let index = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const cycles: string[][] = [];

  const strongConnect = (v: string) => {
    indices.set(v, index);
    lowlink.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const scc: string[] = [];
      let w = '';
      do {
        w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
      } while (w !== v);
      if (scc.length > 1) {
        cycles.push(scc.reverse());
      }
    }
  };

  for (const n of nodes) {
    if (!indices.has(n.id)) strongConnect(n.id);
  }

  return cycles;
}

export function buildRepoGraph(
  repoName: string,
  rootDir: string,
  rawNodes: FileNode[],
  edges: DependencyEdge[],
): RepoGraph {
  const nodeMap = new Map<string, FileNode>();
  const forward = new Map<string, string[]>();
  const reverse = new Map<string, string[]>();

  const nodes = rawNodes.map((n) => ({ ...n, fanIn: 0, fanOut: 0, blastCount: 0, riskScore: 0 }));
  for (const n of nodes) {
    nodeMap.set(n.id, n);
    forward.set(n.id, []);
    reverse.set(n.id, []);
  }

  for (const e of edges) {
    if (!nodeMap.has(e.from) || !nodeMap.has(e.to)) continue;
    forward.get(e.from)!.push(e.to);
    reverse.get(e.to)!.push(e.from);
    nodeMap.get(e.from)!.fanOut++;
    nodeMap.get(e.to)!.fanIn++;
  }

  // Compute transitive blast count and composite risk score for each node
  for (const n of nodes) {
    const visited = new Set<string>([n.id]);
    const queue: string[] = [n.id];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const dep of reverse.get(curr) ?? []) {
        if (!visited.has(dep)) {
          visited.add(dep);
          queue.push(dep);
        }
      }
    }
    n.blastCount = visited.size - 1;
    // Composite risk combines blast radius, fan-in hubness, and git commit churn
    n.riskScore = Math.min(
      100,
      Math.round(n.blastCount * 6 + n.fanIn * 4 + Math.min(n.churn, 20) * 1.5),
    );
  }

  const cycles = findCircularDependencies(nodes, edges);
  const orphans = nodes
    .filter((n) => n.fanIn === 0 && n.layer !== 'entry' && n.layer !== 'route' && n.layer !== 'test')
    .map((n) => n.id);

  const languages: Record<string, number> = {};
  const layers: Record<ArchLayer, number> = {
    entry: 0,
    route: 0,
    ui: 0,
    core: 0,
    data: 0,
    config: 0,
    test: 0,
  };
  let totalLines = 0;

  for (const n of nodes) {
    totalLines += n.lines;
    languages[n.language] = (languages[n.language] ?? 0) + 1;
    layers[n.layer]++;
  }

  return {
    repoName,
    rootDir,
    scannedAt: new Date().toISOString(),
    nodes,
    edges,
    cycles,
    orphans,
    stats: {
      totalFiles: nodes.length,
      totalLines,
      totalEdges: edges.length,
      cycleCount: cycles.length,
      orphanCount: orphans.length,
      languages,
      layers,
    },
  };
}

export function analyzeRepository(rootDir = process.cwd()): RepoGraph {
  const resolved = path.resolve(rootDir);
  const { nodes, edges } = scanRepositoryFiles(resolved);
  return buildRepoGraph(path.basename(resolved), resolved, nodes, edges);
}

export function computeBlastRadius(graph: RepoGraph, targetId: string): BlastRadiusResult {
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  if (!nodeMap.has(targetId)) {
    throw new Error(`File "${targetId}" was not found in repository graph.`);
  }

  const reverse = new Map<string, string[]>();
  const upstreamDeps: string[] = [];
  for (const n of graph.nodes) reverse.set(n.id, []);
  for (const e of graph.edges) {
    reverse.get(e.to)?.push(e.from);
    if (e.from === targetId) upstreamDeps.push(e.to);
  }

  const impactedByDepth: Record<string, number> = {};
  const directDependents: string[] = [];
  const transitiveDependents: string[] = [];
  const visited = new Set<string>([targetId]);
  const queue: Array<{ id: string; depth: number }> = [{ id: targetId, depth: 0 }];

  while (queue.length > 0) {
    const { id, depth } = queue.shift()!;
    for (const dep of reverse.get(id) ?? []) {
      if (visited.has(dep)) continue;
      visited.add(dep);
      const nextDepth = depth + 1;
      impactedByDepth[dep] = nextDepth;
      if (nextDepth === 1) directDependents.push(dep);
      else transitiveDependents.push(dep);
      queue.push({ id: dep, depth: nextDepth });
    }
  }

  const allImpacted = [...directDependents, ...transitiveDependents];
  const impactedEntries = allImpacted.filter((id) => nodeMap.get(id)?.layer === 'entry');
  const impactedRoutes = allImpacted.filter((id) => nodeMap.get(id)?.layer === 'route');
  const impactedTests = allImpacted.filter((id) => nodeMap.get(id)?.layer === 'test');
  const denom = Math.max(1, graph.nodes.length - 1);
  const blastPercent = Math.round((allImpacted.length / denom) * 100);

  return {
    target: targetId,
    directDependents,
    transitiveDependents,
    allImpacted,
    impactedByDepth,
    impactedEntries,
    impactedRoutes,
    impactedTests,
    upstreamDeps,
    blastPercent,
    riskTier: classifyRiskTier(allImpacted.length, blastPercent, impactedEntries.length + impactedRoutes.length),
  };
}

export function analyzeDiffImpact(
  graph: RepoGraph,
  options: { baseRef?: string; changedFiles?: string[] } = {},
): DiffImpactReport {
  const baseRef = options.baseRef ?? 'HEAD~1';
  let changed = options.changedFiles;
  if (!changed) {
    try {
      const out = execFileSync('git', ['diff', '--name-only', `${baseRef}...HEAD`], {
        cwd: graph.rootDir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      changed = out
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
    } catch {
      changed = [];
    }
  }

  const knownSet = new Set(graph.nodes.map((n) => n.id));
  const trackedChanged = changed.filter((f) => knownSet.has(f));
  const impactedSet = new Set<string>();
  const entrySet = new Set<string>();
  const routeSet = new Set<string>();
  const testSet = new Set<string>();

  for (const file of trackedChanged) {
    const blast = computeBlastRadius(graph, file);
    for (const id of blast.allImpacted) impactedSet.add(id);
    for (const id of blast.impactedEntries) entrySet.add(id);
    for (const id of blast.impactedRoutes) routeSet.add(id);
    for (const id of blast.impactedTests) testSet.add(id);
  }

  const totalImpacted = [...impactedSet].sort();
  const denom = Math.max(1, graph.nodes.length);
  const blastPercent = Math.round((totalImpacted.length / denom) * 100);

  return {
    baseRef,
    changedFiles: trackedChanged,
    totalImpacted,
    impactedEntries: [...entrySet].sort(),
    impactedRoutes: [...routeSet].sort(),
    impactedTests: [...testSet].sort(),
    riskTier: classifyRiskTier(totalImpacted.length, blastPercent, entrySet.size + routeSet.size),
    cycles: graph.cycles,
  };
}
