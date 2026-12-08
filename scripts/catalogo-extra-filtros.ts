export interface RepoInfo {
  full_name: string;
  name: string;
  description: string | null;
  topics?: string[];
  stargazers_count: number;
  created_at?: string;
  owner?: { login?: string };
}

const text = (r: Pick<RepoInfo, 'name' | 'description' | 'topics'>) => `${r.name} ${r.name.replace(/[-_.]+/g, ' ')} ${r.description ?? ''} ${(r.topics ?? []).join(' ')}`;

const GAME_SIGNAL = new RegExp([
  String.raw`recomp(?!ress|os|ens|uter)`, String.raw`recompil`, String.raw`decomp`, String.raw`\bports?\b`, String.raw`porting`, String.raw`portage`, String.raw`portierung`,
  String.raw`native\s+(?:pc|windows|linux)`, String.raw`nativ[oa]`, String.raw`rekompil`, String.raw`ricompil`, String.raw`biên dịch lại`,
  '移植', '重编译', '重編譯', 'リコンパイル', 'рекомпил', 'перекомпил', String.raw`порт\b`, '리컴파일', '포팅',
].join('|'), 'i');

export const hasGameSignal = (r: Pick<RepoInfo, 'name' | 'description' | 'topics'>) => GAME_SIGNAL.test(text(r));

const SCAM = [
  /\bgta\s*-?\s*(?:6|vi)\b/i, /\bgtavi\b/i, /\bgta6\b/i, /kytyps5/i, /\bblood\s*borne\b/i, /\bhack\s+20\d\d\b/i, /\bforza\s+horizon\s+[45]\b/i,
  /\b(?:crack(?:ed)?|keygen|serial\s*key|license\s*key|activator|warez|torrent|free\s+download|full\s+version\s+free)\b/i,
  /\b(?:executor|injector|spoofer|aimbot|wallhack|esp\s+hack|mod\s*menu|cheat\s+(?:engine|menu|tool)|hack\s+tool|trainer|stealer|license\s+bypass)\b/i,
];

const RANDOM_SUFFIX = /-(?:[a-z]+-){0,2}[0-9a-f]{4,8}$/i;

export const SWITCH_TITLES = new RegExp([
  String.raw`animal\s+crossing:?\s+new\s+horizons`, String.raw`\bacnh\b`, String.raw`xenoblade\s+chronicles\s+(?:2|3|x\b|definitive)`,
  String.raw`super\s+mario\s+(?:odyssey|3d\s+world|bros\.?\s+(?:35|wonder)|maker\s+2)`, String.raw`mario\s+party\s+(?:superstars|jamboree)`, String.raw`mario\s+strikers:?\s+battle\s+league`, String.raw`yoshi\s+and\s+the\s+mysterious\s+book`, String.raw`\blongshot\b`, String.raw`bowser'?s\s+fury`,
  String.raw`paper\s+mario:?\s+the\s+origami\s+king`, String.raw`pikmin\s+4`, String.raw`luigi'?s\s+mansion\s+(?:3|2\s+hd)`, String.raw`kirby\s+(?:star\s+allies|and\s+the\s+forgotten\s+land)`,
  String.raw`pok[eé]mon\s+(?:legends|sword|shield|scarlet|violet|brilliant|shining|let'?s\s+go|pokopia)`, String.raw`fire\s+emblem\s+(?:warriors|engage|three\s+houses)`,
  String.raw`donkey\s+kong\s+bananza`, String.raw`\bbananza\b`, String.raw`breath\s+of\s+the\s+wild`, String.raw`tears\s+of\s+the\s+kingdom`, String.raw`\b(?:botw|totk)\b`,
  String.raw`tomodachi\s+life`, String.raw`hyrule\s+warriors:?\s+age\s+of`, String.raw`echoes\s+of\s+wisdom`, String.raw`link'?s\s+awakening`, String.raw`splatoon\s+(?:2|3)`,
  String.raw`smash\s+bros\.?\s+ultimate`, String.raw`mario\s+kart\s+(?:8|world)`, String.raw`bayonetta\s+3`, String.raw`metroid\s+(?:dread|prime\s+4)`, String.raw`astral\s+chain`,
  String.raw`monster\s+hunter\s+(?:rise|generations\s+ultimate|xx\b)`, String.raw`\bmhgu\b`, String.raw`clubhouse\s+games`, String.raw`ring\s+fit`, String.raw`arms\b.*nintendo`,
].join('|'), 'i');

const SWITCH_WORDS = /\b(?:nintendo\s+switch|switch\s*2|for\s+switch|on\s+switch|switch\s+version|nsw|yuzu|xc2-recomp|ryujinx|suyu|sudachi|citron|eden\s+emulator|exefs|romfs|nsp|xci)\b|\(switch\b|-nx\b|\b0100[0-9a-f]{12}\b|\bns2\b|任天堂switch|スイッチ/i;

const OUT_OF_SCOPE = [
  /\bps5\b.*\b(?:homebrew|jailbr(?:eak|oken)\w*|builder)\b|\b(?:homebrew|jailbr(?:eak|oken)\w*)\b.*\bps5\b|\bon\s+the\s+ps5\b|\bto\s+the\s+ps5\b|\bnative\s+playstation\s+5\b|ps5\s+port\b/i,
  /\b(?:miyoo|anbernic|rg35xx|batocera|onionos|retroid|trimui)\b/i,
  /\barm64\s+handhelds?\b/i,
  /\b(?:meta\s+quest|quest\s+(?:2|3)|in\s+vr|vr\s+port|apple\s+vision)\b/i,
  /\b(?:ps\s*vita|psvita|3ds\s+homebrew|wii\s*u\s+homebrew|on\s+iphone|ipad|harmonyos|鸿蒙)\b/i,
];

const OTHER_TARGET = [
  /\b(?:wii\s*u|wii|n?3ds|nintendo\s+3ds|(?:sega\s+)?saturn|(?:sega\s+)?dreamcast|ps4|ps5|psp|ps\s*vita|xbox\s*360|xbox\s+series|xbox\s+one|gamecube|r36s)\s+(?:(?!recomp)[\w-]+\s+)?(?:port|build|homebrew)\b(?!\s+(?:for|to)\s+(?:windows|pc|linux))/i,
  /(?<!\b(?:pc|windows|linux)\s)\bport\s+for\s+(?:the\s+)?(?:sega\s+)?(?:dreamcast|saturn|n?3ds|wii|psp|ps4|ps5|gamecube)\b/i,
  /\b(?:ported|port)\s+(?:of\s+.{1,60}?\s+)?to\s+(?:the\s+)?(?:new\s+)?(?:nintendo\s+)?(?:playstation\s+vita|ps\s*vita|vita|3ds|wii|saturn|dreamcast|ps4|ps5|psp|xbox\s+series|xbox\s+one|xbox\s*360|r36s|analogue\s+pocket)\b/i,
  /\b(?:for|on)\s+(?:the\s+|an?\s+)?(?:ps5|playstation\s+5|xbox\s+series|xbox\s+one|new\s+nintendo\s+3ds|nintendo\s+3ds|3ds|analogue\s+pocket|r36s)\b/i,
  /\b(?:zeebo|hyperscan|m5stack|esp32|lilygo|t-deck|n-gage|anyps5|openorbis|developer\s+mode|dev\s+mode|analogue\s+pocket|openfpga|yaul|libogc)\b/i,
];
const SWITCH_TARGET = /\bswitch\s+(?:homebrew\s+)?port\s+of\b|\bport(?:ed)?\s+to\s+(?:the\s+)?(?:nintendo\s+)?switch\b|\b(?:for|on)\s+(?:the\s+)?(?:nintendo\s+)?switch\b(?!\s*\))(?![^(]*\bto\s+(?:pc|windows|linux)\b)|\bswitch\s+homebrew\b|\bnro\b/i;
const OTHER_TARGET_NAME = /[-_](?:ps5|ps4|xbox|3ds|wii|gx|psp|vita|dc|saturn|360|switch|nx|ps|android|web)[-_]?$/i;

const ADDON = /\b(?:palettes?|menus|mods?|mode|patch|textures?|borders|reloaded|translation|hack)\b[^.]{0,60}\b(?:for|on)\s+(?:[A-Z][\w'!:-]*\s+){0,5}(?:[A-Z]\w*)?Recomp\b|\bplay\s+.{2,60}?\s+as\s+.{2,60}?\s+characters\b|\b(?:mode\s+for|online\s+(?:co-op|lobby|multiplayer)\s+for|online\s+lobby|match\s+relay|performance\s+patch|spanish\s+menus|real\s+16:9|widescreen\s+(?:patch|hack)\s+for)\b|^\W*(?:thirty|\d+)\s+more\b|^\W*online\s+(?:co-op|lobby|multiplayer)\b/i;
const ADDON_NAME = /(?:^|[-_])(?:mods?|addons?|patch|palette|frames|textures?|widescreen|es|ptbr|pt-br|server|save-?convert(?:er)?|presence|randomizer|discord|appimage|launcher|installer|fixes?|freecam|stereo|ci-assets)(?:[-_.]|$)|gen[1-4]-?recomp|^[a-z0-9]+recomp[-_](?!pc$|port$|native$|linux$|windows$|releases?$)/i;
const RUNTIME = /^\W*(?:an?\s+)?(?:\S+\s+){0,4}(?:tool|tools|toolkit|toolchain|ide|framework|library|recompiler|decompiler|sdk)\b|^(?:\S+\s+){0,3}(?:games|titles)\s+(?:statically\s+)?recompiled\b|\b(?:runs?|play|turns?)\s+(?!(?:from|your|on|in|it|the\s+game)\b)(?:\S+\s+){0,5}(?:games|titles|discs|disc\s+images?)\b(?!\s+(?:of|from)\b)|\brom-to-c\b|\bany\s+(?:\S+\s+){0,2}games?\b|\b(?:your|all)\s+(?!own\b)(?:\S+\s+){0,3}games\b|\bcollection\s+of\s+(?:\S+\s+){0,2}games\b|^\W*motor\s+de\b|\bper-game\s+profiles\b|^\W*(?:an?\s+)?(?:\S+\s+){0,4}script\b|\bresearch\s+(?:project|baseline)\b|\b(?:recompilation|native-port|port)\s+front[\s-]?end\b|\bfrontend\s+and\s+native\s+pc\s+runtime\b|\bservers?\s+(?:closed|shut)|\bcartridge\s+module\b/i;
const RUNTIME_NAME = /recompiler|^(?:n64|gba?|gbc|nes|snes|ps[1-3x]|psx|xenon|ps2-native|dol|sat|saturn|cps[12]|neogeo)[-_]?recomp(?:iled)?(?:[-_](?:clang|x|tools?|runtime|sdk))?$/i;

const MAC_ONLY = (d: string) => /\b(?:apple\s+silicon|macs?|macos)\b/i.test(d) && !/\b(?:windows|linux|pc\s+port|steam\s*deck|win64|x64)\b/i.test(d);
const ANDROID_ONLY = (d: string) => (/\bandroid\b/i.test(d) && !/\b(?:windows|linux|pc|steam\s*deck|win64|x64)\b/i.test(d))
  || (/\b(?:in\s+the\s+browser|webassembly)\b/i.test(d) && !/\b(?:windows|linux|pc|steam\s*deck|win64|x64|native)\b/i.test(d));

const PRODUCT_IS = /^\W*(?:fan\s+)?(?:community\s+)?(?:fixes\s+and\s+)?(?:tradu[cç][aã]o|translation|traducci[oó]n|dublagem|mods?|mod\s+manager|launcher)\b/i;
const TOOL = /\b(?:static\s+recompiler|recompiler\s+for|(?:recomp(?:ilation)?|static\s+recompilation)\s+(?:runtime|librar(?:y|ies)|toolkit|framework)|runtime\s+librar(?:y|ies)|toolchain|\bsdk\b|compiler\s+and\s+linker|decompiler|disassembler|mod\s*(?:loader|platform|database)|mods\s+for|content\s+editor|save\s+editor|desktop\s+icons|(?:translation|tradu[cç][aã]o)\s+(?:patch|mod)|language\s+pack|pacote\s+de\s+idioma|dublagem\s+(?:pt-br\s+)?para|xdelta|release\s+tracker|awesome[-\s]list|curated\s+list|index\s+of|agent\s+skill|claude\s+code\s+skill|save\s*sync|cloud\s+(?:save|alternative)|re\s+toolkit)\b/i;
const HUB = /\bfront\s*-?\s*end\s+for\b|\bgame\s+launcher\s+for\b|\bproject\s+hub\b|^(?:[^:—–-]{0,40}[:—–-]\s*)?(?:an?\s+|the\s+|uma?\s+|o\s+|el\s+|un\s+)?(?:(?:personal|shared|free|gratuito|cross-platform|windows|full-screen|offline|portable|portátil)\s+)*(?:game\s+)?(?:launcher|store|hub|dashboard|frontend)\b|\b(?:launcher|store|hub)\s+(?:for|para|em|e\s+instalador)\s+(?:all|your|the|native|pc|recomp|os|los|jogos|ports)|\b(?:all\s+in\s+one\s+place|num\s+lugar\s+s[oó]|um\s+lugar\s+s[oó])(?!\w)|\binstaller\s+for\s+a\s+\w+\s+recomp\b/i;

const NON_GAME = /\b(?:system[-\s]menu|miner|mining|hashrate|smos|mumu|adb|discord|rich\s+presence|save\s+(?:file\s+)?converter|randomizer|program\s+manager|code\s+api|terminal\s+emulator|download\s+manager|aria2|ghostty|(?:desktop|whale)\s+pet|encarta|wallpaper|wii\s+menu|debug\s+watch|redis|in-memory\s+database|web\s+server|music\s+player|video\s+player|ip\s+cameras?|loudspeaker|film\s+(?:lab|stocks?)|input\s+method|输入法|网盘|kernel|firmware|router|(?:mouse|keyboard|gpu|usb)\s+(?:driver|configurator)|configurator\s+for|humanoid|reinforcement\s+learning|windows\s+(?:95|98(?:\s+se)?|xp|nt\s+4\.0|nt|2000|me)['’]?s?\s+own\s+userland|userland\s+statically|templeos|napster|flash\s+mx|borland|sambar|retail\s+plus|periodic\s+table|amazingmidi|power\s+goo|speech\s+synthesi[sz]er|stem\s+playback|damage\s+estimator|portable\s+builder)\b/i;

export function riskReason(r: RepoInfo, now = Date.now()): string | null {
  const t = text(r);
  if (SCAM.some(re => re.test(t))) return 'golpe';
  if (RANDOM_SUFFIX.test(r.name) && /\b(?:port|pc)\b/i.test(t) && r.stargazers_count < 50) return 'nome aleatório';
  const age = r.created_at ? now - Date.parse(r.created_at) : Infinity;
  if (age < 14 * 86400_000 && r.stargazers_count < 15) return 'novo demais';
  return null;
}

const EMULATOR = (d: string) => /^\W*(?:\S+\s+){0,5}(?:emulator|emulador|emulateur)\b/i.test(d) && !/\b(?:no|not|without|sem|sin|não|nao|non|instead\s+of|rather\s+than|unlike)\s+(?:an?\s+|any\s+|um\s+|un\s+)?(?:\S+\s+)?emulat/i.test(d);

export function outOfScope(r: Pick<RepoInfo, 'name' | 'description' | 'topics'>): string | null {
  const t = text(r), d = r.description ?? '';
  if (OUT_OF_SCOPE.some(re => re.test(d)) || ANDROID_ONLY(d) || MAC_ONLY(d) || (OTHER_TARGET.some(re => re.test(d)) && !/\b(?:to|for|on)\s+(?:the\s+)?(?:pc|windows|linux)\b/i.test(d)) || (SWITCH_TARGET.test(d) && !/\b(?:to|for|on)\s+(?:the\s+)?(?:pc|windows|linux)\b/i.test(d)) || (/\b(?:portmaster|linux\s+(?:arm\s+)?handhelds?)\b/i.test(d) && !/\bwindows\b/i.test(d)) || (OTHER_TARGET_NAME.test(r.name) && !/\b(?:pc|windows|linux)\b/i.test(d))) return 'fora do pc';
  if (NON_GAME.test(d)) return 'não é jogo';
  if (EMULATOR(d)) return 'ferramenta';
  if (PRODUCT_IS.test(d) || TOOL.test(d) || HUB.test(d) || RUNTIME.test(d) || RUNTIME_NAME.test(r.name)) return 'ferramenta';
  if (ADDON.test(d) || ADDON_NAME.test(r.name)) return 'mod';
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

export const switchHint = (r: Pick<RepoInfo, 'name' | 'description' | 'topics'>): string | null => {
  const t = text(r);
  if (!SWITCH_WORDS.test(t) && !SWITCH_TITLES.test(t)) return null;
  return /\bswitch\s*2\b|\bns2\b/i.test(t) ? 'switch2' : 'switch';
};

export const isSwitch = (c: string | null | undefined) => c === 'switch' || c === 'switch2';

export const switchOnlyOnIgdb = (platforms: { name?: string }[] | undefined) =>
  !!platforms?.length && platforms.every(p => /switch/i.test(p.name ?? ''));

const CODE_RULES: [string, RegExp][] = [
  ['switch', /\b0100[0-9A-Fa-f]{12}\b/],
  ['ps3', /\b(?:BLUS|BLES|BCUS|BCES|BLJS|BLJM|BCJS|BCAS|BLAS|NPUB|NPEB|NPJB)[-_ ]?\d{5}\b/],
  ['ps2', /\b(?:SLUS|SLES|SCUS|SCES|SLPS|SLPM|SCPS|SLKA)[-_ ]?(?:[256]\d{4}|97\d{3})\b/],
  ['ps1', /\b(?:SLUS|SLES|SCUS|SCES|SLPS|SLPM|SCPS)[-_ ]?\d{5}\b/],
  ['ps4', /\bCUSA[-_ ]?\d{5}\b/],
  ['ps5', /\bPPSA[-_ ]?\d{5}\b/],
  ['psp', /\b(?:ULUS|ULES|UCUS|UCES|ULJS|ULJM|UCJS|NPUH|NPEH|NPJH)[-_ ]?\d{5}\b/],
  ['gc', /\(G[A-Z0-9]{2}[EPJ][0-9A-Z]{2}\)/],
];

const WORD_RULES: [string, RegExp][] = [
  ['switch2', /\b(?:nintendo\s+)?switch\s*2\b|\bns2\b/i],
  ['switch', /\bnintendo\s+switch\b|\(switch\b|\bnsw\b|\bxc2-recomp\b|\bexefs\b|\bromfs\b/i],
  ['n64', /\b(?:n64|nintendo\s*64|n64recomp)\b|任天堂64|ニンテンドウ64/i],
  ['x360', /\b(?:x360|xbox[\s-]*360|xenonrecomp|rexglue|xbla|xbox\s+live\s+arcade)\b/i],
  ['xbox', /\b(?:og\s*xbox|original\s+xbox(?!\s*360)|xbe|xbox(?!\s*(?:360|one|series|live\s+arcade)))\b/i],
  ['ps3', /\b(?:ps3|playstation\s*3|ps3recomp)\b/i],
  ['ps2', /\b(?:ps2|playstation\s*2|ps2recomp|ps2-native-recomp)\b|プレイステーション2/i],
  ['ps4', /\b(?:ps4|playstation\s*4)\b/i],
  ['ps1', /\b(?:ps1|psx|playstation\s*1|psxrecomp|psone)\b|\(playstation[,)]|playstation\s*\(19\d\d|\bplaystation\s+(?:1\b|game\b|version\b|light-?gun|recomp\w*|port\b|static)/i],
  ['psp', /\b(?:psp|playstation\s*portable)\b/i],
  ['gc', /\b(?:gamecube|ngc|gcn|dolrecomp|gekkoforge)\b|ゲームキューブ/i],
  ['wiiu', /\bwii\s*u\b/i],
  ['wii', /\bwii\b/i],
  ['3ds', /\b(?:3ds|nintendo\s+3ds)\b/i],
  ['nds', /\b(?:nds|nintendo\s*ds|ds\s+game)\b|\(ds\)|任天堂DS/i],
  ['gb', /\b(?:gba|game\s*boy\s*(?:advance|color)?|gbc|gbarecomp)\b/i],
  ['snes', /\b(?:snes|super\s*nintendo|super\s*famicom|snesrecomp)\b|スーパーファミコン|超任/i],
  ['nes', /\b(?:nes|famicom|nesrecomp)\b|ファミコン|红白机/i],
  ['saturn', /\b(?:sega\s+)?saturn\b|\b(?:sat|saturn)recomp\b|土星|セガサターン/i],
  ['dreamcast', /\bdreamcast\b|ドリームキャスト/i],
  ['segacd', /\b(?:sega\s*cd|mega\s*cd)\b/i],
  ['32x', /\b(?:sega\s+)?32x\b/i],
  ['megadrive', /\bmega\s*drive\b|\bsega\s+genesis\b|\(genesis\b|\bgenesis\s*[),/]|\bgenesis\s+(?:game|version|rom)\b|メガドライブ/i],
  ['sms', /\b(?:master\s+system|sega\s+mark\s+iii)\b/i],
  ['mobile', /\b(?:apple\s+arcade|j2me|java\s+me|mobile\s+game|apk-driven|android\s+game|iphone\s+game|ios\s+game)\b|\(ios\b/i],
  ['arcade', /\b(?:cps[12]recomp|neogeorecomp|arcade-decomp|arcade\s+(?:game|version|board|classic|beat|shoot|hardware|apm3)|\(arcade|cps-?[123]|neo\s*geo|model\s*[23]|naomi|chihiro|system\s*(?:16|32)|mame\s+set|cv1000)\b|街机|アーケード/i],
  ['cdi', /\b(?:philips\s+)?cd-i\b/i],
  ['amiga', /\bamiga\b/i],
  ['atarist', /\batari\s*st\b/i],
  ['jaguar', /\batari\s+jaguar\b/i],
  ['c64', /\b(?:c64|commodore\s*64)\b/i],
  ['msx', /\bmsx\b/i],
  ['wonderswan', /\bwonder\s*swan\b/i],
  ['virtualboy', /\bvirtual\s*boy\b/i],
  ['pc', /\b(?:ms-?dos|win32|win16|windows\s+9[58]|pcrecomp|netrecomp|unity\s*\/\s*mono)\b|\((?:dos|pc)[,)]|\bdos\s+(?:game|version|versão|versión|cd)\b|\bfrom\s+your\s+(?:own\s+)?(?:steam|gog)\b/i],
];

const WEAK_RULES: [string, RegExp][] = [['arcade', /\barcade\b/i]];

export const PLATFORM_NAMES: Record<string, string> = {
  wiiu: 'Wii U', '3ds': 'Nintendo 3DS', saturn: 'Sega Saturn', dreamcast: 'Dreamcast', segacd: 'Sega CD', sms: 'Master System', arcade: 'Arcade',
  cdi: 'Philips CD-i', '32x': 'Sega 32X', virtualboy: 'Virtual Boy', mobile: 'Celular', amiga: 'Amiga', atarist: 'Atari ST', jaguar: 'Atari Jaguar', c64: 'Commodore 64', msx: 'MSX', wonderswan: 'WonderSwan',
};

const firstHit = (t: string): string | null => {
  let best: { id: string; at: number } | null = null;
  for (const rules of [CODE_RULES, WORD_RULES, WEAK_RULES]) {
    for (const [id, re] of rules) {
      const m = re.exec(t);
      if (m && (!best || m.index < best.at)) best = { id, at: m.index };
    }
    if (best) return best.id;
  }
  return null;
};

export function inferConsole(repo: Pick<RepoInfo, 'name' | 'description' | 'topics'> & { owner?: { login?: string } }): string | null {
  return firstHit(repo.description ?? '') ?? firstHit(repo.name.replace(/[-_]/g, ' ')) ?? firstHit((repo.topics ?? []).join(' '))
    ?? (repo.owner?.login ? firstHit(repo.owner.login.replace(/[-_]/g, ' ').replace(/(?<=[a-z])(?=(?:ps[1-3x]|n64|x360|xbox|snes|nes|gba)\b)/gi, ' ')) : null);
}

const IGDB_EXACT: Record<string, string> = {
  'playstation': 'ps1', 'nintendo entertainment system': 'nes', 'family computer': 'nes', 'family computer disk system': 'nes', 'super famicom': 'snes',
  'nintendo switch': 'switch', 'nintendo switch 2': 'switch2', 'nintendo gamecube': 'gc', 'game boy': 'gb', 'game boy color': 'gb', 'game boy advance': 'gb', 'nintendo ds': 'nds', 'nintendo dsi': 'nds',
};
const IGDB_PC = /\b(?:pc\s*\(microsoft\s+windows\)|microsoft\s+windows|dos|linux|mac)\b/i;
const IGDB_SKIP = /\b(?:ios|android|web\s+browser|stadia|xbox\s+(?:one|series)|playstation\s+(?:vita|vr))\b/i;

const GEN = ['nes', 'sms', 'megadrive', 'gb', 'snes', 'segacd', '32x', 'saturn', 'ps1', 'n64', 'dreamcast', 'ps2', 'gc', 'xbox', 'nds', 'psp', 'x360', 'wii', 'ps3', '3ds', 'wiiu', 'ps4', 'switch', 'ps5', 'switch2'];
const gen = (id: string) => { const i = GEN.indexOf(id); return i < 0 ? GEN.length : i; };

export interface IgdbRelease { date?: number; platform?: { name?: string } }

export function consoleFromIgdb(platforms: { name?: string }[] | undefined, repoText: string, releases?: IgdbRelease[]): string | null {
  const idOf = (n: string) => IGDB_PC.test(n) ? 'pc' : IGDB_SKIP.test(n) ? null : IGDB_EXACT[n.toLowerCase()] ?? inferConsole({ name: '', description: n });
  const pcHint = /\b(?:pc|windows|dos|steam|gog)\s*(?:version|versão|original|\(|,|game)/i.test(repoText);
  const dated = (releases ?? []).filter(r => r.date && r.platform?.name).map(r => ({ id: idOf(r.platform!.name!), year: new Date(r.date! * 1000).getUTCFullYear() })).filter((r): r is { id: string; year: number } => !!r.id);
  if (dated.length) {
    const first = Math.min(...dated.map(r => r.year));
    const ids = [...new Set(dated.filter(r => r.year === first).map(r => r.id))];
    const consoles = ids.filter(i => i !== 'pc').sort((x, y) => gen(x) - gen(y));
    if (ids.includes('pc') && (!consoles.length || pcHint)) return 'pc';
    if (consoles.length) return consoles[0]!;
  }
  const names = (platforms ?? []).map(p => p.name ?? '').filter(Boolean);
  const consoles: string[] = [];
  let pc = false;
  for (const n of names) {
    const id = idOf(n);
    if (id === 'pc') { pc = true; continue; }
    if (id && !consoles.includes(id)) consoles.push(id);
  }
  consoles.sort((x, y) => gen(x) - gen(y));
  if (pc && (!consoles.length || pcHint)) return 'pc';
  return consoles[0] ?? (pc ? 'pc' : null);
}

const CON = String.raw`(?:snes|super\s+nintendo|super\s+famicom|nes|famicom|n64|nintendo\s+64|psx|ps1|ps2|ps3|ps4|ps5|psp|playstation(?:\s*[1-5])?|xbox\s*360|x360|xbla|xbox\s+live\s+arcade|original\s+xbox|og\s+xbox|xbox|xbe|wii\s*u|wii(?:ware)?|gamecube|gc|gba|gbc|game\s*boy(?:\s+(?:advance|color))?|gb|nds|nintendo\s+ds|ds|3ds|nintendo\s+3ds|dreamcast|saturn|sega\s+saturn|sega\s+cd|mega\s*drive|sega\s+genesis|sega\s+32x|32x|arcade|neo\s*geo|cps-?[123]|dos|ms-dos|pc|windows(?:\s+(?:10|11|x64))?|linux|steam\s*deck|macos|android|j2me|virtual\s*boy|wonder\s*swan(?:\s+colou?r)?|game\s+gear|neo\s*geo\s+pocket(?:\s+colou?r)?|pc\s*engine|turbografx(?:-16)?|ps\s*vita|vita|amiga(?:\s+aga)?|cd-i|philips\s+cd-i|atari\s*st|msx|c64|commodore\s*64)`;
const CON_LEAD = String.raw`(?:game\s*boy(?:\s+(?:advance|colou?r))?|wonder\s*swan(?:\s+colou?r)?|game\s+gear|snes|n64|psx|ps1|ps2|ps3|ps4|psp|xbox\s*360|x360|xbla|original\s+xbox|og\s+xbox|xbox|gba|gamecube|dreamcast|dos|pc)`;
const CON_TAIL = String.raw`(?:snes|super\s+nintendo|super\s+famicom|nes|famicom|n64|nintendo\s+64|psx|ps1|ps2|ps3|ps4|ps5|xbox\s*360|x360|xbla|original\s+xbox|og\s+xbox|xbox|xbe|gamecube|dreamcast|sega\s+saturn|mega\s*drive|sega\s+genesis|3ds|nintendo\s+3ds|gba|wii\s*u|psp|ps\s*vita|neo\s*-?\s*geo\s*cd|neocd|multi-platform|multiplatform|cross-platform|dos|ms-dos|pc|windows(?:\s+(?:10|11|x64))?|linux|steam\s*deck|macos|android|j2me|virtual\s*boy)`;
const NOISE = String.raw`(?:retail|early|prototype|local|static|native|unofficial|fan[- ]made|experimental|enhanced|portable|community|standalone|faithful|beta|alpha|wip|work-in-progress|eur|usa|jpn|pal|ntsc)`;
const KIND = String.raw`(?:re-?comp(?:iled|ilation|ile)?s?|decomp(?:iled|ilation)?|re-?compilado|recompilaci[oó]n|recompila[cç][aã]o|rekompilierung|ports?|ported|port\s+nativo|native\s+port|pc[- ]port|reconstruction|reimplementation|rewrite|launcher|setup|builder|build|candidate|releases?|project|runtime|workspace|reverse\s+engineering|reverse|recreation|source\s+port|re)`;

const LEAD = [
  new RegExp(String.raw`^(?:the\s+)?(?:(?:japanese|japan|japanese-exclusive|japan-only|exclusive|unreleased|us|usa|european|europe|eur|pal|ntsc(?:-[uj])?|original|${CON})\s+)*(?:version|edition|release|port)s?\s+of\s+`, 'i'),
  new RegExp(String.raw`^(?:the\s+)?(?:(?:${CON}|mobile|phone|j2me|\d{4})\s+)+(?:game|title)s?\s+`, 'i'),
  /^(?:native\s+)?pc-?port\s+von\s+/i,
  /^(?:port|porte|versi[oó]n|vers[aã]o|recompilaci[oó]n|recompila[cç][aã]o)\s+(?:nativ[oa]\s+)?(?:(?:para|a|pro)\s+(?:pc|windows)(?:\s+x64)?\s+)?(?:de|do|da|of)\s+/i,
  new RegExp(String.raw`^(?:${NOISE}\s+)*(?:(?:pc|windows(?:\s+x64)?|linux|c|go|rust|java)\s+)*(?:re-?comp(?:ilation)?|port|build)\s+of\s+`, 'i'),
  /^(?:runs?|play)(?:\s+the)?\s+/i,
  new RegExp(String.raw`^(?:${NOISE}\s+)+`, 'i'),
  new RegExp(String.raw`^(?:${CON_LEAD})\s+(?=\S)`, 'i'),
  /^['"‘“]+/,
  /^the\s+(?=\S)/,
  new RegExp(String.raw`^original\s+(?=${CON}\b)`, 'i'),
  /^(?:the\s+)?(?:japanese-exclusive|japan-only|unreleased)\s+/i,
];

const TAIL = [
  /\s+[—–|]\s*.*$/,
  /\s*\/\/.*$/,
  /\s+-\s+(?:an?|the)\s+.*$/i,
  /\s*,\s+(?:the|an?|remastered|recompiled|ported|rebuilt|now|built|with)\b.*$/i,
  /\s*\[[^\]]*\]?.*$/,
  /\s*\([^)]*$/,
  /\s+(?:into|to\s+(?:work|run|native|modern|windows|pc|linux)|with\s+(?:its|an?|the|widescreen|mouse|modern|online|native|hd|60)|built\s+(?:on|with|from)|using|via|from\s+(?:the|an?|your|its|xbox|ps\d|psx|n64)|for\s+(?:the|an?|pc|windows|linux|macos|modern|ps\d|xbox|steam)|on\s+(?:the|pc|windows|linux|psxrecomp)|that|which|powered\s+by|made\s+(?:with|by))\b.*$/i,
  new RegExp(String.raw`(?:[\s,:]+|\s+-\s+)(?:(?:the\s+)?(?:${NOISE}|${CON_TAIL}|x86[-_]64|x64|c\+\+|c|go|rust|java|jmonkeyengine|for|to|pc|of|the)\s+)*${KIND}(?:\s+(?:project|setup|releases?|candidate|work|for\s+(?:pc|windows|linux)))*\s*$`, 'i'),
  new RegExp(String.raw`\s+(?:${CON}\s+)+(?:game|title|version)s?$`, 'i'),
  new RegExp(String.raw`(?:[\s,:]+|\s+-\s+)(?:${NOISE}|${CON_TAIL})$`, 'i'),
  /\s+(?:statically|natively|fully|locally)$/i,
  /\s+nativ[oa]\s+(?:en|em|para|no|na)\b.*$/i,
  /\s+(?:rexglue|xenonrecomp|psxrecomp|snesrecomp|nesrecomp|n64recomp|gbarecomp|ps2recomp|ps3recomp|satrecomp)$/i,
  /\s+(?:java|go|rust|c\+\+|c#)$/i,
  /[\s,:]+(?:an?|the|to|for|of|on|from|with|and|by|in)$/i,
  /\s+v?\d+(?:\.\d+){1,3}$/,
  /\s*\([^)]*\)$/,
  /\s+-\s+(?:bring|very|an?|the|with|for|now|your)\b.*$/i,
  /\s+(?:as|running|barebone|in\s+english)$/i,
  /\s+arcade$/,
  /(?<!\b(?:[A-Z]|bros|vol|jr|st|dr|mr|vs|ver|inc|co))\.$/i,
  /['"’”]+$/,
];

const GENERIC = /^(?:sega|nintendo|sony|capcom|konami|namco|static|experimental|unofficial|native|early(?:\s+prototype)?|wip|pc|recomp|recompiled|port|custom|play|deprecated|archived|trilogy|collection|games?|console\s+games|titles?|native\s+ports?|launcher|project|setup|multiplatform|cross-platform|open[- ]source|how\s+to.*|(?:the\s+)?original\s+game(?:\s+program)?|\d+\s+in\s+1|[a-z]{1,3}\d{0,2}|[A-Z]{1,4}\d{1,2})$/i;

export function humanize(raw: string): string {
  if (/\s/.test(raw.trim())) return raw;
  return raw
    .replace(/[-_.]+/g, ' ')
    .replace(/([a-z])(?=[A-Z])/g, '$1 ')
    .replace(/([A-Z]+)(?=[A-Z][a-z])/g, '$1 ')
    .replace(/(\p{L}+)(?=\d)/gu, (m: string) => (m.length >= 4 && /[a-z]/.test(m) ? `${m} ` : m))
    .replace(/(\d)(?=[A-Z][a-z])/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanName(raw: string | null | undefined, fromRepo = false): string {
  let t = (raw ?? '').normalize('NFC');
  if (fromRepo) t = humanize(t);
  t = t.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();
  t = t.replace(new RegExp(String.raw`\s*\([^)]*\b(?:${CON}|19\d\d|20\d\d|usa|europe|japan|eu|us|jp|pal|ntsc|dmg|cgb|beta|wip|v?\d+(?:\.\d+)+)\b[^)]*\)`, 'gi'), ' ');
  t = t.replace(/\b(?:re-?comp(?:iled)?|recompilation)\b(?=\s+\S)/gi, ' ').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 8; i++) {
    const before = t;
    for (const re of LEAD) t = t.replace(re, '');
    for (const re of TAIL) t = t.replace(re, '');
    t = t.replace(/^[\s:,.–—-]+|[\s:,–—-]+$/g, '').trim();
    if (t === before) break;
  }
  if (fromRepo && t && t === t.toLowerCase()) t = t.replace(/(^|\s)(\p{L})/gu, (_m, s: string, c: string) => s + c.toUpperCase());
  return t;
}

export function looksLikeTitle(t: string): boolean {
  if (t.length < 2 || t.length > 70 || GENERIC.test(t)) return false;
  if (!/\p{L}{2}/u.test(t) || /^[a-z](?![A-Z])/.test(t) || /^(?:x86|x64)\b/i.test(t) || /^an?\s+(?:new|native|static|fan|faithful|small|simple|modern|very|unofficial|experimental|open|community|port|recomp|full|complete)\b/i.test(t) || /[a-z]\/[a-z]|_/.test(t)) return false;
  const ws = t.split(/\s+/);
  if (ws.length >= 3 && ws.slice(1).every(w => !/^[\p{Lu}\d]/u.test(w))) return false;
  if (/\b(?:of|the)\s+(?:first|second|third|original)\b|^an?\s+of\b/.test(t)) return false;
  if (/\?$|\b(?:game|games|title)$|^what\s+is\b|https?:|^video\b|^(?:this|that|my|our)\b|^(?:need|desktop|small|barebones|owned-input|simply|cosmic|beavis)$/i.test(t)) return false;
  if (t.split(/\s+/).length > 12 || new RegExp(String.raw`^(?:${CON})$`, 'i').test(t)) return false;
  if (/recomp|decomp|\b(?:fuck\w*|shit|xd{2,})\b/i.test(t) || /^(?=\S{13,}$)(?:.*[a-z][A-Z]){2}/.test(t)) return false;
  return !/\b(?:port(?:ed)?|native|windows|linux|launcher|setup|workspace|using|via|built|into|static|executable|program|reborn|locally|harness|vulkan|raylib|moved|engine|builds|clean-room|open[- ]source|multiplatform|feature-rich|work-in-progress)\b/i.test(t);
}

const ABBR = String.raw`(?<!\b(?:bros|mr|mrs|dr|vs|st|jr|sr|vol|no|ver|inc|co|ltd|lt|sgt|capt|prof|mt|ft))`;
const OF_KIND = String.raw`(?:(?:re-?comp(?:ilation|ile)?|recompila[cç][aã]o|recompilaci[oó]n|ports?|portage|portierung|version|edition|remaster|reimplementation|decompilation|reconstruction|rewrite|recreation|builds?)(?:\s+(?:nativ[ao]|est[aá]tica|native|static))*(?:\s+(?:para|a|pro)\s+(?:pc|windows)(?:\s+x64)?)?\s+(?:\([^)]*\)\s*)?(?:of|de|do|da|von)|engine\s+for)`;

export function descTitles(desc: string | null | undefined): string[] {
  if (!desc) return [];
  const s = desc.replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+/u, '').trim();
  const end = String.raw`(?=${ABBR}\.\s|[;?]|\s*[(—–]|,\s|\s+(?:for|into|via|using|with|built|from|that|made|powered|para|für)\s|\s+on\s+(?:pc|windows|linux|the|an?|modern|steam|psxrecomp)\b|\s+to\s+(?:pc|windows|linux|native|modern|run|work|c|x86|rust|go)\b|\s+as\s+(?:an?|native)\b|\s+by\s+(?:static|recomp|\w+ing)\b|$)`;
  const DISC = String.raw`(?:[A-Z]{4}[-_ ]?\d{5}|G[A-Z0-9]{2}[EPJ][0-9A-Z]{2})`;
  const TC = String.raw`[\p{Lu}\d][\p{L}\d'’:!.&×+/-]*`;
  const ofs = [
    new RegExp(String.raw`\b${OF_KIND}\s+(.+?)${end}`, 'gi'),
    new RegExp(String.raw`[Rr]e-?comp(?:ilation)?\s+for\s+(?=\p{Lu})(.+?)${end}`, 'gu'),
    new RegExp(String.raw`\bports?\s+for\s+(?!(?:the\s+)?(?:sega\s+)?${CON}\b)(?=[A-Z])(.+?)${end}`, 'gi'),
    new RegExp(String.raw`\bbuilds?\s+(?:your\s+own\s+copy\s+of\s+)?(.+?)\s+(?:from|into)\b`, 'gi'),
    new RegExp(String.raw`^(?:play|run)\s+(?:and\s+preserve\s+)?(.+?)\s+(?:natively|on|with|as)\b`, 'gi'),
  ];
  const heads = [
    new RegExp(String.raw`^(.{2,60}?)\s+(?:for|on)\s+(?:the\s+)?(?:${CON})\b`, 'i'),
    new RegExp(String.raw`^(.{2,60}?)\s+(?:on\s+your\s+pc|para\s+(?:pc|windows)|nativ[oa]\s+(?:en|em|para|no)\b)`, 'i'),
    new RegExp(String.raw`^(.{2,80}?)\s*[:—–]\s+(?:an?\s+)?(?:${NOISE}\s+)*(?:(?:pc|windows|linux)\s+)*(?:native\s+)?(?:${KIND})\b`, 'i'),
    new RegExp(String.raw`^(.{2,80}?)\s*(?:\([^)]*\)\s*)?(?:,\s*|\s+)(?:(?:statically|natively|fully)\s+)?(?:recompiled|remastered|reconstructed|decompiled|ported|rebuilt)\b`, 'i'),
    new RegExp(String.raw`^(.{2,80}?)\s*(?:\([^)]*\)\s*)?\s+(?:as\s+an?\s+native|natively\s+on|on\s+(?:pc|windows|linux)|running\s+natively)\b`, 'i'),
    new RegExp(String.raw`^(.{2,80}?)\s+(?:(?:${CON})\s+)*(?:static\s+)?(?:recomp(?:ilation)?|port|recreation|remaster)\b`, 'i'),
  ];
  const out: string[] = [];
  const add = (m: string | undefined) => {
    if (!m) return;
    const first = m.split(/\s+and\s+(?=(?:the\s+)?[A-Z0-9])(?![^(]*\))/)[0]!;
    const t = cleanName(first);
    if (looksLikeTitle(t) && !out.includes(t)) out.push(t);
  };
  for (const re of ofs) for (const m of s.matchAll(re)) add(m[1]);
  for (const m of s.matchAll(new RegExp(String.raw`\(\s*([^(),]{3,70}?)\s*,\s*(?:(?:19|20)\d\d\s*,\s*)?(?:${CON})\b[^)]*\)`, 'gi'))) add(m[1]);
  const paren = new RegExp(String.raw`\((?:${CON}|${DISC})\b`, 'gi');
  const tail = new RegExp(String.raw`((?:${TC}\s+(?:(?:of|the|and|no|de|in|to|a|an|vs\.?|&|ni|wa|ga)\s+)*){0,11}${TC})\s*$`, 'u');
  for (const m of s.matchAll(paren)) add(tail.exec(s.slice(0, m.index))?.[1]);
  for (const re of heads) add(re.exec(s)?.[1]);
  return out;
}

export const extractTitleFromDesc = (desc: string | null | undefined): string | null => descTitles(desc)[0] ?? null;

export const words = (t: string) => new Set(t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !['the', 'and', 'recomp', 'port', 'native'].includes(w)));

export function bestTitle(candidates: (string | null | undefined)[], _repoName?: string): string | null {
  return candidates.find((c): c is string => !!c && looksLikeTitle(c)) ?? null;
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI'];


export function nameVariants(t: string): { query: string; check: string }[] {
  const out: { query: string; check: string }[] = [{ query: t, check: t }];
  const add = (q: string, c = q) => { if (q.length >= 2 && !out.some(o => o.query === q)) out.push({ query: q, check: c }); };
  const n = /^(.*\S)\s+(\d{1,2})$/.exec(t);
  if (n && +n[2]! > 1 && +n[2]! < ROMAN.length) add(`${n[1]} ${ROMAN[+n[2]!]}`);
  const r = /^(.*\S)\s+([IVX]{2,5})$/.exec(t);
  if (r && ROMAN.indexOf(r[2]!) > 1) add(`${r[1]} ${ROMAN.indexOf(r[2]!)}`);
  add(t.replace(/([a-z]{2,})(?=\d)/gi, '$1 '));
  add(t.replace(/\s*\([^)]*\)/g, '').trim(), t);
  const first = t.split(/\s*,\s+|\s+and\s+/)[0]!;
  if (first !== t && first.split(/\s+/).length >= 2) add(first, first);
  const parts = t.split(/\s*[:–—]\s+/);
  if (parts.length > 1) { add(parts[0]!, t); add(parts.slice(1).join(' '), t); }
  return out;
}

export const titleKey = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, '');

export function dedupe<T extends { consola: string; nombre: string; estrellas: number; arte?: unknown }>(list: T[], taken = new Set<string>()): T[] {
  const best = new Map<string, T>();
  for (const e of list) {
    const k = `${e.consola}:${titleKey(e.nombre)}`;
    if (taken.has(k)) continue;
    const cur = best.get(k);
    if (!cur || e.estrellas > cur.estrellas || (e.estrellas === cur.estrellas && !!e.arte && !cur.arte)) best.set(k, e);
  }
  return [...best.values()];
}

export const IGDB_PLATFORM: Record<string, RegExp> = {
  nes: /^(?:nintendo entertainment system|family computer(?: disk system)?)$/i, snes: /^(?:super nintendo entertainment system|super famicom)$/i,
  n64: /^nintendo 64(?:dd)?$/i, gc: /gamecube/i, wii: /^wii$/i, wiiu: /^wii u$/i, switch: /^nintendo switch$/i, switch2: /^nintendo switch 2$/i,
  gb: /^game boy(?: colou?r| advance)?$/i, nds: /^nintendo dsi?$/i, '3ds': /3ds/i, virtualboy: /virtual boy/i,
  ps1: /^playstation$/i, ps2: /^playstation 2$/i, ps3: /^playstation 3$/i, ps4: /^playstation 4$/i, ps5: /^playstation 5$/i, psp: /^playstation portable$/i,
  xbox: /^xbox$/i, x360: /^xbox 360$/i, pc: /windows|dos|linux|mac|pc-98|pc-88/i,
  megadrive: /mega drive|genesis/i, segacd: /sega cd/i, '32x': /32x/i, saturn: /saturn/i, dreamcast: /dreamcast/i, sms: /master system/i,
  arcade: /arcade|neo ?geo|cps|naomi|atomiswave|chihiro|lindbergh/i, amiga: /amiga/i, cdi: /cd-i/i, atarist: /atari st/i, jaguar: /jaguar/i,
  c64: /commodore/i, msx: /msx/i, wonderswan: /wonderswan/i, mobile: /ios|android|mobile|j2me/i,
};

const STOP_WORDS = new Set(['the', 'and', 'of', 'a', 'an', 'in', 'to', 'for', 'no', 'de']);
const ROMAN_NUM: Record<string, string> = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10', xi: '11', xii: '12', xiii: '13', xiv: '14', xv: '15' };
const toks = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/×/g, 'x')
  .split(/[^a-z0-9]+/).filter(Boolean).map(w => ROMAN_NUM[w] ?? w);
const NUM = /^\d+$/;

export function titleMatches(candidate: string, official: string): boolean {
  if (titleKey(candidate) === titleKey(official)) return true;
  const a = toks(candidate), b = toks(official);
  const bset = new Set(b);
  if (a.some(w => NUM.test(w) && !/^(?:19|20)\d\d$/.test(w) && !bset.has(w))) return false;
  const big = (l: string[]) => l.filter(w => !STOP_WORDS.has(w) && !NUM.test(w));
  const A = big(a), B = big(b);
  if (!A.length || !B.length) return false;
  const covered = new Set<string>();
  let hits = 0;
  for (const w of A) {
    if (bset.has(w)) { hits++; covered.add(w); continue; }
    for (let i = 0; i + w.length <= B.length; i++) {
      const run = B.slice(i, i + w.length);
      if (w.length >= 2 && run.map(x => x[0]).join('') === w) { hits++; run.forEach(x => covered.add(x)); break; }
    }
  }
  for (const w of B) if (A.includes(w)) covered.add(w);
  if (hits / A.length < (A.length <= 3 ? 0.66 : 0.5)) return false;
  if ([...new Set(B)].filter(w => covered.has(w)).length / new Set(B).size >= 0.5) return true;
  const strip = (l: string[]) => (l[0] === 'the' ? l.slice(1) : l);
  const sa = strip(a), sb = strip(b);
  const prefix = sa.length >= 1 && sa.every((w, i) => sb[i] === w);
  const suffix = sa.length >= 1 && sa.every((w, i) => sb[sb.length - sa.length + i] === w);
  return prefix || suffix;
}

export interface IgdbLike { name?: string; platforms?: { name?: string }[]; aggregated_rating_count?: number }

export function pickIgdbGame<T extends IgdbLike>(title: string, platform: RegExp | null, games: T[]): T | null {
  const key = titleKey(title);
  const same = (g: T) => titleKey(g.name ?? '') === key;
  const on = (g: T) => !!platform && (g.platforms ?? []).some(p => platform.test(p.name ?? ''));
  let pool = platform ? games.filter(g => on(g) && titleMatches(title, g.name ?? '')) : [];
  if (!pool.length) pool = games.filter(g => same(g) && (!platform || on(g) || !g.platforms?.length));
  return [...pool].sort((x, y) => Number(same(y)) - Number(same(x)) || (y.aggregated_rating_count ?? 0) - (x.aggregated_rating_count ?? 0))[0] ?? null;
}
