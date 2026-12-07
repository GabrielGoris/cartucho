import { describe, expect, it } from 'vitest';
import { badAssetName, consoleFromIgdb, hasGameSignal, inferConsole, outOfScope, riskReason, spamDescriptions, switchOnlyOnIgdb, type RepoInfo } from '../scripts/catalogo-extra-filtros';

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
  it('Switch, mesmo sem a palavra Switch na descrição', () => {
    expect(outOfScope(repo('Nycolazs/ProjectDodo', 'Project Dodo (formerly ACNHRecomp): a fan-made native port of Animal Crossing: New Horizons'))).toBe('switch');
    expect(outOfScope(repo('jmars125/xc3-recomp', 'Static recompilation of Xenoblade Chronicles 3 to PC'))).toBe('switch');
    expect(outOfScope(repo('sumeriangod/mpsrecomp', 'Native Windows port of Mario Party Superstars (v1.0.0) by static recompilation'))).toBe('switch');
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
    expect(inferConsole(repo('w1284603830/WebBug2', 'Spider-Man 2 (Xbox) native Windows port'))).toBe('xbox');
    expect(inferConsole(repo('a/pulse', 'Pulseman (Mega Drive, 1994, Game Freak) rodando nativo no Windows'))).toBe('megadrive');
    expect(inferConsole(repo('a/dos', 'Port nativo dos jogos clássicos'))).toBeNull();
    expect(inferConsole(repo('sp00nznet/ut99-recomp', 'Static recompilation of Unreal Tournament to native C on pcrecomp'))).toBe('pc');
  });

  it('sem pista no texto, usa as plataformas do IGDB', () => {
    expect(consoleFromIgdb([{ name: 'PlayStation' }], 'Syphon Filter 3 recomp')).toBe('ps1');
    expect(consoleFromIgdb([{ name: 'PC (Microsoft Windows)' }, { name: 'Xbox 360' }], 'FIFA 10 recomp')).toBe('x360');
    expect(consoleFromIgdb([{ name: 'PC (Microsoft Windows)' }, { name: 'PlayStation' }], 'Crazy Taxi (PC, 2002) recompiled')).toBe('pc');
    expect(consoleFromIgdb([{ name: 'Nintendo Switch' }, { name: 'iOS' }], 'x')).toBeNull();
  });
});
