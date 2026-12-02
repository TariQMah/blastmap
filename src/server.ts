import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { renderAgentsBlueprint, renderArchitectureSvg } from './generators.js';
import { computeBlastRadius } from './graph.js';
import type { RepoGraph } from './types.js';
import { renderExplorerHtml } from './ui.js';

export interface RunningBlastMap {
  server: http.Server;
  port: number;
  url: string;
  close: () => Promise<void>;
}

export async function startExplorerServer(
  graph: RepoGraph,
  options: { port?: number; host?: string } = {},
): Promise<RunningBlastMap> {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');

    if (url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderExplorerHtml(graph));
      return;
    }

    if (url.pathname === '/api/graph') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(graph));
      return;
    }

    if (url.pathname === '/api/blast') {
      const target = url.searchParams.get('file') ?? '';
      try {
        const result = computeBlastRadius(graph, target);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(result));
      } catch (err) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Not found' }));
      }
      return;
    }

    if (url.pathname === '/architecture.svg') {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
      res.end(renderArchitectureSvg(graph));
      return;
    }

    if (url.pathname === '/AGENTS.md') {
      res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8' });
      res.end(renderAgentsBlueprint(graph));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 4848, options.host ?? '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const port = (server.address() as AddressInfo).port;
  return {
    server,
    port,
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
