import { describe, expect, it } from 'vitest';
import { switchHint, badAssetName, bestTitle, cleanName, consoleFromIgdb, dedupe, pickIgdbGame, titleMatches, IGDB_PLATFORM, descTitles, nameVariants, hasGameSignal, inferConsole, outOfScope, riskReason, spamDescriptions, switchOnlyOnIgdb, type RepoInfo } from '../scripts/catalogo-extra-filtros';

const repo = (full: string, description: string | null, extra: Partial<RepoInfo> = {}): RepoInfo =>
  ({ full_name: full, name: full.split('/')[1]!, description, topics: [], stargazers_count: 20, created_at: '2025-01-01T00:00:00Z', owner: { login: full.split('/')[0] }, ...extra });

const NOW = Date.parse('2026-12-07T00:00:00Z');

describe('catálogo extra: o que é golpe', () => {
  it('barra os "ports" de GTA 6, nomes aleatórios e trainers', () => {
    expect(riskReason(repo('Coralflachateau/GTA6-GTAVI-PC-PORT-quantum-kit-867c', 'Fork of KytyPS5 focused on running GTA 6 on PC.'), NOW)).toBe('golpe');
    expect(riskReason(repo('eazyleaks-cyber/Gta6-Xbox-Pc-Port', 'Xbox Series X & S High Level Emulator'), NOW)).toBe('golpe');
    expect(riskReason(repo('x/Some-Game-PC-Port-a1b2c3', 'PC port of some game', { stargazers_count: 3 }), NOW)).toBe('nome aleatório');
    expect(riskReason(repo('yehu-imei/Bloodborne-Trainer', 'Bloodborne trainer for the PC port'), NOW)).toBe('golpe');
  });

  it('segura repositório novo e sem estrelas até ele ter pelo menos duas semanas', () => {
    expect(riskReason(repo('a/novo-recomp', 'Static recompilation of X (PS2)', { created_at: '2026-12-01T00:00:00Z', stargazers_count: 2 }), NOW)).toBe('novo demais');
    expect(riskReason(repo('a/novo-recomp', 'Static recompilation of X (PS2)', { created_at: '2026-12-01T00:00:00Z', stargazers_count: 40 }), NOW)).toBeNull();
  });

  it('não confunde recurso do jogo com golpe', () => {
    expect(riskReason(repo('danfreitas97/turok-evolution-recomp', 'Turok: Evolution (original Xbox) recompiled into a native PC game. Launcher with widescreen and cheats.'), NOW)).toBeNull();
    expect(riskReason(repo('almost-drowned-rat/Grand-Theft-Auto-2-Recompiled', 'GTA 2 (PC, 2004 freeware) statically recompiled'), NOW)).toBeNull();
  });

  it('acha a mesma descrição espalhada por várias contas', () => {
    const d = 'Fork of KytyPS5 focused on running a big game on PC with a persistent shader cache';
    const spam = spamDescriptions([repo('a/x', d), repo('b/y', d), repo('c/z', d), repo('d/w', 'Static recompilation of something else entirely (PS1)')]);
    expect([...spam]).toEqual([d.toLowerCase()]);
  });

  it('recusa arquivos que não são um jogo para baixar', () => {
    expect(badAssetName('Game-Crack.zip')).toBe(true);
    expect(badAssetName('run.bat')).toBe(true);
    expect(badAssetName('ShadowOfRome-2.9.5-windows.zip')).toBe(false);
  });
});

describe('catálogo extra: o que fica de fora', () => {
  it('reconhece jogo de Switch, mesmo sem a palavra Switch na descrição', () => {
    expect(switchHint(repo('Nycolazs/ProjectDodo', 'Project Dodo (formerly ACNHRecomp): a fan-made native port of Animal Crossing: New Horizons'))).toBe('switch');
    expect(switchHint(repo('jmars125/xc3-recomp', 'Static recompilation of Xenoblade Chronicles 3 to PC'))).toBe('switch');
    expect(switchHint(repo('sumeriangod/mpsrecomp', 'Native Windows port of Mario Party Superstars (v1.0.0) by static recompilation'))).toBe('switch');
    expect(switchHint(repo('a/b', 'Native port of a Nintendo Switch 2 game'))).toBe('switch2');
    expect(outOfScope(repo('Nycolazs/ProjectDodo', 'Project Dodo: a fan-made native port of Animal Crossing: New Horizons'))).toBeNull();
    expect(switchOnlyOnIgdb([{ name: 'Nintendo Switch' }, { name: 'Nintendo Switch 2' }])).toBe(true);
    expect(switchOnlyOnIgdb([{ name: 'Nintendo Switch' }, { name: 'PC (Microsoft Windows)' }])).toBe(false);
  });

  it('PS5 desbloqueado, portáteis, realidade virtual e só Android', () => {
    expect(outOfScope(repo('a/b', 'Luigi\'s Mansion (GameCube) as native PS5 homebrew, at 4K/60'))).toBe('fora do pc');
    expect(outOfScope(repo('a/b', 'N64 games for the Miyoo Mini, built from the decomp projects.'))).toBe('fora do pc');
    expect(outOfScope(repo('a/b', "A game's static recompilation, ported to the jailbroken PS5. Built on your own PC"))).toBe('fora do pc');
    expect(outOfScope(repo('a/b', 'Unofficial VR port of the Jak and Daxter trilogy (PS2), standalone on Meta Quest'))).toBe('fora do pc');
    expect(outOfScope(repo('a/b', 'Native Android ARM64 static recompilation of Nitro Kart 2.'))).toBe('fora do pc');
    expect(outOfScope(repo('a/b', 'GTA 2 statically recompiled for Linux, Windows and Android'))).toBeNull();
  });

  it('ferramentas, lançadores, traduções e programas que não são jogos', () => {
    expect(outOfScope(repo('sp00nznet/ps3recomp', 'Static recompilation runtime libraries for PlayStation 3 titles.'))).toBe('ferramenta');
    expect(outOfScope(repo('x/RecompHub', 'Launcher em português para jogos de console recompilados'))).toBe('ferramenta');
    expect(outOfScope(repo('x/nexo', 'Os recomps, ports e emuladores da comunidade num lugar só'))).toBe('ferramenta');
    expect(outOfScope(repo('dhverso/star-ocean-5-ps4-ptbr', 'Tradução PT-BR de fã do Star Ocean (recompilação PS4RT no PC)'))).toBe('ferramenta');
    expect(outOfScope(repo('tporadowski/redis', 'Native port of Redis for Windows.'))).toBe('não é jogo');
    expect(outOfScope(repo('sp00nznet/win95', "Windows 95's own userland, statically recompiled with pcrecomp"))).toBe('não é jogo');
  });

  it('jogo com tradução, mod manager embutido ou coletânea num lançador continua', () => {
    expect(outOfScope(repo('w1284603830/WebBug2', 'Spider-Man 2 (Xbox) native Windows port with a Simplified Chinese translation.'))).toBeNull();
    expect(outOfScope(repo('Mabec-games/Tekken-3-for-Linux', 'Tekken 3 for Linux - Native x86_64 Static Recompilation with Built-In Mod Manager'))).toBeNull();
    expect(outOfScope(repo('TekRantGaming/trials', 'Trials HD, Trials Evolution and Trials Fusion on PC, recompiled from the Xbox 360 games, in one launcher'))).toBeNull();
    expect(outOfScope(repo('LinkFarore/PH-PC-Recomp', 'A native PC port of Phantom Hourglass (DS) with keyboard and mouse'))).toBeNull();
  });
});

describe('catálogo extra: em qualquer língua', () => {
  it('reconhece recomp e port em chinês, japonês, russo, português e espanhol', () => {
    for (const d of ['仙剑奇侠传1 土星版 SH-2 静态重编译移植', 'リズム天国（GBA）逆コンパイルのPC移植', 'Статическая рекомпиляция Чикаго 1932',
      'Port nativo para Windows do Banjo-Tooie XBLA', 'Port nativo a Windows x64 de God of War: Ascension']) expect(hasGameSignal(repo('a/b', d))).toBe(true);
  });

  it('descobre o console pelo nome em outras línguas e pelo código do disco', () => {
    expect(inferConsole(repo('yifengling0/pal-saturn-recomp', '仙剑奇侠传1 土星版 SH-2 静态重编译移植'))).toBe('saturn');
    expect(inferConsole(repo('wwesun2000/PN03-WinPort', 'Native Windows x64 static recompilation port of P.N.03 (GPNE08): Vulkan'))).toBe('gc');
    expect(inferConsole(repo('a/bleach', 'A static recompilation of Bleach: Soul Resurrección (PS3, BLUS30769) for Windows.'))).toBe('ps3');
    expect(inferConsole(repo('a/tf3', 'Static recompilation of Yu-Gi-Oh! GX Tag Force 3 (ULES-01183)'))).toBe('psp');
    expect(inferConsole(repo('a/kula', 'Static recompilation of Kula World (PAL, SCES-01000) to native Linux'))).toBe('ps1');
    expect(inferConsole(repo('a/dc', 'Dark Cloud (NTSC-U, SCUS-97111) static recompilation'))).toBe('ps2');
    expect(inferConsole(repo('a/jc2', 'Jade Cocoon 2 (NTSC-U, SLUS-20309): a native PC port'))).toBe('ps2');
    expect(inferConsole(repo('w1284603830/WebBug2', 'Spider-Man 2 (Xbox) native Windows port'))).toBe('xbox');
    expect(inferConsole(repo('a/pulse', 'Pulseman (Mega Drive, 1994, Game Freak) rodando nativo no Windows'))).toBe('megadrive');
    expect(inferConsole(repo('a/dos', 'Port nativo dos jogos clássicos'))).toBeNull();
    expect(inferConsole(repo('sp00nznet/ut99-recomp', 'Static recompilation of Unreal Tournament to native C on pcrecomp'))).toBe('pc');
  });

  it('sem pista no texto, usa as plataformas do IGDB', () => {
    expect(consoleFromIgdb([{ name: 'PlayStation' }], 'Syphon Filter 3 recomp')).toBe('ps1');
    expect(consoleFromIgdb([{ name: 'PC (Microsoft Windows)' }, { name: 'Xbox 360' }], 'FIFA 10 recomp')).toBe('x360');
    expect(consoleFromIgdb([{ name: 'PC (Microsoft Windows)' }, { name: 'PlayStation' }], 'Crazy Taxi (PC, 2002) recompiled')).toBe('pc');
    expect(consoleFromIgdb([{ name: 'Nintendo Switch' }, { name: 'iOS' }], 'x')).toBe('switch');
  });
});

describe('catálogo extra: nome do jogo', () => {
  it('tira recomp, port, console e frases da descrição', () => {
    expect(cleanName("Disney's Aladdin (SNES")).toBe("Disney's Aladdin");
    expect(cleanName('Stunt Race FX — Static')).toBe('Stunt Race FX');
    expect(cleanName('Hagane: The Final Conflict — SNESRecomp Native Port')).toBe('Hagane: The Final Conflict');
    expect(cleanName('Battle Hunter, Recompiled')).toBe('Battle Hunter');
    expect(cleanName('Torneko: The Last Hope - native recompilation')).toBe('Torneko: The Last Hope');
    expect(cleanName('Armored Core: Project Phantasma PSX Recomp')).toBe('Armored Core: Project Phantasma');
    expect(cleanName('the Japanese version of Super Mario All-Stars')).toBe('Super Mario All-Stars');
    expect(cleanName('Native PC-Port von Micro Maniacs')).toBe('Micro Maniacs');
    expect(cleanName('Port nativo para PC de The Grim Adventures of Billy & Mandy')).toBe('The Grim Adventures of Billy & Mandy');
    expect(cleanName('⚡ It\'s Morphin Time!')).toBe("It's Morphin Time!");
    expect(cleanName('Jurassic Park: Operation Genesis — Static Recompilation')).toBe('Jurassic Park: Operation Genesis');
  });

  it('separa nome de repositório grudado', () => {
    expect(cleanName('SuperMarioWorld2YoshisIslandRecomp', true)).toBe('Super Mario World 2 Yoshis Island');
    expect(cleanName('ToyStory2Recomp', true)).toBe('Toy Story 2');
    expect(cleanName('legend-of-legaia-re', true)).toBe('Legend Of Legaia');
    expect(cleanName('Blackthorne-SNES-Recomp', true)).toBe('Blackthorne');
  });

  it('acha o jogo no meio da descrição', () => {
    expect(descTitles("Static recompilation of the SNES game Magical Pop'n into a native Windows game, built from your own ROM")[0]).toBe("Magical Pop'n");
    expect(descTitles('Midnight Club Street Racing PS2 Recomp built using ps2-native-recomp')[0]).toBe('Midnight Club Street Racing');
    expect(descTitles('Native PC port of Super Smash Bros. Brawl (static recompilation)')[0]).toBe('Super Smash Bros. Brawl');
    expect(descTitles('Recompilación nativa de Mario Bros. (1983) para Windows mediante NESRecomp.')[0]).toBe('Mario Bros.');
    expect(descTitles('WhiteRecomp: builds FINAL FANTASY XIII from your Steam copy')[0]).toBe('FINAL FANTASY XIII');
  });

  it('recusa frase solta e não inventa nome a partir do repositório', () => {
    expect(bestTitle(['Multiplatform', 'Silent Hill 1'])).toBe('Silent Hill 1');
    expect(bestTitle(['Experimental PS2-to-Windows'])).toBeNull();
    expect(bestTitle(['A complete and playable'])).toBeNull();
    expect(bestTitle([])).toBeNull();
  });

  it('junta o mesmo jogo de repositórios diferentes e o que já está no Recompendium', () => {
    const e = (nombre: string, estrellas: number, consola = 'ps1') => ({ nombre, estrellas, consola });
    expect(dedupe([e('Team Buddies', 3), e('Team Buddies', 9), e('Metal Slug X', 1, 'other')], new Set(['other:metalslugx'])))
      .toEqual([e('Team Buddies', 9)]);
  });
});

describe('catálogo extra: o que não é um jogo para PC', () => {
  it('port feito para console, navegador ou portátil', () => {
    expect(outOfScope(repo('jajdp/dkc1-xbox', 'Run the DKC1Recomp static recompilation of Donkey Kong Country on an Xbox Series in Developer Mode'))).toBe('fora do pc');
    expect(outOfScope(repo('a/b', 'Need for Speed: Underground (Xbox), statically recompiled for PS5.'))).toBe('fora do pc');
    expect(outOfScope(repo('cmyksoda/Bird-and-Beans-GX', 'Native Wii port of Bird & Beans / Pyoro (DSiWare)'))).toBe('fora do pc');
    expect(outOfScope(repo('lamb2k/re4dc', 'Work-in-progress Resident Evil 4 port for Sega Dreamcast'))).toBe('fora do pc');
    expect(outOfScope(repo('itzzace/gta4-web', 'GTA IV (Xbox 360) in the browser: recompiled to WebAssembly'))).toBe('fora do pc');
    expect(outOfScope(repo('a/sfiii-native', 'Shining Force III Recomp: experimental native PC port for Sega Saturn Scenarios 1-3'))).toBeNull();
    expect(outOfScope(repo('a/everybodys-golf-ps4-pc-port', "Everybody's Golf PS4 port for Windows PC, playable"))).toBeNull();
  });

  it('ferramentas, conversores genéricos e mods de outro recomp', () => {
    expect(outOfScope(repo('N64Recomp/N64Recomp', 'Tool to statically recompile N64 games into native executables'))).toBe('ferramenta');
    expect(outOfScope(repo('plaught-armor/ps-recomp', 'Play PS1 and PS2 discs as native programs or in a browser tab'))).toBe('ferramenta');
    expect(outOfScope(repo('Bloxybeans/SNES-Recompiler-Project', 'i do not have the mental capacity to fix this'))).toBe('ferramenta');
    expect(outOfScope(repo('jajdp/sfex2p-es', 'Spanish menus for Street Fighter EX2 Plus on PSXRecomp'))).toBe('mod');
    expect(outOfScope(repo('MadeinTaly/gen1recomp-groovy-palette-frames', 'Thirty more COLORS palettes for Gen1Recomp'))).toBe('mod');
    expect(outOfScope(repo('a/Shadow-Hearts-Nocturne', 'Native PS1/PS2 static recompilation. Runs from your legally owned disc.iso backups.'))).toBeNull();
    expect(outOfScope(repo('a/JSRF-PAL-Recomp', 'Unofficial native Windows port of Jet Set Radio Future (Xbox) — XDK 4134 support for Xbox XBE Recomp.'))).toBeNull();
    expect(riskReason(repo('bloodbornepcport/BloodBorne-PC', 'BloodBorne PC port runs native CUSA03173 x86-64 code'), NOW)).toBe('golpe');
  });

  it('console certo: o que aparece primeiro na descrição, sem confundir Genesis nem XBLA', () => {
    expect(inferConsole(repo('SlickAmogus/sh1pc', 'Port based on PSX decompilation of Silent Hill 1', { topics: ['n64'] }))).toBe('ps1');
    expect(inferConsole(repo('cpressland/jpog-recomp', 'Jurassic Park: Operation Genesis Recomp'))).toBeNull();
    expect(inferConsole(repo('a/b', 'The Fancy Pants Adventures (Xbox Live Arcade) recompiled'))).toBe('x360');
    expect(inferConsole(repo('a/b', 'The original Xbox 360 version of Lollipop Chainsaw, recompiled'))).toBe('x360');
    expect(inferConsole(repo('alexbeavs-ps1-ports/diablo-recomp', 'Diablo static recompilation setup project'))).toBe('ps1');
  });

  it('pelo IGDB, fica com a plataforma do lançamento original', () => {
    const y = (n: number) => Date.UTC(n, 5, 1) / 1000;
    expect(consoleFromIgdb([{ name: 'PlayStation 3' }, { name: 'PlayStation' }], 'Spyro', [{ date: y(2009), platform: { name: 'PlayStation 3' } }, { date: y(1998), platform: { name: 'PlayStation' } }])).toBe('ps1');
    expect(consoleFromIgdb([{ name: 'PlayStation 3' }, { name: 'PlayStation' }], 'Spyro')).toBe('ps1');
    expect(consoleFromIgdb([], 'Doom', [{ date: y(1993), platform: { name: 'PC (Microsoft Windows)' } }, { date: y(1994), platform: { name: 'Sega 32X' } }])).toBe('pc');
  });
});

describe('catálogo extra: nome confiável', () => {
  it('acha o jogo antes do console entre parênteses, em "recomp for" e em "builds of"', () => {
    expect(descTitles('DoDonPachi DaiOuJou (PS2): Byte-Matching Decompilation & PC Port')[0]).toBe('DoDonPachi DaiOuJou');
    expect(descTitles('Monster Hunter Portable 2nd G (ULJM-05500) native Windows port by static recompilation')[0]).toBe('Monster Hunter Portable 2nd G');
    expect(descTitles('An unofficial Windows / Linux Recomp for Wacky Races Starring: Dastardly & Muttley built on stuff')[0]).toBe('Wacky Races Starring: Dastardly & Muttley');
    expect(descTitles('Ready-to-play builds of the Harvest Moon: Back to Nature native port for Windows x64')[0]).toBe('Harvest Moon: Back to Nature');
    expect(descTitles('TvC Stars: port nativo para PC de Tatsunoko vs. Capcom (Wii) por recompilación')[0]).toBe('Tatsunoko vs. Capcom');
    expect(descTitles('Native Java version of the Amiga game Nibby Nibble (1993), rewritten')[0]).toBe('Nibby Nibble');
    expect(descTitles('A recompilation of an Xbox 360 game')).toEqual([]);
  });

  it('recusa frase que não é nome', () => {
    expect(bestTitle(['A complete and playable', 'Ready-to-play builds of the Harvest Moon', 'Android game'])).toBeNull();
  });

  it('variações para o IGDB e conferência do nome oficial', () => {
    expect(nameVariants('Final Fantasy 7').map(v => v.query)).toContain('Final Fantasy VII');
    expect(nameVariants('Nba2k7').map(v => v.query)).toContain('Nba 2k7');
    expect(nameVariants('Eternal Darkness: Bound Souls')).toContainEqual({ query: 'Eternal Darkness', check: 'Eternal Darkness: Bound Souls' });
    expect(titleMatches('Deep Sea', "SeaWorld Adventure Park: Shamu's Deep Sea Adventures")).toBe(false);
    expect(titleMatches('LOTR: Return of the King', 'The Lord of the Rings: The Return of the King')).toBe(true);
  });

  it('ferramentas, servidores, conversores e emuladores ficam de fora', () => {
    expect(outOfScope(repo('otavix010/otx-motor-ps2', 'Motor de recompilação de PS2 dos ports de PC'))).toBe('ferramenta');
    expect(outOfScope(repo('emerdg/Recomp-Buoy', 'A complete and interactive script that does everything to recompile any PS1 game'))).toBe('ferramenta');
    expect(outOfScope(repo('a/dracula-x-pc', 'Emulador dedicado de Akumajou Dracula X (Sega Saturn) para Linux'))).toBe('ferramenta');
    expect(outOfScope(repo('a/nfsmw-save-converter', 'Experimental NFS Most Wanted Xbox 360 save converter'))).toBe('não é jogo');
    expect(outOfScope(repo('a/b', 'Static Windows recomp of Beautiful Katamari (Xbox 360). Screen has common emulator glitches fixed'))).toBeNull();
    expect(outOfScope(repo('a/LagoonSNESRecomp', 'Lagoon Companion: native SNES port for Windows. Bring your own games.'))).toBeNull();
    expect(outOfScope(repo('a/1vs100', '1 vs 100 Xbox 360 game, ported to PC (windows, linux, mac) and xbox one/series in dev mode'))).toBeNull();
    expect(riskReason(repo('a/forza', 'Forza Horizon 5 Hack 2026 Mexico Garage Toolkit'), NOW)).toBe('golpe');
  });
});

describe('catálogo extra: o que a varredura achou', () => {
  it('Switch entre parênteses, por ferramenta de Switch e no nome com sublinhado; port feito para o Switch fica fora', () => {
    expect(inferConsole(repo('ACGNnsj/hayarigami-recomp', 'Hayarigami 1-2-3 (Switch) native PC port - xc2-recomp fork'))).toBe('switch');
    expect(switchHint(repo('dimchang/TOTK_RECOMP_LAUCHER', null))).toBe('switch');
    expect(outOfScope(repo('slicey64/rehatched-nx', 'Switch port of the PC static recompilation of the Angry Birds Trilogy'))).toBe('fora do pc');
    expect(outOfScope(repo('a/b', 'Hayarigami 1-2-3 (Switch) native PC port'))).toBeNull();
  });

  it('"recompress", "recompose" e similares não contam como recomp', () => {
    expect(hasGameSignal(repo('koturn/RecompressPng', 'Recompressing PNG files in directory'))).toBe(false);
    expect(hasGameSignal(repo('x/static-recompose', 'Download page'))).toBe(false);
    expect(hasGameSignal(repo('x/kart-recomp', 'Kart World, static recomp'))).toBe(true);
  });

  it('mods de outro recomp pelo nome, minerador e portáteis só Linux ARM', () => {
    expect(outOfScope(repo('Link4Electronics/BanjoRecomp-AppImage', 'Unofficial AppImage of Banjo: Recompiled'))).toBe('mod');
    expect(outOfScope(repo('RadekHM/xp_multiplier_gen1recomp', 'OPTIONS EXP multiplier'))).toBe('mod');
    expect(outOfScope(repo('Whuynhh/VeriblockMinerSMOS', 'Veriblock Miner recompiled into zip format for SMOS'))).toBe('não é jogo');
    expect(outOfScope(repo('EapRules/icerage-native-arm', 'Ice Rage running natively on Linux ARM handhelds'))).toBe('fora do pc');
    expect(outOfScope(repo('a/ultima-v-native', 'A native C++ port of Ultima V for Windows and LilyGO T-Deck Plus'))).toBeNull();
  });
});

describe('catálogo extra: conferência com o IGDB', () => {
  it('aceita sigla, subtítulo, nome mais longo e numeral romano; recusa jogo vizinho', () => {
    for (const [a, b] of [['GTA V', 'Grand Theft Auto V'], ['NFS High Stakes', 'Need for Speed: High Stakes'], ['Pokémon Yellow', 'Pokémon Yellow Version: Special Pikachu Edition'],
      ['Civilization', "Sid Meier's Civilization"], ['Alundra 2', 'Alundra 2: A New Legend Begins'], ['Final Fantasy 7', 'Final Fantasy VII'], ['Kamaitachi no Yoru ×3', 'Kamaitachi no Yoru x3']])
      expect(titleMatches(a!, b!)).toBe(true);
    for (const [a, b] of [['Persona 2', 'Persona 3'], ['Mega Man 8', 'Mega Man X8'], ['Spyro Trilogy', 'Spyro the Dragon'], ['Xenosaga trilogy', 'Xenosaga Episode I: Der Wille zur Macht']])
      expect(titleMatches(a!, b!)).toBe(false);
  });

  it('prefere o jogo da plataforma certa, inclusive Game Boy Advance e 3DS', () => {
    const games = [{ name: 'Golden Sun', platforms: [{ name: 'Game Boy Advance' }] }, { name: 'Golden Sun: Dark Dawn', platforms: [{ name: 'Nintendo DS' }] }];
    expect(pickIgdbGame('Golden Sun: The Broken Seal', IGDB_PLATFORM.gb!, games)?.name).toBe('Golden Sun');
    expect(pickIgdbGame('A Link Between Worlds', IGDB_PLATFORM['3ds']!, [{ name: 'The Legend of Zelda: A Link Between Worlds', platforms: [{ name: 'Nintendo 3DS' }] }])?.name).toBe('The Legend of Zelda: A Link Between Worlds');
    expect(pickIgdbGame('SpeedBreaker', IGDB_PLATFORM.x360!, [{ name: 'SpeedBreaker', platforms: [{ name: 'PC (Microsoft Windows)' }] }])).toBeNull();
    expect(descTitles('SpeedBreaker (NFS Most Wanted 2005, Xbox 360 recomp) for Linux: one AppImage')).toContain('NFS Most Wanted 2005');
    expect(titleMatches('NFS Most Wanted 2005', 'Need for Speed: Most Wanted')).toBe(true);
    expect(pickIgdbGame('Deep Sea', IGDB_PLATFORM.gc!, [{ name: "SeaWorld Adventure Park: Shamu's Deep Sea Adventures", platforms: [{ name: 'Nintendo GameCube' }] }])).toBeNull();
  });

  it('mod que mistura jogos e menu de sistema ficam de fora', () => {
    expect(outOfScope(repo('9je/hollow-knight-melee', "Play Hollow Knight as Super Smash Bros. Melee characters, running Melee's own recompiled code"))).toBe('mod');
    expect(outOfScope(repo('mstan/CDiMenuRecomp', 'CD-i Menu Recomp standalone system-menu consumer'))).toBe('não é jogo');
    expect(bestTitle(['A of the first PS1 Mary-Kate'])).toBeNull();
  });
});
