import { zh, zhBoss } from './names-zh.js';

const host = window.host;

// 递归翻译服务端返回的游戏名称字段（白名单键），保留用户自定义内容与其他字段不动
const ZH_KEYS = new Set(['name', 'students', 'currency', 'featured', 'boss', 'gateMessage']);
function localize(node) {
  if (Array.isArray(node)) { for (const x of node) localize(x); return node; }
  if (node && typeof node === 'object') {
    for (const k of Object.keys(node)) {
      const v = node[k];
      if (k === 'boss' && typeof v === 'string') { node[k] = zhBoss(v); continue; }
      if (ZH_KEYS.has(k)) {
        if (typeof v === 'string') node[k] = zh(v);
        else if (Array.isArray(v)) {
          for (let i = 0; i < v.length; i++) {
            if (typeof v[i] === 'string') v[i] = zh(v[i]);
            else localize(v[i]);
          }
        } else localize(v);
      } else localize(v);
    }
  }
  return node;
}

// Stable currency map (mirrors Schale.FlatData.CurrencyTypes) so the Accounts page can render balances regardless of how enum dict keys are serialized.
export const CURRENCIES = [
  [1, 'Gold'], [2, 'GemPaid'], [3, 'GemBonus'], [4, 'Gem'], [5, 'ActionPoint'],
  [6, 'AcademyTicket'], [7, 'ArenaTicket'], [8, 'RaidTicket'],
  [9, 'WeekDungeonChaserATicket'], [10, 'WeekDungeonFindGiftTicket'], [11, 'WeekDungeonBloodTicket'],
  [12, 'WeekDungeonChaserBTicket'], [13, 'WeekDungeonChaserCTicket'],
  [14, 'SchoolDungeonATicket'], [15, 'SchoolDungeonBTicket'], [16, 'SchoolDungeonCTicket'],
  [17, 'TimeAttackDungeonTicket'], [18, 'MasterCoin'],
  [19, 'WorldRaidTicketA'], [20, 'WorldRaidTicketB'], [21, 'WorldRaidTicketC'],
  [22, 'ChaserTotalTicket'], [23, 'SchoolDungeonTotalTicket'],
  [24, 'EliminateTicketA'], [25, 'EliminateTicketB'], [26, 'EliminateTicketC'], [27, 'EliminateTicketD'],
];
export const CURRENCY_ID = Object.fromEntries(CURRENCIES.map(([id, name]) => [name, id]));
export const CURRENCY_NAME = Object.fromEntries(CURRENCIES.map(([id, name]) => [id, name]));
export const PRIMARY_CURRENCIES = [4, 1, 5, 7, 18]; // Gem, Gold, AP, Arena, MasterCoin
export const CURRENCY_ZH = {
  1: '金币', 2: '青辉石（付费）', 3: '青辉石（赠送）', 4: '青辉石', 5: '行动点 AP',
  6: '学院票', 7: '竞技场票', 8: '总力战票', 9: '悬赏通缉票 A', 10: '礼物探索票', 11: '血战票',
  12: '悬赏通缉票 B', 13: '悬赏通缉票 C', 14: '学院迷宫票 A', 15: '学院迷宫票 B', 16: '学院迷宫票 C',
  17: '限时攻击票', 18: '精通币', 19: '世界突袭票 A', 20: '世界突袭票 B', 21: '世界突袭票 C',
  22: '通缉合计票', 23: '学院迷宫合计票', 24: '大决战票 A', 25: '大决战票 B', 26: '大决战票 C', 27: '大决战票 D',
};

let apiPort = 5000;

async function refreshBase() {
  try {
    const cfg = await host.configRead();
    const p = cfg?.data?.ServerConfiguration?.HostPort;
    if (p) apiPort = parseInt(p, 10) || 5000;
  } catch { /* keep default */ }
  return apiPort;
}
function base() { return `http://127.0.0.1:${apiPort}`; }

async function req(method, pathname, body, { timeout = 12000, raw = false } = {}) {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(base() + pathname, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) {
      const msg = (data && (data.error || data.Message || data.title)) || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return raw ? data : localize(data);
  } finally {
    clearTimeout(tid);
  }
}

// 静态名称搜索：服务端只按英文名匹配，中文输入走本地缓存过滤
const staticCache = {};
async function staticSearch(kind, limit, q) {
  q = (q || '').trim();
  const hasCJK = /[\u3400-\u9fff]/.test(q);
  if (!hasCJK) {
    return req('GET', `/api/admin/static/${kind}?limit=${limit}&search=${encodeURIComponent(q)}`);
  }
  if (!staticCache[kind]) {
    const raw = await req('GET', `/api/admin/static/${kind}?limit=2000`, null, { raw: true });
    // 保留原始英文名用于搜索，name 用中文显示
    staticCache[kind] = (raw || []).map((x) => ({ ...x, _en: x.name, name: zh(x.name) }));
  }
  const s = q.toLowerCase();
  return staticCache[kind].filter((x) =>
    (x.name && x.name.toLowerCase().includes(s)) ||
    (x._en && x._en.toLowerCase().includes(s)) ||
    String(x.id).includes(s) ||
    (x.icon && x.icon.toLowerCase().includes(s))
  ).slice(0, limit);
}

export const api = {
  refreshBase,
  port: () => apiPort,
  get: (p, opts) => req('GET', p, null, opts),
  post: (p, body, opts) => req('POST', p, body, opts),

  hostPort: () => `127.0.0.1:${apiPort}`,

  async health() {
    try { const r = await req('GET', '/health', null, { timeout: 1800 }); return r?.status === 'ok'; }
    catch { return false; }
  },

  // Two-stage probe so the UI never lies about being "online":
  //   live  = the web host answers /health (process is up / port bound)
  //   ready = /api/admin/status answers - that handler hits the DB, so a 200 means the server is genuinely able to serve, not just listening.
  async probe() {
    let live = false;
    try { const r = await req('GET', '/health', null, { timeout: 1500 }); live = r?.status === 'ok'; }
    catch { return { live: false, ready: false, status: null }; }
    if (!live) return { live: false, ready: false, status: null };
    try {
      const status = await req('GET', '/api/admin/status', null, { timeout: 2500 });
      return { live: true, ready: true, status };
    } catch {
      return { live: true, ready: false, status: null };
    }
  },

  status: () => req('GET', '/api/admin/status'),
  accounts: () => req('GET', '/api/admin/accounts'),
  accountDetail: (id) => req('GET', `/api/admin/account/${id}/detail`),
  accountCreate: (b) => req('POST', '/api/admin/account/create', b),
  accountUpdate: (b) => req('POST', '/api/admin/account/update', b),
  accountDelete: (id) => req('POST', '/api/admin/account/delete', { serverId: id }),
  selectedAccount: () => req('GET', '/api/admin/account/selected'),
  selectAccount: (id) => req('POST', '/api/admin/account/select', { serverId: id }),
  currencies: (id) => req('GET', `/api/admin/account/${id}/currencies`),
  setCurrency: (b) => req('POST', '/api/admin/currency/set', b),

  items: (id) => req('GET', `/api/admin/account/${id}/items`),
  giveItem: (b) => req('POST', '/api/admin/items/give', b),
  removeItem: (b) => req('POST', '/api/admin/items/remove', b),
  characters: (id) => req('GET', `/api/admin/account/${id}/characters`),

  mails: (id) => req('GET', `/api/admin/account/${id}/mails`),
  sendMail: (b) => req('POST', '/api/admin/mail/send', b),
  deleteMail: (b) => req('POST', '/api/admin/mail/delete', b),

  command: (uid, command) => req('POST', '/api/admin/command', { uid, command }),

  accountDataUpload: (b) => req('POST', '/api/admin/accountdata/upload', b),

  staticItems: (q) => staticSearch('items', 400, q),
  staticCharacters: (q) => staticSearch('characters', 600, q),
  staticEquipment: (q) => staticSearch('equipment', 400, q),
  staticCurrencies: () => req('GET', '/api/admin/static/currencies'),
  parcelTypes: () => req('GET', '/api/admin/meta/parceltypes'),

  gachaConfig: () => req('GET', '/api/admin/gacha/config'),
  setGachaConfig: (b) => req('POST', '/api/admin/gacha/config', b),
  gachaBanners: () => req('GET', '/api/admin/gacha/banners'),
  eventSeasons: (uid) => req('GET', `/api/admin/events/seasons${uid ? `?uid=${uid}` : ''}`),
  totalAssault: (uid) => req('GET', `/api/admin/raids/total?uid=${uid}`),
  setTotalAssault: (uid, seasonId) => req('POST', '/api/admin/raids/total', { uid, seasonId }),

  // the import rewrites three 300MB ExcelDB copies and takes a backup of each the first time, so it gets a much longer leash than a normal admin call
  modsCharacters: () => req('GET', '/api/admin/mods/characters'),
  modsInspect: (zipPath) => req('POST', '/api/admin/mods/characters/inspect', { zipPath }, { timeout: 30000 }),
  modsImport: (b) => req('POST', '/api/admin/mods/characters/import', b, { timeout: 300000 }),
  modsCharacter: (id) => req('GET', `/api/admin/mods/characters/${id}`),
  modsUpdate: (id, b) => req('POST', `/api/admin/mods/characters/${id}/update`, b, { timeout: 120000 }),
  modsRemove: (id) => req('POST', `/api/admin/mods/characters/${id}/remove`, null, { timeout: 120000 }),

  notice: () => req('GET', '/api/admin/notice'),
  setNotice: (b) => req('POST', '/api/admin/notice', b),
  eventSchedule: () => req('GET', '/api/admin/events/schedule'),
  setEventSchedule: (b) => req('POST', '/api/admin/events/schedule', b),
  eventUnlocks: (id, uid) => req('GET', `/api/admin/events/${id}/unlocks${uid ? `?uid=${uid}` : ''}`),
  eventUnlock: (b) => req('POST', '/api/admin/events/unlock', b),
};

function makeStore(initial) {
  let state = initial;
  const subs = new Set();
  return {
    get: () => state,
    set(patch) { state = { ...state, ...patch }; subs.forEach((f) => f(state)); },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
}

export const store = makeStore({
  procServer: 'stopped',   // process lifecycle state from main
  procMitm: 'stopped',
  serverPid: null,         // pid of the server child we spawned (if any)
  serverStartedAt: null,   // epoch ms the server child was spawned, null if we did not spawn it
  serverGraceMs: null,     // how long it gets to answer before silence is a symptom, null for a source run
  online: false,           // server is READY (db-backed /api/admin/status answered)
  live: false,             // web host answered /health but may not be ready yet
  status: null,            // /api/admin/status payload
  lastCheckedTs: 0,        // epoch ms of the last completed probe
  probeTarget: '127.0.0.1:5000',
  accounts: [],            // [{serverId,nickname,level,...}]
  targetId: null,          // selected account
});

export async function reloadAccounts() {
  try {
    const list = await api.accounts();
    store.set({ accounts: list || [] });
    const cur = store.get().targetId;
    if ((!cur || !list.some((a) => a.serverId === cur)) && list.length) {
      store.set({ targetId: list[0].serverId });
    }
    return list;
  } catch {
    store.set({ accounts: [] });
    return [];
  }
}

export function targetAccount() {
  const s = store.get();
  return s.accounts.find((a) => a.serverId === s.targetId) || null;
}
