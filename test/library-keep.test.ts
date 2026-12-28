import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const tmp = () => mkdtempSync(join(tmpdir(), 'cartucho-'));
const gameDir = (files: Record<string, string>) => {
  const d = tmp();
  for (const [f, v] of Object.entries(files)) { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), v); }
  return d;
};

describe('biblioteca guarda jogos desinstalados', async () => {
  const { openDb } = await import('../src/main/db');
  const { AchievementService, matchKeys, tidyFolderName } = await import('../src/main/achievements/service');
  afterEach(() => vi.unstubAllGlobals());

  const history = (db: ReturnType<typeof openDb>, id: string) => {
    db.prepare('INSERT INTO play_session (game_id, started_at, ended_at) VALUES (?, 1000, 3601000)').run(id);
    db.prepare('INSERT INTO achievement_unlock (game_id, ach_id, unlocked_at, seen_at) VALUES (?, 7, 5, 5)').run(id);
  };

  it('reconhece pelo appid, id da GOG e nome do .exe (não pelos genéricos)', () => {
    const d = gameDir({ 'steam_settings/steam_appid.txt': '4231820', 'goggame-1207.info': '{"gameId":"1207"}' });
    expect(matchKeys(d, join(d, 'Castlevania.exe'))).toEqual(expect.arrayContaining(['steam:4231820', 'exe:castlevania.exe']));
    expect(matchKeys(tmp(), 'C:\\x\\UnityCrashHandler64.exe')).toEqual([]);
    expect(matchKeys(tmp(), '/x/Game.exe')).toEqual([]);
  });

  it('desinstalar mantém tempo e conquistas; reinstalar em outra pasta volta para a mesma entrada', async () => {
    const db = openDb(':memory:'), svc = new AchievementService(db, tmp());
    const d1 = gameDir({ 'Batman.exe': 'x' });
    const g = await svc.addGame(d1, { exe: join(d1, 'Batman.exe') });
    history(db, g.id);
    svc.rememberKeys(g.id);
    rmSync(d1, { recursive: true });
    svc.markUninstalled(g.id);
    expect(svc.listGames()).toHaveLength(1);
    expect(svc.getGame(g.id)).toMatchObject({ missing: true, uninstalled: true, playMs: 3_600_000 });

    const d2 = gameDir({ 'Batman.exe': 'x' });
    const back = await svc.addGame(d2);
    expect(back.id).toBe(g.id);
    expect(back).toMatchObject({ missing: false, uninstalled: false, installDir: d2, playMs: 3_600_000 });
    expect(db.prepare('SELECT COUNT(*) n FROM achievement_unlock WHERE game_id = ?').get(g.id)).toEqual({ n: 1 });
  });

  it('jogo da Steam entra com o nome do jogo, não "Steam"', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const lib = tmp(), dir = join(lib, 'steamapps', 'common', 'Moonlighter 2 The Endless Vault');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'Moonlighter2.exe'), 'x');
    writeFileSync(join(lib, 'steamapps', 'appmanifest_2350790.acf'), '"AppState"\n{\n\t"appid"\t\t"2350790"\n\t"name"\t\t"Moonlighter 2: The Endless Vault"\n\t"installdir"\t\t"Moonlighter 2 The Endless Vault"\n}\n');
    const db = openDb(':memory:'), svc = new AchievementService(db, tmp());
    const g = await svc.addGame(dir);
    expect(g).toMatchObject({ title: 'Moonlighter 2: The Endless Vault', adapter: 'steam' });
    db.prepare("UPDATE installed_game SET title = 'Steam' WHERE id = ?").run(g.id);
    await svc.start();
    expect(svc.getGame(g.id).title).toBe('Moonlighter 2: The Endless Vault');
    svc.patchGame(g.id, { title: 'Moonlighter 2' });
    await svc.start();
    expect(svc.getGame(g.id).title).toBe('Moonlighter 2');
  });

  it('nome do jogo sem número de versão, e pelo nome do jogo Unity quando tem', async () => {
    expect(['ON THY KNEES 1.2', 'Game v1.0.3', 'Cool_Game-v2', 'Thing (1.4b)', 'Demo build 1234', 'Half-Life 2', 'SimCity 2000', '1.2'].map(tidyFolderName))
      .toEqual(['ON THY KNEES', 'Game', 'Cool_Game', 'Thing', 'Demo', 'Half-Life 2', 'SimCity 2000', '1.2']);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const root = tmp(), dir = join(root, 'ON THY KNEES 1.2');
    mkdirSync(join(dir, 'ON THY KNEES', 'ON THY KNEES_Data'), { recursive: true });
    writeFileSync(join(dir, 'ON THY KNEES', 'ON THY KNEES.exe'), 'x');
    writeFileSync(join(dir, 'ON THY KNEES', 'ON THY KNEES_Data', 'app.info'), 'DanMcGrath\nON THY KNEES');
    const db = openDb(':memory:'), svc = new AchievementService(db, tmp());
    expect((await svc.addGame(dir)).title).toBe('ON THY KNEES');
    const named = join(root, 'Pequeno Jogo v0.9');
    mkdirSync(named); writeFileSync(join(named, 'Game.exe'), 'x');
    expect((await svc.addGame(named)).title).toBe('Pequeno Jogo');
  });

  it('tirar da biblioteca e pôr de volta com a pasta renomeada atualiza o nome automático, não o escolhido', async () => {
    const db = openDb(':memory:'), svc = new AchievementService(db, tmp());
    const renamed: string[][] = [];
    svc.events.on('renamed', (_id, from, to) => renamed.push([from, to]));
    const root = tmp(), d1 = join(root, 'Jogo Legal 1.2');
    mkdirSync(d1); writeFileSync(join(d1, 'JogoLegal.exe'), 'x');
    const g = await svc.addGame(d1);
    db.prepare("UPDATE installed_game SET title = 'Jogo Legal 1.2' WHERE id = ?").run(g.id);
    svc.rememberKeys(g.id); svc.hideGame(g.id);
    rmSync(d1, { recursive: true });
    const d2 = join(root, 'Jogo Legal');
    mkdirSync(d2); writeFileSync(join(d2, 'JogoLegal.exe'), 'x');
    const back = await svc.addGame(d2);
    expect(back).toMatchObject({ id: g.id, title: 'Jogo Legal' });
    expect(renamed).toEqual([['Jogo Legal 1.2', 'Jogo Legal']]);
    svc.patchGame(g.id, { title: 'Meu Jogo' });
    svc.hideGame(g.id);
    expect((await svc.addGame(d2)).title).toBe('Meu Jogo');
  });

  it('crack reinstalado (mesmo appid, outro .exe) também é reconhecido', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const db = openDb(':memory:'), svc = new AchievementService(db, tmp());
    const d1 = gameDir({ 'steam_appid.txt': '2350790', 'Moonlighter2.exe': 'x' });
    const g = await svc.addGame(d1);
    svc.rememberKeys(g.id);
    rmSync(d1, { recursive: true });
    svc.markUninstalled(g.id);
    const d2 = gameDir({ 'steam_settings/steam_appid.txt': '2350790', 'bin/M2-Win64-Shipping.exe': 'x' });
    expect((await svc.addGame(d2)).id).toBe(g.id);
  });

  it('desinstalado pelo Cartucho com saves na pasta conta como não instalado; reinstalar na mesma pasta reaproveita', async () => {
    const db = openDb(':memory:'), svc = new AchievementService(db, tmp());
    db.prepare("INSERT INTO catalog_game (id, title, repo, console, platform_name, status, first_seen_at, updated_at) VALUES ('recomps/z', 'Z', 'a/z', 'n64', 'N64', 'playable', 0, 0)").run();
    const d = gameDir({ 'Z.exe': 'x', 'saves/slot1.sav': 's' });
    const g = await svc.addGame(d, { catalogId: 'recomps/z', exe: join(d, 'Z.exe'), managed: true });
    history(db, g.id);
    rmSync(join(d, 'Z.exe'));
    svc.markUninstalled(g.id);
    expect(svc.getGame(g.id)).toMatchObject({ missing: true, uninstalled: true });
    writeFileSync(join(d, 'Z.exe'), 'x');
    const back = await svc.addGame(d, { catalogId: 'recomps/z', exe: join(d, 'Z.exe'), managed: true });
    expect(back).toMatchObject({ id: g.id, missing: false, uninstalled: false, playMs: 3_600_000 });
  });

  it('"só tirar da biblioteca" esconde guardando tudo e volta ao adicionar de novo; "apagar tudo" some de vez', async () => {
    const db = openDb(':memory:'), svc = new AchievementService(db, tmp());
    const d = gameDir({ 'Sintopia.exe': 'x' });
    const g = await svc.addGame(d);
    history(db, g.id);
    svc.hideGame(g.id);
    expect(svc.listGames()).toEqual([]);
    const back = await svc.addGame(d);
    expect(back).toMatchObject({ id: g.id, playMs: 3_600_000 });
    expect(svc.listGames()).toHaveLength(1);

    svc.removeGame(g.id);
    const fresh = await svc.addGame(d);
    expect(fresh.id).not.toBe(g.id);
    expect(fresh.playMs).toBe(0);
  });

  it('acha as pastas de saves do crack para "apagar tudo", mesmo depois de desinstalado', async () => {
    const appData = tmp();
    mkdirSync(join(appData, 'GSE Saves', '3784030', 'remote'), { recursive: true });
    const db = openDb(':memory:'), svc = new AchievementService(db, appData);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const d = gameDir({ 'steam_settings/steam_appid.txt': '3784030', 'RACCOIN.exe': 'x' });
    const g = await svc.addGame(d);
    svc.rememberKeys(g.id);
    rmSync(d, { recursive: true });
    svc.markUninstalled(g.id);
    expect(svc.saveDirs(g.id)).toEqual([join(appData, 'GSE Saves', '3784030')]);
  });
});
