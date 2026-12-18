import {
  GameSettings,
  Gender,
  GuildData,
  IMultiplayerAdapter,
  NetworkPacket,
  PlayerClass,
  PlayerSaveData,
} from '../types';
import { createItemInstance, genUid } from '../config/items';
import { getBaseStatsForLevel, QUESTS } from '../config/quests';

const SAVE_INDEX_KEY = 'marfa_sabuk_saves_v1';
const LAST_CHAR_KEY = 'marfa_sabuk_last_char_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  bgmVolume: 0.32,
  sfxVolume: 0.55,
  muted: false,
  showAllLootNames: false,
  autoPickupGold: true,
  autoPickupPotions: false,
  siegeAiTarget: 76, // ~26 + 26 + 24 across 3 guilds (20-30 per guild)
  monsterDensity: 1.0,
  autoScalePerformance: true,
  uiScale: 'standard',
  fontSize: 'standard',
  devMode: false,
  keyBindings: {
    skills: ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8'],
    potions: ['1', '2', '3', '4', '5', '6'],
    bag: 'B',
    character: 'C',
    skillPanel: 'K',
    guild: 'G',
    worldMap: 'M',
    pickup: 'Space',
  },
};

export function createDefaultGuilds(): GuildData[] {
  const now = Date.now();
  return [
    {
      id: 'guild_ironblood',
      name: '铁血盟',
      color: '#d9534f',
      bannerText: '铁',
      notice: '沙巴克现任守城霸主！全体兄弟攻城日提前在皇宫与城门集合，生死与共！',
      leaderName: '铁血战魂',
      level: 5,
      funds: 2800000,
      allies: [],
      enemies: ['guild_kings', 'guild_wargod'],
      siegeRegistered: true,
      kills: 412,
      strategy: 'fortress_defense',
      rosterSize: 26,
      createdAt: now - 86400000 * 30,
      members: [
        { id: 'ai_ib_1', name: '铁血战魂', playerClass: 'warrior', level: 44, role: 'leader', online: true, contribution: 9800 },
        { id: 'ai_ib_2', name: '寒冰烈焰', playerClass: 'mage', level: 42, role: 'vice', online: true, contribution: 7400 },
        { id: 'ai_ib_3', name: '青云道长', playerClass: 'taoist', level: 41, role: 'vice', online: true, contribution: 6900 },
        { id: 'ai_ib_4', name: '狂刀无敌', playerClass: 'warrior', level: 39, role: 'member', online: true, contribution: 4200 },
        { id: 'ai_ib_5', name: '火墙焚天', playerClass: 'mage', level: 38, role: 'member', online: true, contribution: 3900 },
        { id: 'ai_ib_6', name: '玄真散人', playerClass: 'taoist', level: 37, role: 'member', online: true, contribution: 3500 },
        { id: 'ai_ib_7', name: '断魂斩', playerClass: 'warrior', level: 36, role: 'member', online: true, contribution: 2800 },
        { id: 'ai_ib_8', name: '雷霆紫衣', playerClass: 'mage', level: 36, role: 'member', online: true, contribution: 2400 },
      ],
    },
    {
      id: 'guild_kings',
      name: '王者归来',
      color: '#52a8ff',
      bannerText: '王',
      notice: '广招玛法各路义士！今晚重装战士正面强攻沙巴克城门，夺回属于王者的荣耀！',
      leaderName: '霸王别姬',
      level: 5,
      funds: 2400000,
      allies: [],
      enemies: ['guild_ironblood', 'guild_wargod'],
      siegeRegistered: true,
      kills: 389,
      strategy: 'frontal_assault',
      rosterSize: 26,
      createdAt: now - 86400000 * 24,
      members: [
        { id: 'ai_kg_1', name: '霸王别姬', playerClass: 'warrior', level: 43, role: 'leader', online: true, contribution: 9100 },
        { id: 'ai_kg_2', name: '风云法神', playerClass: 'mage', level: 42, role: 'vice', online: true, contribution: 7100 },
        { id: 'ai_kg_3', name: '逍遥天尊', playerClass: 'taoist', level: 40, role: 'vice', online: true, contribution: 6400 },
        { id: 'ai_kg_4', name: '裁决天下', playerClass: 'warrior', level: 39, role: 'member', online: true, contribution: 4100 },
        { id: 'ai_kg_5', name: '冰霜女皇', playerClass: 'mage', level: 38, role: 'member', online: true, contribution: 3800 },
        { id: 'ai_kg_6', name: '毒手药王', playerClass: 'taoist', level: 37, role: 'member', online: true, contribution: 3300 },
        { id: 'ai_kg_7', name: '血饮狂魔', playerClass: 'mage', level: 35, role: 'member', online: true, contribution: 2600 },
        { id: 'ai_kg_8', name: '孤影剑客', playerClass: 'warrior', level: 35, role: 'member', online: true, contribution: 2100 },
      ],
    },
    {
      id: 'guild_wargod',
      name: '战神殿',
      color: '#e8b848',
      bannerText: '战',
      notice: '奇袭秘密通道，直捣皇宫腹地！东翼包抄夹击，战神殿永不退缩！',
      leaderName: '无双战神',
      level: 4,
      funds: 2100000,
      allies: [],
      enemies: ['guild_ironblood', 'guild_kings'],
      siegeRegistered: true,
      kills: 356,
      strategy: 'flank_ambush',
      rosterSize: 24,
      createdAt: now - 86400000 * 18,
      members: [
        { id: 'ai_wg_1', name: '无双战神', playerClass: 'warrior', level: 43, role: 'leader', online: true, contribution: 8700 },
        { id: 'ai_wg_2', name: '九霄雷鸣', playerClass: 'mage', level: 41, role: 'vice', online: true, contribution: 6800 },
        { id: 'ai_wg_3', name: '太极道尊', playerClass: 'taoist', level: 41, role: 'vice', online: true, contribution: 6200 },
        { id: 'ai_wg_4', name: '屠龙在手', playerClass: 'warrior', level: 38, role: 'member', online: true, contribution: 3900 },
        { id: 'ai_wg_5', name: '赤月幽兰', playerClass: 'mage', level: 37, role: 'member', online: true, contribution: 3400 },
        { id: 'ai_wg_6', name: '神兽护法', playerClass: 'taoist', level: 36, role: 'member', online: true, contribution: 3100 },
        { id: 'ai_wg_7', name: '烈火焚城', playerClass: 'warrior', level: 35, role: 'member', online: true, contribution: 2700 },
        { id: 'ai_wg_8', name: '苍月浪子', playerClass: 'taoist', level: 34, role: 'member', online: true, contribution: 1900 },
      ],
    },
  ];
}

export function createNewCharacter(
  name: string,
  playerClass: PlayerClass,
  gender: Gender
): PlayerSaveData {
  const base = getBaseStatsForLevel(playerClass, 1);
  const inventory = new Array(40).fill(null);
  const warehouse = new Array(40).fill(null);

  // Give authentic starter supplies + first class starter book for smooth early play
  inventory[0] = createItemInstance('pt_hp_s', 12);
  inventory[1] = createItemInstance('pt_mp_s', 10);
  inventory[2] = createItemInstance('sc_random', 5);
  inventory[3] = createItemInstance('sc_home', 3);

  const starterSkills =
    playerClass === 'warrior'
      ? [{ skillId: 'war_basic', level: 1, proficiency: 0 }]
      : playerClass === 'mage'
      ? [{ skillId: 'mage_fireball', level: 1, proficiency: 0 }]
      : [{ skillId: 'tao_heal', level: 1, proficiency: 0 }];

  const quickSkills: (string | null)[] = new Array(8).fill(null);
  if (playerClass === 'mage') quickSkills[0] = 'mage_fireball';
  if (playerClass === 'taoist') quickSkills[0] = 'tao_heal';

  const now = Date.now();
  return {
    id: genUid('char'),
    name: name.trim().slice(0, 12) || '玛法勇士',
    playerClass,
    gender,
    level: 1,
    exp: 0,
    hp: base.hp,
    mp: base.mp,
    gold: 1500,
    mapId: 'ginkgo_valley',
    x: 26,
    y: 26,
    pkMode: 'peace',
    pkPoints: 0,
    grayUntil: 0,
    guildId: null,
    guildRole: 'member',
    title: '',
    equipment: {
      weapon: createItemInstance('wp_wood_sword')!,
      armor: createItemInstance('ar_cloth')!,
    },
    inventory,
    warehouse,
    quickPotions: ['pt_hp_s', 'pt_mp_s', 'pt_hp_m', 'pt_mp_m', 'sc_random', 'sc_home'],
    quickSkills,
    skills: starterSkills,
    quests: [{ questId: QUESTS[0].id, count: 0, completed: false, claimed: false }],
    friends: [
      { id: 'ai_ib_3', name: '青云道长', playerClass: 'taoist', level: 41, guildName: '铁血盟', mapName: '盟重土城', online: true },
      { id: 'ai_kg_2', name: '风云法神', playerClass: 'mage', level: 42, guildName: '王者归来', mapName: '沙巴克城', online: true },
    ],
    kills: 0,
    bossKills: 0,
    createdAt: now,
    updatedAt: now,
    guilds: createDefaultGuilds(),
    sabukOwnerGuildId: 'guild_ironblood',
    sabukTaxPool: 185000,
    siegeHistory: [],
    onboarding: {
      step: 'move',
      completed: false,
      skipped: false,
      trackerCollapsed: false,
      dismissedEquipUids: [],
    },
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}

export function loadAllSaves(): PlayerSaveData[] {
  try {
    const raw = localStorage.getItem(SAVE_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((c: PlayerSaveData) => {
      const guilds: GuildData[] =
        Array.isArray(c.guilds) && c.guilds.length > 0
          ? c.guilds.map((g) => ({
              ...g,
              strategy:
                g.strategy ||
                (g.id === 'guild_ironblood'
                  ? 'fortress_defense'
                  : g.id === 'guild_kings'
                  ? 'frontal_assault'
                  : g.id === 'guild_wargod'
                  ? 'flank_ambush'
                  : 'balanced'),
              rosterSize:
                g.rosterSize ||
                (g.id === 'guild_ironblood'
                  ? 26
                  : g.id === 'guild_kings'
                  ? 26
                  : g.id === 'guild_wargod'
                  ? 24
                  : 22),
            }))
          : createDefaultGuilds();
      return {
        ...c,
        settings: {
          ...DEFAULT_SETTINGS,
          ...(c.settings || {}),
          keyBindings: {
            ...DEFAULT_SETTINGS.keyBindings,
            ...(c.settings?.keyBindings || {}),
          },
        },
        guilds,
        siegeHistory: Array.isArray(c.siegeHistory) ? c.siegeHistory : [],
        worldEconomy: c.worldEconomy && typeof c.worldEconomy === 'object' ? c.worldEconomy : undefined,
        onboarding: c.onboarding
          ? {
              step: c.onboarding.step ?? 'move',
              completed: Boolean(c.onboarding.completed),
              skipped: Boolean(c.onboarding.skipped),
              trackerCollapsed: Boolean(c.onboarding.trackerCollapsed),
              dismissedEquipUids: Array.isArray(c.onboarding.dismissedEquipUids) ? c.onboarding.dismissedEquipUids : [],
            }
          : {
              step: 'done',
              completed: true,
              skipped: true,
              trackerCollapsed: false,
              dismissedEquipUids: [],
            },
        inventory: Array.isArray(c.inventory) ? c.inventory.slice(0, 40) : new Array(40).fill(null),
        warehouse: Array.isArray(c.warehouse) ? c.warehouse.slice(0, 40) : new Array(40).fill(null),
      };
    });
  } catch {
    return [];
  }
}

export function saveCharacter(data: PlayerSaveData): void {
  try {
    const saves = loadAllSaves();
    const updated = { ...data, updatedAt: Date.now() };
    const idx = saves.findIndex((s) => s.id === data.id);
    if (idx >= 0) saves[idx] = updated;
    else saves.unshift(updated);
    localStorage.setItem(SAVE_INDEX_KEY, JSON.stringify(saves.slice(0, 6)));
    localStorage.setItem(LAST_CHAR_KEY, data.id);
  } catch (err) {
    console.warn('[Save] localStorage write failed:', err);
  }
}

export function deleteCharacter(id: string): void {
  try {
    const saves = loadAllSaves().filter((s) => s.id !== id);
    localStorage.setItem(SAVE_INDEX_KEY, JSON.stringify(saves));
  } catch {
    // ignore
  }
}

export function clearAllSaves(): void {
  try {
    localStorage.removeItem(SAVE_INDEX_KEY);
    localStorage.removeItem(LAST_CHAR_KEY);
  } catch {
    // ignore
  }
}

export function getLastCharId(): string | null {
  try {
    return localStorage.getItem(LAST_CHAR_KEY);
  } catch {
    return null;
  }
}

/**
 * Reserved extension interfaces for Phase 2 online multiplayer
 * (Node.js WebSocket server & Firebase Firestore sync).
 */
export class LocalSingleplayerAdapter implements IMultiplayerAdapter {
  public readonly mode = 'local' as const;
  public connected = true;
  private listeners = new Set<(packet: NetworkPacket) => void>();

  async connect(): Promise<void> {
    this.connected = true;
  }
  disconnect(): void {
    this.connected = false;
  }
  send(packet: NetworkPacket): void {
    // Loopback hook for future WebSocket/Node.js broadcast
    void packet;
  }
  onMessage(handler: (packet: NetworkPacket) => void): () => void {
    this.listeners.add(handler);
    return () => this.listeners.delete(handler);
  }
}

export class ReservedWebSocketAdapter implements IMultiplayerAdapter {
  public readonly mode = 'websocket' as const;
  public connected = false;
  async connect(endpoint: string): Promise<void> {
    throw new Error(`多人联机 WebSocket 服务尚未接入 (${endpoint})，当前为第一阶段本地单机存档模式。`);
  }
  disconnect(): void {
    this.connected = false;
  }
  send(): void {
    // Reserved for Node.js authoritative server sync
  }
  onMessage(): () => void {
    return () => {};
  }
}
