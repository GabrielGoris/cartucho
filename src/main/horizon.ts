import { EventEmitter } from 'node:events';
import { hostname } from 'node:os';
import { CONSOLE_NAME } from '@shared/consoles';
import { tt } from '@shared/i18n';
import type { DB } from './db';
import { kvGet, kvSet } from './db';
import type { AchievementService } from './achievements/service';
import type { Fetch } from './ports/github';
import { log } from './log';

export const DEFAULT_HORIZON_URL = (process.env.CARTUCHO_HORIZON_URL || 'https://horizonclub.com.br').replace(/\/+$/, '');
const KEY = 'horizon.auth';

interface StoredHorizon {
  token: string;
  url: string;
  lastSyncedAt?: number | null;
  lastCount?: number;
  lastError?: string | null;
}

export interface HorizonState {
  connected: boolean;
  url: string;
  lastSyncedAt: number | null;
  lastCount: number;
  lastError: string | null;
}

export interface HorizonLink {
  token: string;
  url?: string;
}

export function parseHorizonDeepLink(raw: string): HorizonLink | null {
  if (!raw || !/^cartucho:\/\//i.test(raw.trim())) return null;
  try {
    const u = new URL(raw.trim());
    if (u.hostname.toLowerCase() !== 'horizon') return null;
    const token = u.searchParams.get('token')?.trim();
    if (!token || !token.startsWith('crt_')) return null;
    const url = u.searchParams.get('url')?.trim();
    const safeUrl = url && /^https?:\/\//i.test(url) ? url.replace(/\/+$/, '') : undefined;
    return { token, url: safeUrl };
  } catch {
    return null;
  }
}

export class HorizonSync {
  readonly events = new EventEmitter<{ changed: [HorizonState]; link: [HorizonLink] }>();
  private timer: NodeJS.Timeout | undefined;
  private syncing: Promise<HorizonState> | null = null;
  private pendingLink: HorizonLink | null = null;

  constructor(private db: DB, private games: AchievementService, private fetch: Fetch) {}

  private read(): StoredHorizon | null {
    try { return JSON.parse(kvGet(this.db, KEY) ?? 'null') as StoredHorizon | null; } catch { return null; }
  }

  private save(v: StoredHorizon | null) {
    if (v) kvSet(this.db, KEY, JSON.stringify(v));
    else this.db.prepare('DELETE FROM kv WHERE key = ?').run(KEY);
    this.events.emit('changed', this.state());
  }

  state(): HorizonState {
    const s = this.read();
    if (!s) return { connected: false, url: DEFAULT_HORIZON_URL, lastSyncedAt: null, lastCount: 0, lastError: null };
    return {
      connected: true,
      url: s.url || DEFAULT_HORIZON_URL,
      lastSyncedAt: s.lastSyncedAt ?? null,
      lastCount: s.lastCount ?? 0,
      lastError: s.lastError ?? null,
    };
  }

  pushLink(link: HorizonLink) {
    if (this.events.listenerCount('link') > 0) {
      this.pendingLink = null;
      this.events.emit('link', link);
      return;
    }
    this.pendingLink = link;
  }

  consumePendingLink(): HorizonLink | null {
    const l = this.pendingLink;
    this.pendingLink = null;
    return l;
  }

  async connect(tokenInput: string, urlInput?: string): Promise<HorizonState> {
    const token = tokenInput.trim();
    if (!token.startsWith('crt_')) throw new Error(tt('Código do Horizon inválido. Gere um novo link no Horizon e tente de novo.'));
    const url = (urlInput?.trim() || DEFAULT_HORIZON_URL).replace(/\/+$/, '');
    const res = await this.fetch(`${url}/api/cartucho-library`, {
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'Cartucho' },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 401) throw new Error(tt('Esse código do Horizon expirou ou foi desconectado. Gere outro no Horizon.'));
    if (!res.ok) throw new Error(tt('O Horizon respondeu com erro ({0}).', { 0: res.status }));

    this.save({ token, url, lastSyncedAt: null, lastCount: 0, lastError: null });
    this.pendingLink = null;
    return this.sync();
  }

  async disconnect(): Promise<HorizonState> {
    const s = this.read();
    if (s) {
      await this.fetch(`${s.url}/api/cartucho-library`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${s.token}`, 'User-Agent': 'Cartucho' },
        signal: AbortSignal.timeout(10_000),
      }).catch(() => {});
    }
    this.save(null);
    return this.state();
  }

  scheduleSync(delayMs = 2500) {
    if (!this.read()) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.sync().catch(() => {}); }, delayMs);
  }

  async sync(): Promise<HorizonState> {
    if (this.syncing) return this.syncing;
    this.syncing = this.runSync().finally(() => { this.syncing = null; });
    return this.syncing;
  }

  private async runSync(): Promise<HorizonState> {
    const s = this.read();
    if (!s) return this.state();

    const list = this.games.listGames().filter(g => !g.missing);
    const metaRows = this.db.prepare('SELECT id, description, developer, year FROM catalog_game').all() as
      { id: string; description: string | null; developer: string | null; year: number | null }[];
    const metaById = new Map(metaRows.map(r => [r.id, r]));

    const games = list.map(g => {
      const cat = g.catalogId ? metaById.get(g.catalogId) : undefined;
      return {
        id: g.id,
        title: g.title,
        platformName: g.platformName ?? CONSOLE_NAME[g.console] ?? g.console,
        coverUrl: g.coverUrl && /^https?:\/\//i.test(g.coverUrl) ? g.coverUrl : null,
        overview: cat?.description ?? null,
        developer: cat?.developer ?? null,
        year: cat?.year ?? null,
        playMs: g.playMs,
        addedAt: g.addedAt,
      };
    });

    try {
      const res = await this.fetch(`${s.url}/api/cartucho-library`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${s.token}`,
          'Content-Type': 'application/json',
          'User-Agent': 'Cartucho',
        },
        body: JSON.stringify({ games, deviceName: hostname() }),
        signal: AbortSignal.timeout(30_000),
      });

      if (res.status === 401) {
        this.save(null);
        throw new Error(tt('A conexão com o Horizon foi desconectada.'));
      }
      if (!res.ok) {
        const body = await res.json().catch(() => null) as { message?: string } | null;
        throw new Error(body?.message || tt('O Horizon respondeu com erro ({0}).', { 0: res.status }));
      }

      this.save({ ...s, lastSyncedAt: Date.now(), lastCount: games.length, lastError: null });
      return this.state();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      log('[horizon]', msg);
      if (this.read()) this.save({ ...s, lastError: msg });
      throw e;
    }
  }
}
