import { createHash } from 'node:crypto';
import { createWriteStream, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONSOLE_NAME, toConsoleId } from '../src/shared/consoles';
import { type Asset, githubToken, guessAsset } from '../src/main/ports/github';
import { type IgdbGame } from '../src/main/artwork/info';
import { type LaunchBoxIndex, PLATFORMS as LB_PLATFORMS, readDatabase } from '../src/main/artwork/launchbox';
import { looseKey } from '../src/main/artwork/service';
import { IGDB_PLATFORM, type IgdbRelease, pickIgdbGame, PLATFORM_NAMES, SWITCH_TITLES, isSwitch, switchHint, badAssetName, bestTitle, cleanName, consoleFromIgdb, dedupe, descTitles, hasGameSignal, inferConsole, looksLikeTitle, nameVariants, outOfScope, riskReason, spamDescriptions, switchOnlyOnIgdb, titleKey } from './catalogo-extra-filtros';

const outFile = process.argv[2] || 'catalogo-extra.json';
const cacheFile = process.env.CARTUCHO_EXTRA_CACHE || process.argv[3] || '';
const CATALOG_URL = process.env.CARTUCHO_CATALOG_URL || 'https://recompendium.com/unricopie/catalogo.json';
const UA = 'Cartucho/1.0 (https://github.com/GabrielGoris/cartucho)';

const TOPICS: [string, number][] = [
  ['recomp', 3], ['static-recompilation', 10], ['recompilation', 10], ['n64recomp', 1], ['xenonrecomp', 1], ['rexglue', 2], ['ps2recomp', 1], ['ps3recomp', 1],
  ['psxrecomp', 1], ['snesrecomp', 1], ['nesrecomp', 1], ['pc-port', 6], ['native-port', 3], ['game-port', 7], ['decompilation', 10], ['source-port', 3],
];
const TEXTS: [string, number][] = [
  ['recomp in:name', 10], ['recompiled in:name,description', 5], ['"static recompilation"', 10], ['"native port"', 5], ['"pc port"', 5],
  ['recompilação', 2], ['"recompilação estática"', 1], ['"port nativo"', 3], ['"port para pc"', 2], ['recompilación', 2], ['"recompilación estática"', 1], ['"puerto nativo"', 1],
  ['重编译', 3], ['静态重编译', 1], ['原生移植', 3], ['PC移植', 2], ['重編譯', 1], ['ネイティブ移植', 1], ['リコンパイル', 1], ['逆コンパイル', 1],
  ['рекомпиляция', 1], ['"нативный порт"', 1], ['"порт на PC"', 1], ['"recompilation statique"', 1], ['"portage natif"', 1], ['"statische Rekompilierung"', 1],
  ['ricompilazione', 1], ['rekompilacja', 1], ['리컴파일', 1],
];
const FULL = new Set(['topic:recomp', 'topic:static-recompilation', 'topic:recompilation', 'topic:pc-port', 'topic:native-port', 'topic:game-port', 'topic:rexglue', 'recomp in:name', 'recompiled in:name,description', '"static recompilation"']);
export const SEARCHES: { q: string; pages: number; full: boolean }[] = [
  ...TOPICS.map(([t, pages]) => ({ q: `topic:${t}`, pages, full: FULL.has(`topic:${t}`) })),
  ...TEXTS.map(([q, pages]) => ({ q, pages, full: FULL.has(q) })),
];
const OWNER_LIMIT = 250, OWNER_PAGES = 3;
const STARTED = Date.now(), BUDGET_MS = Number(process.env.CARTUCHO_EXTRA_MINUTES || 45) * 60_000;
const elapsed = () => Date.now() - STARTED;
const SEARCH_SHARE = 0.35, OWNER_SHARE = 0.6;
const RULES_V = 4;
const FRESH_MS = 7 * 86400_000, KEEP_MS = 30 * 86400_000, FORGET_MS = 60 * 86400_000, CORE_RESERVE = 80;

interface Ajuste { nombre?: string; consola?: string; estado?: string }
interface Regras { ignorar?: string[]; ajustes?: Record<string, Ajuste> }
interface GhRepo {
  full_name: string;
  name: string;
  description: string | null;
  topics?: string[];
  stargazers_count: number;
  fork: boolean;
  archived: boolean;
  pushed_at?: string;
  created_at?: string;
  owner?: { login?: string };
}
interface GhRelease {
  tag_name: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  assets: Asset[];
}

const here = dirname(fileURLToPath(import.meta.url));
let regras: Regras = {};
try { regras = JSON.parse(readFileSync(join(here, 'catalogo-extra-regras.json'), 'utf8')) as Regras; } catch { regras = {}; }
const ignorar = new Set((regras.ignorar ?? []).map(r => r.toLowerCase()));
const ajustes = new Map(Object.entries(regras.ajustes ?? {}).map(([k, v]) => [k.toLowerCase(), v]));

const token = githubToken();
const ghHeaders: Record<string, string> = {
  'User-Agent': UA,
  Accept: 'application/vnd.github+json',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

let coreLeft = Infinity;

async function fetchJson<T>(url: string, headers: Record<string, string> = { 'User-Agent': UA }): Promise<T> {
  for (let tries = 1; ; tries++) {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(25_000) }).catch(e => e as Error);
    if (!(r instanceof Error) && url.startsWith('https://api.github.com/') && !url.includes('/search/')) {
      const left = Number(r.headers.get('x-ratelimit-remaining'));
      if (Number.isFinite(left) && r.headers.has('x-ratelimit-remaining')) coreLeft = left;
    }
    if (!(r instanceof Error) && r.ok) return r.json() as Promise<T>;
    const busy = r instanceof Error || r.status === 403 || r.status === 429 || r.status >= 500;
    if (!busy || tries >= 3) throw new Error(r instanceof Error ? r.message : `HTTP ${r.status} em ${url}`);
    const wait = Number(!(r instanceof Error) && r.headers.get('retry-after')) || 4 * tries;
    await sleep(wait * 1000);
  }
}

const normRepo = (r: string | null | undefined) =>
  (r ?? '').trim().toLowerCase().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');

export { inferConsole };

const TWITCH_ID = process.env.TWITCH_CLIENT_ID ?? '', TWITCH_SECRET = process.env.TWITCH_CLIENT_SECRET ?? '';
const IGDB = process.env.IGDB_API || 'https://api.igdb.com/v4', TWITCH_TOKEN = process.env.TWITCH_TOKEN_URL || 'https://id.twitch.tv/oauth2/token';
let igdbTok: string | null = null, igdbAt = 0;

async function getIgdbToken() {
  if (!TWITCH_ID || !TWITCH_SECRET) return null;
  const r = await fetch(`${TWITCH_TOKEN}?client_id=${encodeURIComponent(TWITCH_ID)}&client_secret=${encodeURIComponent(TWITCH_SECRET)}&grant_type=client_credentials`, { method: 'POST', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) return null;
  return ((await r.json()) as { access_token?: string }).access_token ?? null;
}

type IgdbHit = IgdbGame & { release_dates?: IgdbRelease[] };

let igdbErrors = 0;

async function igdbQuery(body: string): Promise<IgdbHit[]> {
  for (let tries = 1; tries <= 4; tries++) {
    const wait = igdbAt + 300 - Date.now();
    if (wait > 0) await sleep(wait);
    igdbAt = Date.now();
    try {
      const r = await fetch(`${IGDB}/games`, {
        method: 'POST', body,
        headers: { 'Client-ID': TWITCH_ID, Authorization: `Bearer ${igdbTok}`, Accept: 'application/json', 'User-Agent': UA },
        signal: AbortSignal.timeout(15_000),
      });
      if (r.ok) return (await r.json()) as IgdbHit[];
      if (r.status !== 429 && r.status < 500) break;
    } catch { }
    await sleep(1000 * tries);
  }
  igdbErrors++;
  return [];
}

const LB_URL = process.env.LAUNCHBOX_METADATA_URL || 'https://gamesdb.launchbox-app.com/Metadata.zip';
const LB_IMAGES = 'https://images.launchbox-app.com';
const LB_OF: Record<string, string[]> = { gb: ['gb', 'gbc', 'gba'], sms: ['mastersystem'], '32x': [], segacd: [] };
let lbIndex: Promise<LaunchBoxIndex | null> | null = null, lbCovers = 0, parentCovers = 0;

const launchBox = () => lbIndex ??= (async () => {
  const file = join(tmpdir(), 'cartucho-launchbox-metadata.zip');
  const r = await fetch(LB_URL, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(300_000) });
  if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
  await pipeline(Readable.fromWeb(r.body as never), createWriteStream(file));
  const idx = await readDatabase(file, looseKey);
  console.log(`LaunchBox: ${Object.values(idx.names).reduce((n, t) => n + Object.keys(t).length, 0)} nomes`);
  return idx;
})().catch(e => { console.log(`LaunchBox indisponível: ${(e as Error).message}`); return null; });

async function launchBoxCover(names: string[], consola: string | null): Promise<{ cover: string; name: string } | null> {
  if (!consola) return null;
  const plats = (LB_OF[consola] ?? [consola]).map(p => LB_PLATFORMS[p]).filter((p): p is string => !!p);
  if (!plats.length) return null;
  const idx = await launchBox();
  if (!idx) return null;
  for (const name of names) {
    for (const q of nameVariants(name).map(v => v.query).filter(q => q === name || q.trim().split(/\s+/).length >= 2)) {
      const k = looseKey(q);
      for (const p of plats) {
        const id = idx.names[p]?.[k]?.[0];
        const img = id ? idx.images[p]?.[id]?.cover?.[0] : undefined;
        if (img) return { cover: `${LB_IMAGES}/${img}`, name };
      }
    }
  }
  return null;
}

const IGDB_FIELDS = 'fields id,name,aggregated_rating_count,platforms.name,cover.image_id,release_dates.date,release_dates.platform.name';

async function resolveIgdbGame(title: string, platform: RegExp | null, query = title): Promise<IgdbHit | null> {
  if (!igdbTok) return null;
  const q = query.replace(/["\\]/g, ' ').trim();
  if (!q) return null;
  const found = await igdbQuery(`search "${q}"; ${IGDB_FIELDS}; limit 15;`);
  const hit = pickIgdbGame(title, platform, found);
  if (hit) return hit;
  const exact = await igdbQuery(`${IGDB_FIELDS}; where name ~ "${q}"; limit 10;`);
  return pickIgdbGame(title, platform, exact);
}

async function readmeTitle(fullName: string): Promise<string | null> {
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${fullName}/HEAD/README.md`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return null;
    const text = (await r.text()).slice(0, 4000);
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^#\s+(.+?)\s*$/);
      if (!m?.[1]) continue;
      const clean = cleanName(m[1].replace(/<[^>]+>/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'));
      if (clean.length >= 2 && clean.length <= 80) return clean;
    }
    return null;
  } catch { return null; }
}

function hasPcBinary(assets: Asset[]): boolean {
  if (assets.some(a => badAssetName(a.name))) return false;
  const filtered = assets.filter(a => !/(android|nopc|ios|iphone|ipad|shaders?|pgo-profile|host-deps)/i.test(a.name));
  return !!(guessAsset(filtered, 'win32') || guessAsset(filtered, 'linux'));
}

interface Entrada {
  entry: string; nombre: string; repo: string; consola: string; consola_nombre: string; desarrollador: string | null; estado: string;
  desc?: { en: string }; version: string; fecha: string | null; estrellas: number; arte?: { portada: string };
}
interface CacheItem { pushed: string; at: number; seen: number; entry: Entrada | null; motivo?: string; v?: number; etag?: string; rel?: RelInfo | null }
interface RelInfo { tag: string; date: string | null; wip: boolean }

function readCache(): Record<string, CacheItem> {
  if (!cacheFile) return {};
  try { return JSON.parse(readFileSync(cacheFile, 'utf8')) as Record<string, CacheItem>; } catch { return {}; }
}

const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const DAY = 86400_000;

async function searchPage(q: string, page: number): Promise<{ total: number; items: GhRepo[] } | null> {
  const query = encodeURIComponent(`${q} archived:false fork:false`);
  try {
    const data = await fetchJson<{ total_count?: number; items?: GhRepo[] }>(`https://api.github.com/search/repositories?q=${query}&sort=updated&order=desc&per_page=100&page=${page}`, ghHeaders);
    return { total: data.total_count ?? 0, items: data.items ?? [] };
  } catch (e) { console.log(`Busca "${q}" p${page} falhou: ${(e as Error).message}`); return null; }
  finally { await sleep(token ? 2200 : 6500); }
}

async function searchPages(q: string, pages: number, found: Map<string, GhRepo>, first?: { total: number; items: GhRepo[] }, share = SEARCH_SHARE) {
  for (let page = 1; page <= pages; page++) {
    if (page > 1 && elapsed() > BUDGET_MS * share) return;
    const data = page === 1 && first ? first : await searchPage(q, page);
    if (!data) return;
    for (const item of data.items) found.set(item.full_name.toLowerCase(), item);
    if (data.items.length < 100) return;
  }
}

async function searchAll(q: string, pages: number, full: boolean, found: Map<string, GhRepo>) {
  if (elapsed() > BUDGET_MS * SEARCH_SHARE) return;
  const first = await searchPage(q, 1);
  if (!first) return;
  if (!full || first.total <= 1000) return searchPages(q, full ? 10 : pages, found, first);
  const ranges: [number, number][] = [[Date.parse('2008-01-01'), Date.now()]];
  while (ranges.length && elapsed() < BUDGET_MS * SEARCH_SHARE) {
    const [a, b] = ranges.pop()!;
    const sliced = `${q} created:${isoDay(a)}..${isoDay(b)}`;
    const head = await searchPage(sliced, 1);
    if (!head) continue;
    if (head.total > 1000 && b - a > DAY) {
      const mid = a + Math.floor((b - a) / 2 / DAY) * DAY;
      ranges.push([a, mid], [mid + DAY, b]);
      continue;
    }
    await searchPages(sliced, 10, found, head);
  }
}

async function search(): Promise<GhRepo[]> {
  const found = new Map<string, GhRepo>();
  const shift = Math.floor(Date.now() / DAY) % SEARCHES.length;
  for (const { q, pages, full } of [...SEARCHES.slice(shift), ...SEARCHES.slice(0, shift)]) await searchAll(q, pages, full, found);
  return [...found.values()];
}

async function searchOwners(owners: string[], known: Set<string>): Promise<GhRepo[]> {
  const found = new Map<string, GhRepo>();
  for (const o of owners.slice(0, OWNER_LIMIT)) {
    if (elapsed() > BUDGET_MS * OWNER_SHARE) break;
    await searchPages(`user:${o}`, OWNER_PAGES, found, undefined, OWNER_SHARE);
  }
  return [...found.values()].filter(r => !known.has(r.full_name.toLowerCase()));
}

async function fetchReleases(fullName: string, etag?: string): Promise<{ same: true } | { same: false; list: GhRelease[]; etag?: string }> {
  const url = `https://api.github.com/repos/${fullName}/releases?per_page=5`;
  for (let tries = 1; ; tries++) {
    const r = await fetch(url, { headers: { ...ghHeaders, ...(etag ? { 'If-None-Match': etag } : {}) }, signal: AbortSignal.timeout(25_000) }).catch(e => e as Error);
    if (!(r instanceof Error) && r.headers.has('x-ratelimit-remaining')) {
      const left = Number(r.headers.get('x-ratelimit-remaining'));
      if (Number.isFinite(left)) coreLeft = left;
    }
    if (!(r instanceof Error) && r.status === 304) return { same: true };
    if (!(r instanceof Error) && r.ok) return { same: false, list: (await r.json()) as GhRelease[], etag: r.headers.get('etag') ?? undefined };
    const busy = r instanceof Error || r.status === 403 || r.status === 429 || r.status >= 500;
    if (!busy || tries >= 3) throw new Error(r instanceof Error ? r.message : `HTTP ${r.status} em ${url}`);
    await sleep((Number(!(r instanceof Error) && r.headers.get('retry-after')) || 4 * tries) * 1000);
  }
}

type Checked = { entry: Entrada | null; motivo?: string; etag?: string; rel?: RelInfo | null };

async function check(repo: GhRepo, key: string, old?: CacheItem): Promise<Checked> {
  const aj = ajustes.get(key);
  if (!(aj?.consola ?? inferConsole(repo)) && !igdbTok) return { entry: null, motivo: 'sem console' };
  const known = old?.etag && old.rel !== undefined ? old : undefined;
  const res = await fetchReleases(repo.full_name, known?.etag);
  let rel: RelInfo | null, etag: string | undefined;
  if (res.same) { rel = known!.rel!; etag = known!.etag; }
  else {
    etag = res.etag;
    const found = res.list.find(r => !r.draft && hasPcBinary(r.assets ?? []));
    rel = found ? {
      tag: found.tag_name, date: found.published_at?.slice(0, 10) ?? null,
      wip: !!found.prerelease || /^v?0\.0\./.test(found.tag_name) || /\b(wip|alpha|experimental)\b/i.test(repo.description ?? ''),
    } : null;
  }
  if (!rel) return { entry: null, motivo: 'sem versão para pc', etag, rel: null };
  return { ...(await describe(repo, key, rel)), etag, rel };
}

async function describe(repo: GhRepo, key: string, rel: RelInfo, hint?: string): Promise<{ entry: Entrada | null; motivo?: string }> {
  const aj = ajustes.get(key);
  if (!aj) {
    const out = outOfScope(repo) ?? riskReason({ ...repo, created_at: undefined });
    if (out) return { entry: null, motivo: out };
  }
  const errorsBefore = igdbErrors;
  let consola = aj?.consola ?? inferConsole(repo) ?? switchHint(repo);
  const strong = descTitles(repo.description);
  const rawReadme = await readmeTitle(repo.full_name);
  if (!aj && rawReadme && /\b(?:web|browser)\s*$/i.test(rawReadme)) return { entry: null, motivo: 'fora do pc' };
  const readme = rawReadme ? cleanName(rawReadme, !/\s/.test(rawReadme.trim())) : null;
  const weak = [readme, cleanName(repo.name, true)].filter((n): n is string => !!n && n.split(/[^\p{L}]+/u).filter(w => w.length >= 3).length >= 2);
  let nombre: string | null = aj?.nombre ?? null;
  let portada: string | undefined;
  if (igdbTok) {
    const plat = consola ? IGDB_PLATFORM[consola] ?? null : null;
    const names = aj?.nombre ? [aj.nombre] : [...strong.slice(0, 3), ...weak];
    const tries = [...new Map(names.filter((x): x is string => !!x && x.length >= 2).flatMap(nameVariants).map(v => [v.query, v])).values()].slice(0, 7);
    let matched: IgdbHit | null = null;
    for (const v of tries) {
      matched = await resolveIgdbGame(v.check, plat, v.query);
      if (matched?.name) break;
    }
    if (!aj && switchOnlyOnIgdb(matched?.platforms)) consola = matched!.platforms!.every(p => /switch\s*2/i.test(p.name ?? '')) ? 'switch2' : 'switch';
    consola ??= consoleFromIgdb(matched?.platforms, `${repo.name} ${repo.description ?? ''}`, matched?.release_dates) ?? hint ?? null;
    if (!nombre && matched?.name) nombre = matched.name;
    if (matched?.cover?.image_id) portada = `https://images.igdb.com/igdb/image/upload/t_cover_big/${matched.cover.image_id}.jpg`;
  }
  if (!nombre) nombre = bestTitle(strong, repo.name);
  if (!portada && igdbTok) {
    const named = [...new Set([aj?.nombre, nombre, ...strong, ...weak].filter((n): n is string => !!n))];
    const lb = await launchBoxCover(named, consola);
    if (lb && (nombre || looksLikeTitle(lb.name))) {
      portada = lb.cover;
      lbCovers++;
      nombre ??= lb.name;
    }
  }
  if (!portada && igdbTok && !aj && nombre && strong.includes(nombre) && /:\s/.test(nombre)) {
    const parent = nombre.split(/:\s+/)[0]!;
    const plat = consola ? IGDB_PLATFORM[consola] ?? null : null;
    const hit = plat && parent.split(/\s+/).length >= 2 ? await resolveIgdbGame(parent, plat) : null;
    if (hit?.cover?.image_id && titleKey(hit.name ?? '').startsWith(titleKey(parent))) {
      portada = `https://images.igdb.com/igdb/image/upload/t_cover_big/${hit.cover.image_id}.jpg`;
      parentCovers++;
    }
  }
  consola ??= hint ?? null;
  if (!nombre) return { entry: null, motivo: 'sem título' };
  if (!consola) return { entry: null, motivo: 'sem console' };
  if (!aj && SWITCH_TITLES.test(nombre) && !isSwitch(consola)) consola = 'switch';
  const cid = toConsoleId(consola);
  if (!portada) return { entry: null, motivo: !igdbTok || igdbErrors > errorsBefore ? 'IGDB falhou' : 'sem capa' };
  if (!aj && isSwitch(cid) && repo.stargazers_count < 10) return { entry: null, motivo: 'switch com poucas estrelas' };
  if (!aj && consola === 'mobile') return { entry: null, motivo: 'jogo de celular' };
  if (!aj && (cid === 'ps4' || cid === 'ps5') && repo.stargazers_count < 20) return { entry: null, motivo: 'ps4/ps5 com poucas estrelas' };
  return {
    entry: {
      entry: `gh:${key}`,
      nombre,
      repo: repo.full_name,
      consola: cid,
      consola_nombre: cid === 'other' ? PLATFORM_NAMES[consola] ?? consola : CONSOLE_NAME[cid] ?? consola,
      desarrollador: repo.owner?.login ?? null,
      estado: aj?.estado ?? (rel.wip ? 'experimental' : 'playable'),
      ...(repo.description ? { desc: { en: repo.description } } : {}),
      version: rel.tag,
      fecha: rel.date,
      estrellas: repo.stargazers_count,
      ...(portada ? { arte: { portada } } : {}),
    },
  };
}

const asRepo = (e: Entrada): GhRepo => ({
  full_name: e.repo, name: e.repo.split('/')[1] ?? e.repo, description: e.desc?.en ?? null, topics: [], stargazers_count: e.estrellas,
  fork: false, archived: false, owner: { login: e.desarrollador ?? undefined },
});
const relOf = (e: Entrada): RelInfo => ({ tag: e.version, date: e.fecha, wip: e.estado === 'experimental' });

function anonymous(e: Entrada): Entrada {
  if (!isSwitch(e.consola)) return e;
  const id = createHash('sha1').update(e.repo.toLowerCase()).digest('hex').slice(0, 12);
  return { entry: `gh:nsw-${id}`, nombre: e.nombre, consola: e.consola, consola_nombre: e.consola_nombre, estado: e.estado, estrellas: 0, sin_enlace: true, ...(e.arte ? { arte: e.arte } : {}) } as Entrada;
}

function tidyLocal(e: Entrada): Entrada | null {
  const repo = asRepo(e);
  const aj = ajustes.get(e.repo.toLowerCase());
  if (aj) {
    const consola = aj.consola ?? e.consola, cid = toConsoleId(consola);
    if (!e.arte) return null;
    return { ...e, nombre: aj.nombre ?? e.nombre, consola: cid, consola_nombre: cid === 'other' ? PLATFORM_NAMES[consola] ?? e.consola_nombre : CONSOLE_NAME[cid] ?? consola, estado: aj.estado ?? e.estado };
  }
  if (outOfScope(repo) || riskReason({ ...repo, created_at: undefined })) return null;
  if ((e.consola === 'ps4' || e.consola === 'ps5') && e.estrellas < 20) return null;
  if (!e.arte) return null;
  const t = cleanName(e.nombre);
  return looksLikeTitle(t) && t !== e.nombre ? { ...e, nombre: t } : e;
}

async function main() {
  igdbTok = await getIgdbToken().catch(() => null);
  console.log(igdbTok ? 'IGDB ligado para títulos' : 'IGDB desligado (sem TWITCH_CLIENT_ID/TWITCH_CLIENT_SECRET)');
  const cat = await fetchJson<{ entradas?: { repo?: string | null; nombre?: string; consola?: string }[] }>(CATALOG_URL);
  const existing = new Set((cat.entradas ?? []).map(e => normRepo(e.repo)).filter(Boolean));
  const taken = new Set((cat.entradas ?? []).filter(e => e.nombre).map(e => `${toConsoleId(e.consola)}:${titleKey(e.nombre!)}`));
  console.log(`Recompendium: ${existing.size} repos`);

  const now = Date.now();
  const cache = readCache();
  const found = await search();
  const spam = spamDescriptions(found);
  console.log(`Busca: ${found.length} repositórios, ${spam.size} descrições repetidas por várias contas`);

  const motivos = new Map<string, number>();
  const skip = (m: string) => motivos.set(m, (motivos.get(m) ?? 0) + 1);
  const entradas = new Map<string, Entrada>();
  let checked = 0, deferred = 0;

  const RETRY = new Set(['sem console', 'sem título', 'switch']);
  const retry = (o: CacheItem | undefined) => !!o && !o.entry && ((o.v !== RULES_V && RETRY.has(o.motivo ?? '')) || o.motivo === 'IGDB falhou');
  const urgency = (r: GhRepo) => { const o = cache[r.full_name.toLowerCase()]; return !o || retry(o) ? 0 : 1; };
  const pick = (repos: GhRepo[]) => repos
    .filter(r => {
      const key = r.full_name.toLowerCase();
      if (r.fork || r.archived || existing.has(key) || ignorar.has(key)) return false;
      if (ajustes.has(key)) return true;
      if (!hasGameSignal(r)) { skip('sem sinal de recomp/port'); return false; }
      if (spam.has((r.description ?? '').trim().toLowerCase())) { skip('descrição em massa'); return false; }
      const risk = riskReason(r, now); if (risk) { skip(risk); return false; }
      const out = outOfScope(r); if (out) { skip(out); return false; }
      return true;
    })
    .sort((a, b) => urgency(a) - urgency(b) || b.stargazers_count - a.stargazers_count);

  let redone = 0;
  const redo = async (key: string, item: CacheItem, repo: GhRepo) => {
    const prev = item.entry;
    if (!prev || item.v === RULES_V || !igdbTok || elapsed() > BUDGET_MS) return;
    try {
      const rel = item.rel ?? relOf(prev);
      const r = await describe(repo, key, rel, prev.consola);
      redone++;
      if (!igdbTok && r.entry && !r.entry.arte && prev.arte) r.entry = { ...r.entry, nombre: prev.nombre, arte: prev.arte };
      item.entry = r.entry;
      item.rel = rel;
      item.v = RULES_V;
      if (r.motivo) { item.motivo = r.motivo; skip(r.motivo); }
    } catch (e) { console.log(`${repo.full_name}: ${(e as Error).message}`); }
  };

  const run = async (candidates: GhRepo[]) => {
    for (const repo of candidates) {
      const key = repo.full_name.toLowerCase();
      const old = cache[key];
      if (old && old.pushed === (repo.pushed_at ?? '') && now - old.at < FRESH_MS && !ajustes.has(key) && !retry(old)) {
        old.seen = now;
        await redo(key, old, repo);
        if (old.entry) entradas.set(key, { ...old.entry, estrellas: repo.stargazers_count });
        continue;
      }
      if (coreLeft < CORE_RESERVE || elapsed() > BUDGET_MS) {
        deferred++;
        if (old?.entry) { old.seen = now; entradas.set(key, old.entry); }
        continue;
      }
      try {
        const r = await check(repo, key, old);
        checked++;
        cache[key] = { pushed: repo.pushed_at ?? '', at: now, seen: now, entry: r.entry, ...(igdbTok || r.entry ? { v: RULES_V } : {}), ...(r.motivo ? { motivo: r.motivo } : {}), ...(r.etag ? { etag: r.etag } : {}), ...(r.rel !== undefined ? { rel: r.rel } : {}) };
        if (r.entry) entradas.set(key, r.entry); else skip(r.motivo ?? 'outro');
      } catch (e) { console.log(`${repo.full_name}: ${(e as Error).message}`); }
    }
  };

  const first = pick(found);
  console.log(`Candidatos: ${first.length}`);
  await run(first);

  const owners = elapsed() > BUDGET_MS * OWNER_SHARE ? [] : [...new Set([...entradas.keys(), ...Object.entries(cache).filter(([, v]) => v.entry).map(([k]) => k)].map(k => k.split('/')[0]!))];
  const more = await searchOwners(owners, new Set(found.map(r => r.full_name.toLowerCase())));
  for (const r of spamDescriptions([...found, ...more])) spam.add(r);
  const second = pick(more);
  console.log(`Contas que já publicam recomps: ${owners.length}, repositórios novos delas: ${more.length}, candidatos: ${second.length}`);
  await run(second);

  for (const [key, item] of Object.entries(cache)) {
    if (!item.entry || entradas.has(key) || existing.has(key) || ignorar.has(key) || now - item.seen >= KEEP_MS) continue;
    await redo(key, item, asRepo(item.entry));
    if (item.entry) entradas.set(key, item.entry);
  }
  for (const [key, item] of Object.entries(cache)) if (now - item.seen > FORGET_MS || existing.has(key)) delete cache[key];

  const tidy = [...entradas.values()].map(tidyLocal).filter((e): e is Entrada => !!e);
  const list = dedupe(tidy, taken).map(anonymous).sort((a, b) => b.estrellas - a.estrellas || a.nombre.localeCompare(b.nombre));
  writeFileSync(outFile, JSON.stringify({ formato: 1, generado: new Date().toISOString(), entradas: list }, null, 2), 'utf8');
  if (cacheFile) writeFileSync(cacheFile, JSON.stringify(cache), 'utf8');
  console.log(`Conferidos agora: ${checked}, refeitos com as regras novas: ${redone}, deixados para a próxima: ${deferred}, tempo: ${Math.round(elapsed() / 60_000)} min`);
  console.log(`IGDB: ${igdbErrors} consultas falharam · capas do LaunchBox: ${lbCovers} · capa do jogo principal (disco extra, DLC): ${parentCovers}`);
  console.log(`Limpeza final: ${entradas.size - tidy.length} fora, ${tidy.length - list.length} repetidos`);
  console.log(`Descartados: ${[...motivos].sort((a, b) => b[1] - a[1]).map(([m, n]) => `${m} ${n}`).join(', ')}`);
  console.log(`Catálogo extra: ${list.length} entradas salvas em ${outFile}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(e => { console.error(e); process.exit(1); });
}
