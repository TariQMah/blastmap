import { computeBlastRadius } from './graph.js';
import type { ArchLayer, DiffImpactReport, RepoGraph } from './types.js';

function escapeXml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

const LAYER_META: Array<{ id: ArchLayer; label: string; accent: string; fill: string }> = [
  { id: 'entry', label: 'ENTRY & CLI', accent: '#38BDF8', fill: '#0C2436' },
  { id: 'route', label: 'ROUTES & API', accent: '#A855F7', fill: '#221338' },
  { id: 'ui', label: 'UI & VIEWS', accent: '#EC4899', fill: '#331227' },
  { id: 'core', label: 'CORE LOGIC', accent: '#FF5E1A', fill: '#33190D' },
  { id: 'data', label: 'DATA & STORE', accent: '#22C55E', fill: '#0F2B1D' },
  { id: 'config', label: 'CONFIG & TYPES', accent: '#EAB308', fill: '#2E250B' },
  { id: 'test', label: 'TEST SUITE', accent: '#14B8A6', fill: '#0D2B2A' },
];

/**
 * Generates a crisp, self-contained isometric layered architecture diagram SVG
 * ready to embed in README.md or engineering docs.
 */
export function renderArchitectureSvg(graph: RepoGraph): string {
  const activeLayers = LAYER_META.filter((l) => graph.stats.layers[l.id] > 0);
  const layers = activeLayers.length > 0 ? activeLayers : [LAYER_META[3]];
  const width = 960;
  const height = Math.max(360, 170 + layers.length * 76);

  const planes: string[] = [];
  const topFiles = [...graph.nodes]
    .sort((a, b) => b.riskScore - a.riskScore || b.blastCount - a.blastCount)
    .slice(0, 5);

  layers.forEach((layer, idx) => {
    const y = 104 + idx * 72;
    const layerNodes = graph.nodes
      .filter((n) => n.layer === layer.id)
      .sort((a, b) => b.blastCount - a.blastCount)
      .slice(0, 4);

    // Isometric slab polygon
    const x0 = 100;
    const w = 470;
    const slant = 52;
    const slabH = 44;
    const pts = `${x0 + slant},${y} ${x0 + w + slant},${y} ${x0 + w},${y + slabH} ${x0},${y + slabH}`;

    const chips = layerNodes
      .map((n, i) => {
        const cx = x0 + 62 + i * 108;
        const short = n.name.length > 13 ? `${n.name.slice(0, 12)}…` : n.name;
        return `<g transform="translate(${cx}, ${y + 11})">
          <rect width="98" height="22" rx="5" fill="#10131A" stroke="${layer.accent}" stroke-opacity="0.7"/>
          <text x="8" y="14.5" fill="#F1F5F9" font-family="ui-monospace,monospace" font-size="9.5" font-weight="700">${escapeXml(short)}</text>
        </g>`;
      })
      .join('');

    planes.push(`<g>
      <polygon points="${pts}" fill="${layer.fill}" stroke="${layer.accent}" stroke-width="1.5"/>
      <text x="${x0 - 82}" y="${y + 26}" fill="${layer.accent}" font-family="ui-monospace,monospace" font-size="10" font-weight="800">${escapeXml(layer.label)}</text>
      <text x="${x0 - 82}" y="${y + 40}" fill="#8B96A8" font-family="ui-monospace,monospace" font-size="9">${graph.stats.layers[layer.id]} files</text>
      ${chips}
    </g>`);
  });

  const keystoneRows = topFiles
    .map((f, i) => {
      const y = 148 + i * 38;
      const short = f.id.length > 28 ? `…${f.id.slice(-27)}` : f.id;
      const barW = Math.max(8, Math.round((f.riskScore / 100) * 140));
      return `<g transform="translate(658, ${y})">
        <text x="0" y="12" fill="#E5E9F0" font-family="ui-monospace,monospace" font-size="11" font-weight="700">${escapeXml(short)}</text>
        <text x="252" y="12" text-anchor="end" fill="#FF6B2C" font-family="ui-monospace,monospace" font-size="10" font-weight="700">${f.blastCount} impacted</text>
        <rect x="0" y="19" width="252" height="6" rx="3" fill="#1F2533"/>
        <rect x="0" y="19" width="${barW}" height="6" rx="3" fill="#FF5E1A"/>
      </g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="BlastMap Architecture Diagram for ${escapeXml(graph.repoName)}">
  <rect width="${width}" height="${height}" rx="18" fill="#0D1017"/>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="17" fill="none" stroke="#242B3A" stroke-width="1.5"/>

  <text x="36" y="42" fill="#FF5E1A" font-family="ui-monospace,monospace" font-size="11" font-weight="800" letter-spacing="1.4">BLASTMAP // ISOMETRIC ARCHITECTURE BLUEPRINT</text>
  <text x="36" y="70" fill="#F8FAFC" font-family="ui-sans-serif,system-ui,sans-serif" font-size="24" font-weight="800">${escapeXml(graph.repoName)}</text>
  <text x="924" y="66" text-anchor="end" fill="#94A3B8" font-family="ui-monospace,monospace" font-size="11.5">${graph.stats.totalFiles} files · ${graph.stats.totalEdges} edges · ${graph.stats.cycleCount} cycles</text>

  ${planes.join('\n  ')}

  <rect x="640" y="102" width="288" height="${Math.max(220, height - 134)}" rx="14" fill="#131823" stroke="#262E40"/>
  <text x="658" y="128" fill="#94A3B8" font-family="ui-monospace,monospace" font-size="10.5" font-weight="800" letter-spacing="1">TOP BLAST-RADIUS KEYSTONES</text>
  ${keystoneRows}
</svg>`;
}

/**
 * Generates a concise, token-efficient AGENTS.md / CLAUDE.md architecture map
 * so AI coding agents immediately know keystones, entrypoints, cycles, and tests.
 */
export function renderAgentsBlueprint(graph: RepoGraph): string {
  const entries = graph.nodes.filter((n) => n.layer === 'entry' || n.layer === 'route');
  const keystones = [...graph.nodes]
    .filter((n) => n.blastCount > 0)
    .sort((a, b) => b.riskScore - a.riskScore || b.blastCount - a.blastCount)
    .slice(0, 8);

  const lines: string[] = [
    `# Architecture Blueprint — ${graph.repoName}`,
    '',
    `> Generated statically by [blastmap](https://github.com/musbabaff/blastmap) (zero LLM calls).`,
    `> **${graph.stats.totalFiles} files** · **${graph.stats.totalLines.toLocaleString()} LOC** · **${graph.stats.totalEdges} internal edges** · **${graph.stats.cycleCount} circular cycles**`,
    '',
    '## Layer Breakdown',
    '',
  ];

  for (const meta of LAYER_META) {
    const count = graph.stats.layers[meta.id];
    if (count > 0) {
      lines.push(`- **${meta.label}:** ${count} files`);
    }
  }

  if (entries.length > 0) {
    lines.push('', '## Entrypoints & Routes', '');
    for (const e of entries.slice(0, 12)) {
      lines.push(`- \`${e.id}\` (${e.layer}, ${e.lines} lines)`);
    }
  }

  if (keystones.length > 0) {
    lines.push('', '## High Blast-Radius Keystones (Edit Carefully)', '');
    lines.push('| File | Layer | Blast Radius | Risk | Tests to Run |');
    lines.push('|---|---|---:|---:|---|');
    for (const k of keystones) {
      const blast = computeBlastRadius(graph, k.id);
      const tests = blast.impactedTests.slice(0, 2).map((t) => `\`${t}\``).join(', ') || '—';
      lines.push(`| \`${k.id}\` | ${k.layer} | ${blast.allImpacted.length} files (${blast.blastPercent}%) | ${blast.riskTier} | ${tests} |`);
    }
  }

  if (graph.cycles.length > 0) {
    lines.push('', '## Circular Dependencies (Avoid Deepening)', '');
    for (const c of graph.cycles.slice(0, 6)) {
      lines.push(`- ${c.map((id) => `\`${id}\``).join(' -> ')} -> \`${c[0]}\``);
    }
  }

  lines.push('');
  return lines.join('\n');
}

export function renderDiffMarkdown(report: DiffImpactReport): string {
  const lines: string[] = [
    `## BlastMap PR Impact Report — Risk: **${report.riskTier}**`,
    '',
    `- **Base ref:** \`${report.baseRef}\``,
    `- **Changed source files:** ${report.changedFiles.length}`,
    `- **Total blast radius:** ${report.totalImpacted.length} downstream file(s)`,
    `- **Impacted entrypoints/routes:** ${report.impactedEntries.length + report.impactedRoutes.length}`,
    `- **Impacted test files:** ${report.impactedTests.length}`,
    `- **Circular dependency cycles in repo:** ${report.cycles.length}`,
  ];

  if (report.impactedTests.length > 0) {
    lines.push('', '### Recommended Tests to Run', '');
    for (const t of report.impactedTests.slice(0, 15)) {
      lines.push(`- \`${t}\``);
    }
  }

  if (report.impactedRoutes.length > 0 || report.impactedEntries.length > 0) {
    lines.push('', '### Affected Entrypoints & Routes', '');
    for (const e of [...report.impactedEntries, ...report.impactedRoutes].slice(0, 15)) {
      lines.push(`- \`${e}\``);
    }
  }

  lines.push('');
  return lines.join('\n');
}
