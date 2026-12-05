import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONSOLE_NAME, toConsoleId } from '../src/shared/consoles';
import { type Asset, githubToken, guessAsset } from '../src/main/ports/github';
import { artPlatform } from '../src/main/artwork/service';
import { type IgdbGame, matchIgdb } from '../src/main/artwork/info';

const outFile = process.argv[2] || 'catalogo-extra.json';
const CATALOG_URL = process.env.CARTUCHO_CATALOG_URL || 'https://recompendium.com/unricopie/catalogo.json';
const UA = 'Cartucho/1.0 (https://github.com/GabrielGoris/cartucho)';

const SEARCHES = [
  { topic: 'recomp', pages: 4 },
  { topic: 'static-recompilation', pages: 3 },
  { topic: 'n64recomp', pages: 2 },
  { topic: 'xenonrecomp', pages: 2 },
];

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

async function fetchJson<T>(url: string, headers: Record<string, string> = { 'User-Agent': UA }): Promise<T> {
  for (let tries = 1; ; tries++) {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(25_000) }).catch(e => e as Error);
    if (!(r instanceof Error) && r.ok) return r.json() as Promise<T>;
    const busy = r instanceof Error || r.status === 403 || r.status === 429 || r.status >= 500;
    if (!busy || tries >= 3) throw new Error(r instanceof Error ? r.message : `HTTP ${r.status} em ${url}`);
    const wait = Number(!(r instanceof Error) && r.headers.get('retry-after')) || 4 * tries;
    await sleep(wait * 1000);
  }
}

const normRepo = (r: string | null | undefined) =>
  (r ?? '').trim().toLowerCase().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');

function isNoiseRepo(repo: GhRepo): boolean {
  const name = repo.name.toLowerCase();
  const desc = (repo.description ?? '').toLowerCase();
  const topics = new Set((repo.topics ?? []).map(t => t.toLowerCase()));
  if (topics.has('recompiler') || topics.has('decompiler') || topics.has('emulator') || topics.has('sdk')) return true;
  if (/\b(static recompiler|recompiler for|recompiler|decompiler|toolchain|compatibility layer|app store|launcher for|converts .* into native|turns a .* into a native|daily tracking|tradução|translation|language pack|pacote de idioma|xdelta|artwork|timers?|sdk)\b/.test(desc)) return true;
  if (/\b(nintendo switch|for switch|switch \(homebrew\)|jailbroken ps5|ps5 homebrew)\b/.test(desc) || /-nx$/i.test(name)) return true;
  if (/\b(on iphone|ipad|apple silicon macs|macos only|ios)\b/.test(desc) && !/\b(windows|linux|pc)\b/.test(desc)) return true;
  return false;
}

export function inferConsole(repo: Pick<GhRepo, 'name' | 'description' | 'topics'>): string | null {
  const text = `${repo.name} ${repo.description ?? ''} ${(repo.topics ?? []).join(' ')}`.toLowerCase();
  const rules: [string, RegExp][] = [
    ['n64', /\b(n64|nintendo\s*64|n64recomp)\b/],
    ['x360', /\b(x360|xbox[\s-]*360|xenonrecomp|rexglue)\b/],
    ['xbox', /\b(og\s*xbox|xbox(?!\s*360))\b/],
    ['ps3', /\b(ps3|playstation\s*3|ps3recomp)\b/],
    ['ps2', /\b(ps2|playstation\s*2|ps2recomp)\b/],
    ['ps1', /\b(ps1|psx|playstation\s*1)\b/],
    ['psp', /\b(psp|playstation\s*portable)\b/],
    ['gc', /\b(gamecube|ngc)\b/],
    ['wii', /\b(wii(?!\s*u))\b/],
    ['snes', /\b(snes|super\s*nintendo|super\s*famicom)\b/],
    ['nes', /\b(nes|famicom)\b/],
    ['gb', /\b(gba|game\s*boy\s*advance|game\s*boy|gbc)\b/],
    ['nds', /\b(nds|nintendo\s*ds)\b/],
    ['megadrive', /\b(mega\s*drive|genesis)\b/],
    ['switch', /\b(switch|nsw)\b/],
    ['pc', /\b(dos|win32)\b/],
  ];
  for (const [id, re] of rules) if (re.test(text)) return id;
  return null;
}

const TWITCH_ID = process.env.TWITCH_CLIENT_ID ?? '', TWITCH_SECRET = process.env.TWITCH_CLIENT_SECRET ?? '';
const IGDB = process.env.IGDB_API || 'https://api.igdb.com/v4', TWITCH_TOKEN = process.env.TWITCH_TOKEN_URL || 'https://id.twitch.tv/oauth2/token';
let igdbTok: string | null = null, igdbAt = 0;

async function getIgdbToken() {
  if (!TWITCH_ID || !TWITCH_SECRET) return null;
  const r = await fetch(`${TWITCH_TOKEN}?client_id=${encodeURIComponent(TWITCH_ID)}&client_secret=${encodeURIComponent(TWITCH_SECRET)}&grant_type=client_credentials`, { method: 'POST', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) return null;
  return ((await r.json()) as { access_token?: string }).access_token ?? null;
}

async function resolveIgdbGame(title: string, platform: string | null): Promise<IgdbGame | null> {
  if (!igdbTok) return null;
  const wait = igdbAt + 300 - Date.now();
  if (wait > 0) await sleep(wait);
  igdbAt = Date.now();
  const q = title.replace(/["\\]/g, ' ').trim();
  if (!q) return null;
  try {
    const r = await fetch(`${IGDB}/games`, {
      method: 'POST',
      body: `search "${q}"; fields id,name,aggregated_rating_count,platforms.name,cover.image_id; limit 10;`,
      headers: { 'Client-ID': TWITCH_ID, Authorization: `Bearer ${igdbTok}`, Accept: 'application/json', 'User-Agent': UA },
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) return null;
    const games = (await r.json()) as IgdbGame[];
    return matchIgdb(title, platform, games) ?? matchIgdb(title, null, games);
  } catch { return null; }
}

const cleanTitle = (name: string) => name
  .replace(/[-_]*(static[-_]?)?(recomp(iled|ilation)?|native[-_]?pc|pc[-_]?port|pc[-_]?native|port|launcher|xbla|xex|nintendods|steamdeck|windows|linux|win64|repo|qilin)[-_]*/gi, ' ')
  .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
  .replace(/[-_]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/\b\w/g, c => c.toUpperCase()) || name;

const GENERIC_TITLE = /^(static|experimental(?:\s+static)?|unofficial|native|early|wip|pc|recomp|recompiled|port|custom|how to take.*|(?:the\s+)?original\s+game(?:\s+program)?)$/i;

const PLAT_TAIL = String.raw`(?:for|on|to)\s+(?:the\s+)?(?:windows|linux|pc|macos|steam\s*deck|nintendo|n64|xbox|x360|ps2|ps3|ps3recomp|wii|switch|gamecube|psp|dreamcast|64-bit|portable\s+c\+\+|native\s+c)\b`;
const VIA_TAIL = String.raw`(?:via|using|built\s+with|made\s+(?:by|with))\b`;

function stripExtracted(raw: string): string {
  return raw
    .replace(/^(?:(?:unofficial|native|experimental|static)\s+)*(?:(?:pc|windows(?:\s+x64)?|linux)\s+)*ports?\s+of\s+/i, '')
    .replace(/^(?:the\s+)?(?:(?:xbox\s*360|ps2|ps3|n64|wii|switch|gamecube|original\s+xbox)\s+)?(?:\([^)]*\)\s*)?games?\s+/i, '')
    .replace(/\s*\([^)]*\).*$/g, '')
    .replace(new RegExp(String.raw`\s+${PLAT_TAIL}.*$`, 'i'), '')
    .replace(new RegExp(String.raw`\s+${VIA_TAIL}.*$`, 'i'), '')
    .replace(/\s+(?:native\s+)?pc\s+port.*$/i, '')
    .replace(/\s+\+\s+.*$/, '')
    .replace(/\s+\d+(?:\.\d+){1,3}$/, '')
    .replace(/^[\s:–—-]+|[\s:–—.,-]+$/g, '')
    .trim();
}

async function readmeTitle(fullName: string): Promise<string | null> {
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${fullName}/HEAD/README.md`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return null;
    const text = (await r.text()).slice(0, 4000);
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^#\s+(.+?)\s*$/);
      if (!m?.[1]) continue;
      const clean = stripExtracted(m[1].replace(/<[^>]+>/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'));
      if (clean.length >= 2 && clean.length <= 80 && !GENERIC_TITLE.test(clean)) return clean;
    }
    return null;
  } catch { return null; }
}

export function extractTitleFromDesc(desc: string | null | undefined): string | null {
  if (!desc) return null;
  const s = desc.replace(/\s+/g, ' ').trim();
  const ofPatterns = [
    new RegExp(String.raw`(?:static\s+)?recompilation\s+of\s+(?:the\s+(?:xbox\s*360|ps2|ps3|n64|wii|switch|gamecube|original\s+xbox)\s+version\s+of\s+)?([^;?]+?)(?:\.\s|\s+${PLAT_TAIL}|\s+${VIA_TAIL}|\s*\((?:xbox|ps2|ps3|n64|wii|switch|gamecube|psp|dreamcast|19\d\d|20\d\d)|$)`, 'i'),
    new RegExp(String.raw`(?:unofficial\s+|native\s+)?(?:pc\s+|windows(?:\s+x64)?\s+)?(?:and\s+linux\s+)?ports?\s*(?:\([^)]*\)\s*)?of\s+([^;?]+?)(?:\.\s|\s+${PLAT_TAIL}|\s+${VIA_TAIL}|\s*,|\s*\((?:xbox|ps2|ps3|n64|wii|switch|gamecube|psp|dreamcast|19\d\d|20\d\d)|$)`, 'i'),
  ];
  const headPatterns = [
    /^play\s+([^.;?]+?)\s+natively\b/i,
    /^([^.;?]{3,80}?)\s*(?:\((?:xbox\s*360|ps2|ps3|n64|wii|switch|gamecube|psp|xbox|dreamcast|dos)[^)]*\)|,?\s*(?:statically|natively)\s+recompiled\b|\s+for\s+(?:the\s+)?(?:original\s+)?(?:xbox|ps2|ps3|n64|wii|switch|gamecube|psp|dreamcast)\s*,\s*recompiled\b|native\s+pc\s+port\b|(?:pc\s+)?recompilation\b)/i,
  ];
  const pick = (list: RegExp[]) => {
    const hits: { idx: number; title: string }[] = [];
    for (const re of list) {
      const m = s.match(re);
      if (!m?.[1] || m.index == null) continue;
      const first = m[1].split(/\s+and\s+(?=[A-Z0-9])/)[0]!;
      const t = stripExtracted(first);
      if (t.length >= 2 && t.length <= 80 && !/^(a|an)\s+/i.test(t) && !GENERIC_TITLE.test(t)) hits.push({ idx: m.index, title: t });
    }
    return hits.sort((a, b) => a.idx - b.idx)[0]?.title ?? null;
  };
  return pick(ofPatterns) ?? pick(headPatterns);
}

function hasPcBinary(assets: Asset[]): boolean {
  const filtered = assets.filter(a => !/(android|nopc|ios|iphone|ipad|shaders?|pgo-profile|host-deps)/i.test(a.name));
  return !!(guessAsset(filtered, 'win32') || guessAsset(filtered, 'linux'));
}

async function main() {
  igdbTok = await getIgdbToken().catch(() => null);
  console.log(igdbTok ? 'IGDB ligado para títulos' : 'IGDB desligado (sem TWITCH_CLIENT_ID/TWITCH_CLIENT_SECRET)');
  const cat = await fetchJson<{ entradas?: { repo?: string | null }[] }>(CATALOG_URL);
  const existing = new Set((cat.entradas ?? []).map(e => normRepo(e.repo)).filter(Boolean));
  console.log(`Recompendium: ${existing.size} repos`);

  const candidates = new Map<string, GhRepo>();
  for (const { topic, pages } of SEARCHES) {
    for (let page = 1; page <= pages; page++) {
      const q = encodeURIComponent(`topic:${topic} archived:false fork:false`);
      const data = await fetchJson<{ items?: GhRepo[] }>(
        `https://api.github.com/search/repositories?q=${q}&sort=updated&order=desc&per_page=100&page=${page}`,
        ghHeaders,
      );
      const items = data.items ?? [];
      for (const item of items) {
        const key = item.full_name.toLowerCase();
        if (item.fork || item.archived || existing.has(key) || ignorar.has(key)) continue;
        if (!candidates.has(key)) candidates.set(key, item);
      }
      if (items.length < 100) break;
      await sleep(800);
    }
  }
  console.log(`Candidatos únicos fora do Recompendium: ${candidates.size}`);

  const entradas = [];
  for (const [key, repo] of candidates) {
    const aj = ajustes.get(key);
    if (!aj && isNoiseRepo(repo)) continue;
    const consola = aj?.consola ?? inferConsole(repo);
    if (!consola) continue;

    let rels: GhRelease[];
    try {
      rels = await fetchJson<GhRelease[]>(`https://api.github.com/repos/${repo.full_name}/releases?per_page=5`, ghHeaders);
    } catch { continue; }

    const rel = rels.find(r => !r.draft && hasPcBinary(r.assets ?? []));
    if (!rel) continue;

    const cid = toConsoleId(consola);
    const wip = rel.prerelease || /^v?0\.0\./.test(rel.tag_name) || /\b(wip|alpha|experimental)\b/i.test(repo.description ?? '');
    const fromDesc = extractTitleFromDesc(repo.description);
    const fallbackTitle = cleanTitle(repo.name);
    let nombre = aj?.nombre ?? fromDesc ?? fallbackTitle;
    let portada: string | undefined;
    if (igdbTok) {
      const plat = artPlatform(cid, CONSOLE_NAME[cid] ?? consola);
      let matched = (await resolveIgdbGame(nombre, plat))
        ?? (!aj?.nombre && fromDesc && fromDesc !== fallbackTitle ? await resolveIgdbGame(fallbackTitle, plat) : null);
      if (!aj?.nombre && !matched?.name) {
        const fromReadme = await readmeTitle(repo.full_name);
        if (fromReadme && fromReadme !== nombre && fromReadme !== fallbackTitle) matched = await resolveIgdbGame(fromReadme, plat);
      }
      if (!aj?.nombre && !matched?.name) continue;
      if (!aj?.nombre && matched?.name) nombre = matched.name;
      if (matched?.cover?.image_id) portada = `https://images.igdb.com/igdb/image/upload/t_cover_big/${matched.cover.image_id}.jpg`;
    }
    entradas.push({
      entry: `gh:${key}`,
      nombre,
      repo: repo.full_name,
      consola: cid,
      consola_nombre: CONSOLE_NAME[cid] ?? consola,
      desarrollador: repo.owner?.login ?? null,
      estado: aj?.estado ?? (wip ? 'experimental' : 'playable'),
      desc: repo.description ? { en: repo.description } : undefined,
      version: rel.tag_name,
      fecha: rel.published_at?.slice(0, 10) ?? null,
      estrellas: repo.stargazers_count,
      ...(portada ? { arte: { portada } } : {}),
    });
  }

  entradas.sort((a, b) => b.estrellas - a.estrellas || a.nombre.localeCompare(b.nombre));
  writeFileSync(outFile, JSON.stringify({ formato: 1, generado: new Date().toISOString(), entradas }, null, 2), 'utf8');
  console.log(`Catálogo extra: ${entradas.length} entradas salvas em ${outFile}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(e => { console.error(e); process.exit(1); });
}
