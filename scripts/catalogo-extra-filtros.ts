export interface RepoInfo {
  full_name: string;
  name: string;
  description: string | null;
  topics?: string[];
  stargazers_count: number;
  created_at?: string;
  owner?: { login?: string };
}

const text = (r: Pick<RepoInfo, 'name' | 'description' | 'topics'>) => `${r.name} ${r.description ?? ''} ${(r.topics ?? []).join(' ')}`;

const GAME_SIGNAL = new RegExp([
  String.raw`recomp`, String.raw`recompil`, String.raw`decomp`, String.raw`\bports?\b`, String.raw`porting`, String.raw`portage`, String.raw`portierung`,
  String.raw`native\s+(?:pc|windows|linux)`, String.raw`nativ[oa]`, String.raw`rekompil`, String.raw`ricompil`, String.raw`biên dịch lại`,
  '移植', '重编译', '重編譯', 'リコンパイル', 'рекомпил', 'перекомпил', String.raw`порт\b`, '리컴파일', '포팅',
].join('|'), 'i');

export const hasGameSignal = (r: Pick<RepoInfo, 'name' | 'description' | 'topics'>) => GAME_SIGNAL.test(text(r));

const SCAM = [
  /\bgta\s*-?\s*(?:6|vi)\b/i, /\bgtavi\b/i, /\bgta6\b/i, /kytyps5/i,
  /\b(?:crack(?:ed)?|keygen|serial\s*key|license\s*key|activator|warez|torrent|free\s+download|full\s+version\s+free)\b/i,
  /\b(?:executor|injector|spoofer|aimbot|wallhack|esp\s+hack|mod\s*menu|cheat\s+(?:engine|menu|tool)|hack\s+tool|trainer|stealer|license\s+bypass)\b/i,
];

const RANDOM_SUFFIX = /-(?:[a-z]+-){0,2}[0-9a-f]{4,8}$/i;

export const SWITCH_TITLES = new RegExp([
  String.raw`animal\s+crossing:?\s+new\s+horizons`, String.raw`\bacnh\b`, String.raw`xenoblade\s+chronicles\s+(?:2|3|x\b|definitive)`,
  String.raw`super\s+mario\s+(?:odyssey|3d\s+world|bros\.?\s+(?:35|wonder)|maker\s+2)`, String.raw`mario\s+party\s+(?:superstars|jamboree)`, String.raw`yoshi\s+and\s+the\s+mysterious\s+book`, String.raw`\blongshot\b`, String.raw`bowser'?s\s+fury`,
  String.raw`paper\s+mario:?\s+the\s+origami\s+king`, String.raw`pikmin\s+4`, String.raw`luigi'?s\s+mansion\s+(?:3|2\s+hd)`, String.raw`kirby\s+(?:star\s+allies|and\s+the\s+forgotten\s+land)`,
  String.raw`pok[eé]mon\s+(?:legends|sword|shield|scarlet|violet|brilliant|shining|let'?s\s+go|pokopia)`, String.raw`fire\s+emblem\s+(?:warriors|engage|three\s+houses)`,
  String.raw`donkey\s+kong\s+bananza`, String.raw`\bbananza\b`, String.raw`breath\s+of\s+the\s+wild`, String.raw`tears\s+of\s+the\s+kingdom`, String.raw`\b(?:botw|totk)\b`,
  String.raw`tomodachi\s+life`, String.raw`hyrule\s+warriors:?\s+age\s+of`, String.raw`echoes\s+of\s+wisdom`, String.raw`link'?s\s+awakening`, String.raw`splatoon\s+(?:2|3)`,
  String.raw`smash\s+bros\.?\s+ultimate`, String.raw`mario\s+kart\s+(?:8|world)`, String.raw`bayonetta\s+3`, String.raw`metroid\s+(?:dread|prime\s+4)`, String.raw`astral\s+chain`,
  String.raw`monster\s+hunter\s+(?:rise|generations\s+ultimate|xx\b)`, String.raw`\bmhgu\b`, String.raw`clubhouse\s+games`, String.raw`ring\s+fit`, String.raw`arms\b.*nintendo`,
].join('|'), 'i');

const SWITCH_WORDS = /\b(?:nintendo\s+switch|switch\s*2|for\s+switch|on\s+switch|switch\s+version|\(switch|nsw|yuzu|ryujinx|suyu|sudachi|citron|eden\s+emulator)\b|-nx$|\bns2\b|任天堂switch|スイッチ/i;

const OUT_OF_SCOPE = [
  /\bps5\b.*\b(?:homebrew|jailbr(?:eak|oken)\w*|builder)\b|\b(?:homebrew|jailbr(?:eak|oken)\w*)\b.*\bps5\b|\bon\s+the\s+ps5\b|\bto\s+the\s+ps5\b|\bnative\s+playstation\s+5\b|ps5\s+port\b/i,
  /\b(?:miyoo|anbernic|rg35xx|batocera|onionos|retroid|trimui)\b/i,
  /\barm64\s+handhelds?\b/i,
  /\b(?:meta\s+quest|quest\s+(?:2|3)|in\s+vr|vr\s+port|apple\s+vision)\b/i,
  /\b(?:ps\s*vita|psvita|3ds\s+homebrew|wii\s*u\s+homebrew|on\s+iphone|ipad|harmonyos|鸿蒙)\b/i,
];

const ANDROID_ONLY = (d: string) => /\bandroid\b/i.test(d) && !/\b(?:windows|linux|pc|steam\s*deck|win64|x64)\b/i.test(d);

const PRODUCT_IS = /^\W*(?:fan\s+)?(?:community\s+)?(?:fixes\s+and\s+)?(?:tradu[cç][aã]o|translation|traducci[oó]n|dublagem|mods?|mod\s+manager|launcher)\b/i;
const TOOL = /\b(?:static\s+recompiler|recompiler\s+for|(?:recomp(?:ilation)?|static\s+recompilation)\s+(?:runtime|librar(?:y|ies)|toolkit|framework)|runtime\s+librar(?:y|ies)|toolchain|\bsdk\b|compiler\s+and\s+linker|decompiler|disassembler|mod\s*(?:loader|platform|database)|mods\s+for|content\s+editor|save\s+editor|desktop\s+icons|(?:translation|tradu[cç][aã]o)\s+(?:patch|mod)|language\s+pack|pacote\s+de\s+idioma|dublagem\s+(?:pt-br\s+)?para|xdelta|release\s+tracker|awesome[-\s]list|curated\s+list|index\s+of|agent\s+skill|claude\s+code\s+skill|save\s*sync|cloud\s+(?:save|alternative)|re\s+toolkit)\b/i;
const HUB = /^(?:[^:—–-]{0,40}[:—–-]\s*)?(?:an?\s+|the\s+|uma?\s+|o\s+|el\s+|un\s+)?(?:(?:personal|shared|free|gratuito|cross-platform|windows|full-screen|offline|portable|portátil)\s+)*(?:game\s+)?(?:launcher|store|hub|dashboard|frontend)\b|\b(?:launcher|store|hub)\s+(?:for|para|em|e\s+instalador)\s+(?:all|your|the|native|pc|recomp|os|los|jogos|ports)|\b(?:all\s+in\s+one\s+place|num\s+lugar\s+s[oó]|um\s+lugar\s+s[oó])(?!\w)|\binstaller\s+for\s+a\s+\w+\s+recomp\b/i;

const NON_GAME = /\b(?:redis|in-memory\s+database|web\s+server|music\s+player|video\s+player|ip\s+cameras?|loudspeaker|film\s+(?:lab|stocks?)|input\s+method|输入法|网盘|kernel|firmware|router|(?:mouse|keyboard|gpu|usb)\s+(?:driver|configurator)|configurator\s+for|humanoid|reinforcement\s+learning|windows\s+(?:95|98(?:\s+se)?|xp|nt\s+4\.0|nt|2000|me)['’]?s?\s+own\s+userland|userland\s+statically|templeos|napster|flash\s+mx|borland|sambar|retail\s+plus|periodic\s+table|amazingmidi|power\s+goo|speech\s+synthesi[sz]er|stem\s+playback|damage\s+estimator|portable\s+builder)\b/i;

export function riskReason(r: RepoInfo, now = Date.now()): string | null {
  const t = text(r);
  if (SCAM.some(re => re.test(t))) return 'golpe';
  if (RANDOM_SUFFIX.test(r.name) && /\b(?:port|pc)\b/i.test(t) && r.stargazers_count < 50) return 'nome aleatório';
  const age = r.created_at ? now - Date.parse(r.created_at) : Infinity;
  if (age < 14 * 86400_000 && r.stargazers_count < 15) return 'novo demais';
  return null;
}

export function outOfScope(r: Pick<RepoInfo, 'name' | 'description' | 'topics'>): string | null {
  const t = text(r);
  if (SWITCH_WORDS.test(t) || SWITCH_TITLES.test(t)) return 'switch';
  if (OUT_OF_SCOPE.some(re => re.test(r.description ?? '')) || ANDROID_ONLY(r.description ?? '')) return 'fora do pc';
  if (NON_GAME.test(r.description ?? '')) return 'não é jogo';
  if (PRODUCT_IS.test(r.description ?? '') || TOOL.test(r.description ?? '') || HUB.test(r.description ?? '')) return 'ferramenta';
  return null;
}

export function spamDescriptions(repos: RepoInfo[]): Set<string> {
  const owners = new Map<string, Set<string>>();
  for (const r of repos) {
    const d = (r.description ?? '').trim().toLowerCase();
    if (d.length < 30) continue;
    const o = (r.owner?.login ?? r.full_name.split('/')[0] ?? '').toLowerCase();
    (owners.get(d) ?? owners.set(d, new Set()).get(d)!).add(o);
  }
  return new Set([...owners].filter(([, o]) => o.size >= 3).map(([d]) => d));
}

const BAD_ASSET = /crack|keygen|loader\.exe|injector|activator|\.(?:scr|bat|cmd|vbs|js|ps1|lnk|jar|msi\.exe)$/i;
export const badAssetName = (name: string) => BAD_ASSET.test(name);

export const switchOnlyOnIgdb = (platforms: { name?: string }[] | undefined) =>
  !!platforms?.length && platforms.every(p => /switch/i.test(p.name ?? ''));

const CODE_RULES: [string, RegExp][] = [
  ['ps3', /\b(?:BLUS|BLES|BCUS|BCES|BLJS|BLJM|BCJS|BCAS|BLAS|NPUB|NPEB|NPJB)[-_ ]?\d{5}\b/],
  ['ps4', /\bCUSA[-_ ]?\d{5}\b/],
  ['ps5', /\bPPSA[-_ ]?\d{5}\b/],
  ['psp', /\b(?:ULUS|ULES|UCUS|UCES|ULJS|ULJM|UCJS|NPUH|NPEH|NPJH)[-_ ]?\d{5}\b/],
  ['gc', /\(G[A-Z0-9]{2}[EPJ][0-9A-Z]{2}\)/],
];

const WORD_RULES: [string, RegExp][] = [
  ['n64', /\b(?:n64|nintendo\s*64|n64recomp)\b|任天堂64|ニンテンドウ64/i],
  ['x360', /\b(?:x360|xbox[\s-]*360|xenonrecomp|rexglue|xbla)\b/i],
  ['xbox', /\b(?:og\s*xbox|original\s+xbox|xbox(?!\s*(?:360|one|series)))\b/i],
  ['ps3', /\b(?:ps3|playstation\s*3|ps3recomp)\b/i],
  ['ps2', /\b(?:ps2|playstation\s*2|ps2recomp)\b|プレイステーション2/i],
  ['ps4', /\b(?:ps4|playstation\s*4)\b/i],
  ['ps1', /\b(?:ps1|psx|playstation\s*1|psxrecomp|psone)\b|\(playstation\)|playstation\s*\(19\d\d/i],
  ['psp', /\b(?:psp|playstation\s*portable)\b/i],
  ['gc', /\b(?:gamecube|ngc|gcn)\b|ゲームキューブ/i],
  ['wiiu', /\bwii\s*u\b/i],
  ['wii', /\bwii\b/i],
  ['3ds', /\b(?:3ds|nintendo\s+3ds)\b/i],
  ['nds', /\b(?:nds|nintendo\s*ds|ds\s+game)\b|\(ds\)|任天堂DS/i],
  ['gb', /\b(?:gba|game\s*boy\s*(?:advance|color)?|gbc|gbarecomp)\b/i],
  ['snes', /\b(?:snes|super\s*nintendo|super\s*famicom|snesrecomp)\b|スーパーファミコン|超任/i],
  ['nes', /\b(?:nes|famicom|nesrecomp)\b|ファミコン|红白机/i],
  ['saturn', /\b(?:sega\s+)?saturn\b|土星|セガサターン/i],
  ['dreamcast', /\bdreamcast\b|ドリームキャスト/i],
  ['segacd', /\b(?:sega\s*cd|mega\s*cd)\b/i],
  ['megadrive', /\b(?:mega\s*drive|genesis)\b|メガドライブ/i],
  ['sms', /\b(?:master\s+system|sega\s+mark\s+iii)\b/i],
  ['arcade', /\b(?:arcade|cps-?[123]|neo\s*geo|model\s*[23]|naomi|chihiro|system\s*(?:16|32)|mame\s+set|cv1000)\b|街机|アーケード/i],
  ['cdi', /\b(?:philips\s+)?cd-i\b/i],
  ['amiga', /\bamiga\b/i],
  ['atarist', /\batari\s*st\b/i],
  ['jaguar', /\batari\s+jaguar\b/i],
  ['c64', /\b(?:c64|commodore\s*64)\b/i],
  ['msx', /\bmsx\b/i],
  ['wonderswan', /\bwonder\s*swan\b/i],
  ['virtualboy', /\bvirtual\s*boy\b/i],
  ['mobile', /\b(?:j2me|java\s+me|mobile\s+game|apk-driven|android\s+game|gameloft'?s\s+\d{4}\s+j2me)\b/i],
  ['pc', /\b(?:ms-?dos|win32|win16|windows\s+9[58]|pcrecomp|netrecomp|unity\s*\/\s*mono)\b|\((?:dos|pc)[,)]|\bdos\s+(?:game|version|versão|versión|cd)\b|\bfrom\s+your\s+(?:own\s+)?(?:steam|gog)\b/i],
];

export const PLATFORM_NAMES: Record<string, string> = {
  wiiu: 'Wii U', '3ds': 'Nintendo 3DS', saturn: 'Sega Saturn', dreamcast: 'Dreamcast', segacd: 'Sega CD', sms: 'Master System', arcade: 'Arcade',
  cdi: 'Philips CD-i', virtualboy: 'Virtual Boy', mobile: 'Celular', amiga: 'Amiga', atarist: 'Atari ST', jaguar: 'Atari Jaguar', c64: 'Commodore 64', msx: 'MSX', wonderswan: 'WonderSwan',
};

export function inferConsole(repo: Pick<RepoInfo, 'name' | 'description' | 'topics'>): string | null {
  const t = text(repo);
  for (const [id, re] of CODE_RULES) if (re.test(t)) return id;
  for (const [id, re] of WORD_RULES) if (re.test(t)) return id;
  return null;
}

const IGDB_EXACT: Record<string, string> = {
  'playstation': 'ps1', 'nintendo entertainment system': 'nes', 'family computer': 'nes', 'family computer disk system': 'nes', 'super famicom': 'snes',
  'nintendo gamecube': 'gc', 'game boy': 'gb', 'game boy color': 'gb', 'game boy advance': 'gb', 'nintendo ds': 'nds', 'nintendo dsi': 'nds',
};
const IGDB_PC = /\b(?:pc\s*\(microsoft\s+windows\)|microsoft\s+windows|dos|linux|mac)\b/i;
const IGDB_SKIP = /\b(?:switch|ios|android|web\s+browser|stadia|xbox\s+(?:one|series)|playstation\s+(?:vita|vr))\b/i;

export function consoleFromIgdb(platforms: { name?: string }[] | undefined, repoText: string): string | null {
  const names = (platforms ?? []).map(p => p.name ?? '').filter(Boolean);
  const consoles: string[] = [];
  let pc = false;
  for (const n of names) {
    if (IGDB_PC.test(n)) { pc = true; continue; }
    if (IGDB_SKIP.test(n)) continue;
    const id = IGDB_EXACT[n.toLowerCase()] ?? inferConsole({ name: '', description: n });
    if (id && !consoles.includes(id)) consoles.push(id);
  }
  if (pc && (!consoles.length || /\b(?:pc|windows|dos|steam|gog)\s*(?:version|versão|original|\(|,|game)/i.test(repoText))) return 'pc';
  return consoles[0] ?? (pc ? 'pc' : null);
}
