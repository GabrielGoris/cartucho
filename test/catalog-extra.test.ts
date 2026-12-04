import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb } from '../src/main/db';
import type * as CatalogMod from '../src/main/catalog';

let catalog: typeof CatalogMod;

let server: Server;
let base = '';
let mainBody: unknown = { formato: 1, generado: '2026-12-01', entradas: [] };
let extraBody: unknown = { formato: 1, generado: '2026-12-01', entradas: [] };
let mainCode = 200;
let extraCode = 200;

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/main.json') {
      if (mainCode === 304) { res.writeHead(304); return res.end(); }
      res.writeHead(mainCode, { 'content-type': 'application/json', etag: '"m1"' });
      return res.end(JSON.stringify(mainBody));
    }
    if (req.url?.startsWith('/extra.json')) {
      if (extraCode === 304) { res.writeHead(304); return res.end(); }
      if (extraCode !== 200) { res.writeHead(extraCode); return res.end(); }
      res.writeHead(200, { 'content-type': 'application/json', etag: '"e1"' });
      return res.end(JSON.stringify(extraBody));
    }
    res.writeHead(404); res.end();
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const a = server.address();
  if (a && typeof a !== 'string') base = `http://127.0.0.1:${a.port}`;
  process.env.CARTUCHO_CATALOG_URL = `${base}/main.json`;
  process.env.CARTUCHO_EXTRA_CATALOG_URL = `${base}/extra.json`;
  catalog = await import('../src/main/catalog');
});

afterAll(() => {
  delete process.env.CARTUCHO_CATALOG_URL;
  delete process.env.CARTUCHO_EXTRA_CATALOG_URL;
  server?.close();
});

describe('catálogo complementar', () => {
  it('mescla entradas extras, evita duplicar e migra catalog_id quando o Recompendium adota o repo', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cartucho-cat-'));
    let db: ReturnType<typeof openDb> | null = null;
    try {
      db = openDb(join(dir, 'db.sqlite'));
      mainBody = {
        formato: 1,
        entradas: [{ entry: 'zelda64', nombre: 'Zelda 64', repo: 'zelda64/recomp', consola: 'n64', estado: 'fully', estrellas: 500 }],
      };
      extraBody = {
        formato: 1,
        entradas: [
          { entry: 'gh:zelda64/recomp', nombre: 'Duplicado', repo: 'Zelda64/Recomp', consola: 'n64', estado: 'playable', estrellas: 500 },
          { entry: 'gh:kelvynzucco/majistic-recomp', nombre: 'Majin', repo: 'kelvynzucco/majistic-recomp', consola: 'x360', estado: 'playable', estrellas: 13 },
        ],
      };

      const r1 = await catalog.refreshCatalog(db, { force: true });
      expect(r1.changed).toBe(true);
      expect(r1.total).toBe(2);
      const list1 = catalog.listCatalog(db);
      expect(list1.map(x => x.id)).toEqual(['zelda64', 'gh:kelvynzucco/majistic-recomp']);

      db.prepare("INSERT INTO installed_game (id, catalog_id, title, console, install_dir, added_at) VALUES ('g1', 'gh:kelvynzucco/majistic-recomp', 'Majin', 'x360', 'C:\\\\games\\\\majin', 1000)").run();

      // Recompendium passa a incluir majistic-recomp e o extra remove
      mainBody = {
        formato: 1,
        entradas: [
          { entry: 'zelda64', nombre: 'Zelda 64', repo: 'zelda64/recomp', consola: 'n64', estado: 'fully', estrellas: 500 },
          { entry: 'majin-recomp', nombre: 'Majin and the Forsaken Kingdom', repo: 'kelvynzucco/majistic-recomp', consola: 'x360', estado: 'playable', estrellas: 20 },
        ],
      };
      extraBody = { formato: 1, entradas: [] };

      const r2 = await catalog.refreshCatalog(db, { force: true });
      expect(r2.total).toBe(2);
      expect(catalog.listCatalog(db).map(x => x.id)).toEqual(['zelda64', 'majin-recomp']);
      const inst = db.prepare("SELECT catalog_id FROM installed_game WHERE id = 'g1'").get() as { catalog_id: string };
      expect(inst.catalog_id).toBe('majin-recomp');
      expect(catalog.listRadar(db).some(e => e.gameId === 'majin-recomp' && e.kind === 'new')).toBe(false);

      // Se o extra falhar (404), não quebra o refresh principal
      extraCode = 404;
      mainCode = 304;
      const r3 = await catalog.refreshCatalog(db);
      expect(r3.changed).toBe(false);
    } finally {
      db?.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
