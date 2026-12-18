import {
  AiEcoActor,
  AiEcoLogEntry,
  GuildData,
  ItemInstance,
  MarketListing,
  MarketPriceEntry,
  MonsterConfig,
  PlayerClass,
  TradeRecord,
  WorldBossRecord,
  WorldEconomySaveData,
} from '../types';
import {
  AI_ECOSYSTEM_CONFIG,
  BOSS_SCHEDULES,
  computeFairMarketPrice,
  DROP_BALANCE,
  DropSourceTier,
  ECONOMY_CONFIG,
  evaluateStallPriceAppeal,
  EXTREME_ROLL_CONFIG,
  getBalanceExpForLevel,
  getExtremePoints,
  getGrowthStageForLevel,
  MAX_LEVEL,
  scoreEquipmentForClass,
  TRACKED_MARKET_ITEM_IDS,
} from '../config/balance';
import {
  createItemInstance,
  genUid,
  getDisplayItemName,
  isEquipmentCategory,
  ITEMS,
  RARITY_COLORS,
} from '../config/items';
import { MAPS } from '../config/maps';
import { MONSTERS } from '../config/monsters';

const SOLO_AI_ROSTER: { name: string; cls: PlayerClass; level: number }[] = [
  { name: '散人老铁', cls: 'warrior', level: 16 },
  { name: '比奇小道', cls: 'taoist', level: 14 },
  { name: '火球学徒', cls: 'mage', level: 15 },
  { name: '银杏剑客', cls: 'warrior', level: 19 },
  { name: '矿洞掘金者', cls: 'taoist', level: 17 },
  { name: '毒蛇行者', cls: 'mage', level: 21 },
  { name: '土城倒爷', cls: 'warrior', level: 25 },
  { name: '野猪克星', cls: 'mage', level: 29 },
  { name: '独行神兽', cls: 'taoist', level: 32 },
  { name: '半月孤刀', cls: 'warrior', level: 27 },
  { name: '苍月渔夫', cls: 'taoist', level: 23 },
  { name: '祖玛探路人', cls: 'mage', level: 34 },
];

export const AI_ACTIVITY_LABELS: Record<AiEcoActor['activity'], string> = {
  grinding: '练级打宝',
  boss_hunt: '蹲守BOSS',
  shopping: '回城买药',
  trading: '摆摊交易',
  siege: '沙城激战',
  upgrading: '更换装备',
};

function nowTimeLabel(ts = Date.now()): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

export function defaultGearForActor(cls: PlayerClass, lv: number): {
  weaponId: string;
  armorId: string;
  helmetId: string | null;
} {
  let weaponId = 'wp_wood_sword';
  let armorId = 'ar_cloth';
  let helmetId: string | null = null;

  if (cls === 'warrior') {
    if (lv >= 43) weaponId = 'wp_caijue';
    else if (lv >= 32) weaponId = 'wp_jingzhongyue';
    else if (lv >= 26) weaponId = 'wp_lianyu';
    else if (lv >= 20) weaponId = 'wp_zhanma';
    else if (lv >= 15) weaponId = 'wp_iron_sword';
    else if (lv >= 5) weaponId = 'wp_bronze_sword';

    if (lv >= 41) armorId = 'ar_zhanshen';
    else if (lv >= 30) armorId = 'ar_heavy_war';
    else if (lv >= 16) armorId = 'ar_medium';
    else if (lv >= 7) armorId = 'ar_light';
  } else if (cls === 'mage') {
    if (lv >= 42) weaponId = 'wp_guyu';
    else if (lv >= 33) weaponId = 'wp_xueyin';
    else if (lv >= 26) weaponId = 'wp_mozhang';
    else if (lv >= 20) weaponId = 'wp_yanyue';
    else if (lv >= 15) weaponId = 'wp_haihun';
    else if (lv >= 5) weaponId = 'wp_bronze_sword';

    if (lv >= 41) armorId = 'ar_emo';
    else if (lv >= 28) armorId = 'ar_robe_mage';
    else if (lv >= 16) armorId = 'ar_medium';
    else if (lv >= 7) armorId = 'ar_light';
  } else {
    if (lv >= 42) weaponId = 'wp_longwen';
    else if (lv >= 34) weaponId = 'wp_wujigun';
    else if (lv >= 26) weaponId = 'wp_yinshe';
    else if (lv >= 20) weaponId = 'wp_jiangmo';
    else if (lv >= 15) weaponId = 'wp_banyue';
    else if (lv >= 5) weaponId = 'wp_bronze_sword';

    if (lv >= 41) armorId = 'ar_youling';
    else if (lv >= 28) armorId = 'ar_robe_tao';
    else if (lv >= 16) armorId = 'ar_medium';
    else if (lv >= 7) armorId = 'ar_light';
  }

  if (lv >= 36) helmetId = 'hm_blackiron';
  else if (lv >= 26) helmetId = 'hm_skull';
  else if (lv >= 14) helmetId = 'hm_daoshi';
  else if (lv >= 8) helmetId = 'hm_bronze';

  return { weaponId, armorId, helmetId };
}

export function calcActorGearScore(actor: Pick<AiEcoActor, 'playerClass' | 'weaponId' | 'armorId' | 'helmetId' | 'weaponExtreme'>): number {
  let score = actor.weaponExtreme * 14;
  const wp = ITEMS[actor.weaponId];
  const ar = ITEMS[actor.armorId];
  const hm = actor.helmetId ? ITEMS[actor.helmetId] : undefined;
  if (wp) score += scoreEquipmentForClass(wp, null, actor.playerClass);
  if (ar) score += scoreEquipmentForClass(ar, null, actor.playerClass);
  if (hm) score += scoreEquipmentForClass(hm, null, actor.playerClass);
  return Math.round(score);
}

/**
 * 统一的1.76真实掉落概率计算（玩家实时击杀、AI后台打宝、GM抽检共用同一套公式！）
 */
export function rollMonsterDrops(
  monster: MonsterConfig,
  opts?: {
    dropMult?: number;
    playerLevel?: number;
    allowExtreme?: boolean;
  }
): ItemInstance[] {
  const dropMult = Math.max(0.1, opts?.dropMult ?? 1);
  const allowExtreme = opts?.allowExtreme ?? true;

  // Over-level gentle attenuation (does not punish hunting bosses/elites)
  let levelFactor = 1.0;
  if (
    opts?.playerLevel &&
    monster.tier !== 'boss' &&
    monster.tier !== 'elite' &&
    opts.playerLevel - monster.level > DROP_BALANCE.overLevelThreshold
  ) {
    const excess = opts.playerLevel - monster.level - DROP_BALANCE.overLevelThreshold;
    levelFactor = Math.max(DROP_BALANCE.overLevelMinFactor, 1 - excess * 0.045);
  }

  const maxEquip =
    monster.tier === 'boss'
      ? DROP_BALANCE.maxEquipDropsBoss
      : monster.tier === 'elite'
      ? DROP_BALANCE.maxEquipDropsElite
      : DROP_BALANCE.maxEquipDropsNormal;

  const out: ItemInstance[] = [];
  let equipDropped = 0;
  const sourceTier: DropSourceTier = monster.tier;

  for (const d of monster.drops) {
    const cfg = ITEMS[d.itemId];
    if (!cfg) continue;
    const isEquip = isEquipmentCategory(cfg.category);
    if (isEquip && equipDropped >= maxEquip) continue;

    let scale: number;
    if (cfg.category === 'potion' || cfg.category === 'scroll') {
      scale = DROP_BALANCE.consumableChanceScale;
    } else if (cfg.category === 'book' && (cfg.rarity === 'woma' || cfg.rarity === 'zuma')) {
      scale = DROP_BALANCE.rareBookChanceScale;
    } else {
      scale = DROP_BALANCE.rarityChanceScale[cfg.rarity] ?? 1.0;
    }

    const effectiveChance = Math.min(0.995, d.chance * scale * levelFactor * dropMult);
    if (Math.random() <= effectiveChance) {
      const cnt =
        d.minCount && d.maxCount
          ? d.minCount + Math.floor(Math.random() * (d.maxCount - d.minCount + 1))
          : 1;
      const inst = createItemInstance(d.itemId, cnt, {
        allowExtreme: allowExtreme && isEquip,
        sourceTier,
      });
      if (!inst) continue;
      out.push(inst);
      if (isEquip) equipDropped++;
    }
  }

  return out;
}

export function createInitialBossTimers(): WorldBossRecord[] {
  return BOSS_SCHEDULES.map((sch) => {
    const m = MONSTERS[sch.monsterId];
    const mp = MAPS[sch.mapId];
    return {
      scheduleId: sch.id,
      monsterId: sch.monsterId,
      monsterName: m?.name || sch.monsterId,
      mapId: sch.mapId,
      mapName: mp?.name || sch.mapId,
      displayLocation: sch.displayLocation,
      tierLabel: sch.tierLabel,
      level: m?.level || sch.minContestLevel,
      status: 'alive',
      respawnAt: 0,
      respawnDurationMs: sch.respawnSec * 1000,
      preAnnounced: false,
      signatureDrops: [...sch.signatureDrops],
    };
  });
}

export function createInitialPriceIndex(now = Date.now()): Record<string, MarketPriceEntry> {
  const index: Record<string, MarketPriceEntry> = {};
  for (const id of TRACKED_MARKET_ITEM_IDS) {
    const cfg = ITEMS[id];
    if (!cfg) continue;
    const basePrice = computeFairMarketPrice(cfg, null, 1.0);
    index[id] = {
      itemId: id,
      basePrice,
      currentPrice: basePrice,
      multiplier: 1.0,
      prevMultiplier: 1.0,
      supplyCount: 0,
      tradedVolume: 0,
      demandScore: 1.0,
      history: [1.0],
    };
  }
  void now;
  return index;
}

export function createInitialAiActors(guilds: GuildData[], now = Date.now()): AiEcoActor[] {
  const actors: AiEcoActor[] = [];
  const usedNames = new Set<string>();

  // 1. Seed real persistent actors from the 3 guild rosters (24 core guild players)
  for (const g of guilds) {
    for (const m of g.members) {
      if (m.isPlayer || usedNames.has(m.name)) continue;
      usedNames.add(m.name);
      const gear = defaultGearForActor(m.playerClass, m.level);
      const stage = getGrowthStageForLevel(m.level);
      const mapId = stage.primaryMapId;
      const actor: AiEcoActor = {
        id: m.id,
        name: m.name,
        playerClass: m.playerClass,
        level: m.level,
        exp: Math.floor(Math.random() * getBalanceExpForLevel(m.level) * 0.45),
        gold: Math.round((35000 + m.level * m.level * 190 + Math.random() * 65000) / 100) * 100,
        potions: 12 + Math.floor(Math.random() * 14),
        guildId: g.id,
        guildName: g.name,
        guildColor: g.color,
        mapId,
        mapName: MAPS[mapId]?.name || mapId,
        activity: 'grinding',
        weaponId: gear.weaponId,
        armorId: gear.armorId,
        helmetId: gear.helmetId,
        weaponExtreme: m.role === 'leader' ? 2 : Math.random() < 0.25 ? 1 : 0,
        gearScore: 0,
        kills: Math.floor(m.level * 6),
        bossKills: m.role === 'leader' ? 4 : m.level >= 38 ? 1 : 0,
        tradesCount: 0,
        lastAction: `正在【${MAPS[mapId]?.name || mapId}】狩猎练级`,
        lastActionAt: now,
        isLeader: m.role === 'leader',
      };
      actor.gearScore = calcActorGearScore(actor);
      actors.push(actor);
      if (actors.length >= AI_ECOSYSTEM_CONFIG.totalPersistentActors - SOLO_AI_ROSTER.length) break;
    }
  }

  // 2. Add 12 unaffiliated solo adventurers who level up & join guilds organically
  for (let i = 0; i < SOLO_AI_ROSTER.length; i++) {
    const s = SOLO_AI_ROSTER[i];
    if (usedNames.has(s.name)) continue;
    usedNames.add(s.name);
    const gear = defaultGearForActor(s.cls, s.level);
    const stage = getGrowthStageForLevel(s.level);
    const mapId = stage.primaryMapId;
    const actor: AiEcoActor = {
      id: `ai_solo_${i + 1}`,
      name: s.name,
      playerClass: s.cls,
      level: s.level,
      exp: Math.floor(Math.random() * getBalanceExpForLevel(s.level) * 0.4),
      gold: Math.round((8000 + s.level * s.level * 110 + Math.random() * 20000) / 100) * 100,
      potions: 10 + Math.floor(Math.random() * 10),
      guildId: null,
      guildName: '散人',
      guildColor: '#c7b89c',
      mapId,
      mapName: MAPS[mapId]?.name || mapId,
      activity: 'grinding',
      weaponId: gear.weaponId,
      armorId: gear.armorId,
      helmetId: gear.helmetId,
      weaponExtreme: 0,
      gearScore: 0,
      kills: Math.floor(s.level * 3),
      bossKills: 0,
      tradesCount: 0,
      lastAction: `正在【${MAPS[mapId]?.name || mapId}】独自历练`,
      lastActionAt: now,
    };
    actor.gearScore = calcActorGearScore(actor);
    actors.push(actor);
  }

  return actors;
}

/**
 * Bootstrap a real initial market by running authentic drop rolls for active AI actors
 * (zero fake historical trade records — tradeHistory always starts genuinely empty []).
 */
export function createInitialWorldEconomy(guilds: GuildData[], playerName: string): WorldEconomySaveData {
  const now = Date.now();
  const bossTimers = createInitialBossTimers();
  const aiActors = createInitialAiActors(guilds, now);
  const priceIndex = createInitialPriceIndex(now);
  const marketListings: MarketListing[] = [];

  // Let a handful of guild/solo AI hunters list genuine rolled items from their tier maps
  const seedSupplyItems: { itemId: string; count: number; allowExtreme: boolean; sourceTier: DropSourceTier }[] = [
    { itemId: 'sp_bless_oil', count: 1, allowExtreme: false, sourceTier: 'elite' },
    { itemId: 'sp_repair_oil', count: 2, allowExtreme: false, sourceTier: 'normal' },
    { itemId: 'pt_sun_l', count: 5, allowExtreme: false, sourceTier: 'elite' },
    { itemId: 'pt_sun_s', count: 6, allowExtreme: false, sourceTier: 'normal' },
    { itemId: 'wp_bronze_sword', count: 1, allowExtreme: true, sourceTier: 'normal' },
    { itemId: 'wp_zhanma', count: 1, allowExtreme: true, sourceTier: 'normal' },
    { itemId: 'wp_yanyue', count: 1, allowExtreme: true, sourceTier: 'normal' },
    { itemId: 'wp_jiangmo', count: 1, allowExtreme: true, sourceTier: 'normal' },
    { itemId: 'hm_daoshi', count: 1, allowExtreme: true, sourceTier: 'normal' },
    { itemId: 'hm_skull', count: 1, allowExtreme: true, sourceTier: 'elite' },
    { itemId: 'wp_lianyu', count: 1, allowExtreme: true, sourceTier: 'elite' },
    { itemId: 'wp_mozhang', count: 1, allowExtreme: true, sourceTier: 'elite' },
    { itemId: 'wp_yinshe', count: 1, allowExtreme: true, sourceTier: 'elite' },
    { itemId: 'rg_longzhi', count: 1, allowExtreme: true, sourceTier: 'elite' },
    { itemId: 'rg_hongbaoshi', count: 1, allowExtreme: true, sourceTier: 'elite' },
    { itemId: 'rg_bojin', count: 1, allowExtreme: true, sourceTier: 'elite' },
    { itemId: 'bk_mage_lightning', count: 1, allowExtreme: false, sourceTier: 'elite' },
    { itemId: 'bk_tao_skeleton', count: 1, allowExtreme: false, sourceTier: 'elite' },
    { itemId: 'bk_war_halfmoon', count: 1, allowExtreme: false, sourceTier: 'elite' },
    { itemId: 'hm_blackiron', count: 1, allowExtreme: true, sourceTier: 'boss' },
  ];

  // Guarantee at least 2 real rolled extreme items on initial stall browsing by rolling against real items
  for (let i = 0; i < seedSupplyItems.length; i++) {
    const s = seedSupplyItems[i];
    const cfg = ITEMS[s.itemId];
    if (!cfg) continue;
    const seller = aiActors[(i * 3 + 2) % aiActors.length];
    const inst = createItemInstance(s.itemId, s.count, {
      allowExtreme: s.allowExtreme,
      sourceTier: s.sourceTier,
    });
    if (!inst) continue;
    const mult = priceIndex[s.itemId]?.multiplier ?? 1.0;
    const fairPrice = computeFairMarketPrice(cfg, inst, mult);
    const factor =
      ECONOMY_CONFIG.minPriceMult > 0
        ? AI_ECOSYSTEM_CONFIG.listingPriceMinFactor +
          Math.random() * (AI_ECOSYSTEM_CONFIG.listingPriceMaxFactor - AI_ECOSYSTEM_CONFIG.listingPriceMinFactor)
        : 1.0;
    const totalPrice = Math.max(20, Math.round((fairPrice * factor) / 10) * 10);
    marketListings.push({
      id: genUid('mk'),
      sellerId: seller.id,
      sellerName: seller.name,
      sellerGuild: seller.guildId ? seller.guildName : undefined,
      isPlayerSeller: false,
      item: inst,
      totalPrice,
      unitPrice: Math.max(10, Math.round(totalPrice / inst.count)),
      fairPrice,
      listedAt: now,
      expiresAt: now + ECONOMY_CONFIG.listingTtlMs,
      mapName: seller.level >= 22 ? '盟重土城' : '比奇城',
      views: 0,
    });
  }

  recountSupply(marketListings, [], priceIndex);

  const aiTotalGold = aiActors.reduce((s, a) => s + a.gold, 0);
  return {
    bossTimers,
    aiActors,
    aiLogs: [],
    marketListings,
    playerStall: [],
    stallTitle: `${playerName}的精品摊位`,
    priceIndex,
    tradeHistory: [], // Zero fake static trade records!
    metrics: {
      totalGoldMinted: 0,
      totalGoldSunk: 0,
      totalTaxCollected: 0,
      playerTradeEarned: 0,
      playerTradeSpent: 0,
      totalMarketTrades: 0,
      aiTotalGold,
      lastPriceTickAt: now,
    },
  };
}

/**
 * Safely hydrate saved WorldEconomySaveData, preserving player progress & backfilling any newly added BOSS/price entries.
 */
export function hydrateWorldEconomy(
  saved: WorldEconomySaveData | undefined,
  guilds: GuildData[],
  playerName: string
): WorldEconomySaveData {
  if (!saved || !Array.isArray(saved.aiActors) || saved.aiActors.length === 0) {
    return createInitialWorldEconomy(guilds, playerName);
  }
  const now = Date.now();
  const baseBosses = createInitialBossTimers();
  const savedBossMap = new Map((saved.bossTimers || []).map((b) => [b.scheduleId, b]));
  const bossTimers = baseBosses.map((bb) => {
    const sb = savedBossMap.get(bb.scheduleId);
    if (!sb) return bb;
    const aliveNow = sb.status === 'alive' || (sb.respawnAt > 0 && now >= sb.respawnAt);
    return {
      ...bb,
      status: aliveNow ? ('alive' as const) : ('dead' as const),
      respawnAt: aliveNow ? 0 : sb.respawnAt,
      lastKilledAt: sb.lastKilledAt,
      lastKillerName: sb.lastKillerName,
      lastKillerGuild: sb.lastKillerGuild,
      lastKillerIsPlayer: sb.lastKillerIsPlayer,
      preAnnounced: aliveNow ? false : Boolean(sb.preAnnounced),
    };
  });

  const basePrice = createInitialPriceIndex(now);
  const priceIndex: Record<string, MarketPriceEntry> = { ...basePrice };
  if (saved.priceIndex) {
    for (const [k, v] of Object.entries(saved.priceIndex)) {
      if (ITEMS[k] && v && Number.isFinite(v.multiplier)) {
        priceIndex[k] = {
          ...v,
          history: Array.isArray(v.history) && v.history.length > 0 ? v.history.slice(-ECONOMY_CONFIG.maxPriceHistoryPoints) : [v.multiplier],
        };
      }
    }
  }

  const marketListings = Array.isArray(saved.marketListings)
    ? saved.marketListings.filter((l) => l && l.item && ITEMS[l.item.configId])
    : [];
  const playerStall = Array.isArray(saved.playerStall)
    ? saved.playerStall.filter((l) => l && l.item && ITEMS[l.item.configId])
    : [];

  recountSupply(marketListings, playerStall, priceIndex);

  return {
    bossTimers,
    aiActors: saved.aiActors,
    aiLogs: Array.isArray(saved.aiLogs) ? saved.aiLogs.slice(0, ECONOMY_CONFIG.maxAiEcoLogs) : [],
    marketListings,
    playerStall,
    stallTitle: saved.stallTitle || `${playerName}的精品摊位`,
    priceIndex,
    tradeHistory: Array.isArray(saved.tradeHistory) ? saved.tradeHistory.slice(0, ECONOMY_CONFIG.maxTradeRecords) : [],
    metrics: {
      totalGoldMinted: saved.metrics?.totalGoldMinted ?? 0,
      totalGoldSunk: saved.metrics?.totalGoldSunk ?? 0,
      totalTaxCollected: saved.metrics?.totalTaxCollected ?? 0,
      playerTradeEarned: saved.metrics?.playerTradeEarned ?? 0,
      playerTradeSpent: saved.metrics?.playerTradeSpent ?? 0,
      totalMarketTrades: saved.metrics?.totalMarketTrades ?? 0,
      aiTotalGold: saved.aiActors.reduce((s, a) => s + a.gold, 0),
      lastPriceTickAt: saved.metrics?.lastPriceTickAt ?? now,
    },
  };
}

export function recountSupply(
  marketListings: MarketListing[],
  playerStall: MarketListing[],
  priceIndex: Record<string, MarketPriceEntry>
) {
  for (const entry of Object.values(priceIndex)) {
    entry.supplyCount = 0;
  }
  const all = [...marketListings, ...playerStall];
  for (const l of all) {
    const e = priceIndex[l.item.configId];
    if (e) e.supplyCount += l.item.count;
  }
}

export function getPriceMultiplier(
  priceIndex: Record<string, MarketPriceEntry>,
  itemId: string
): number {
  return priceIndex[itemId]?.multiplier ?? 1.0;
}

export function pushEcoLog(
  state: WorldEconomySaveData,
  kind: AiEcoLogEntry['kind'],
  text: string,
  color: string,
  now = Date.now()
) {
  state.aiLogs.unshift({
    id: genUid('elog'),
    time: nowTimeLabel(now),
    kind,
    text,
    color,
  });
  if (state.aiLogs.length > ECONOMY_CONFIG.maxAiEcoLogs) {
    state.aiLogs.length = ECONOMY_CONFIG.maxAiEcoLogs;
  }
}

export function pushTradeRecord(
  state: WorldEconomySaveData,
  rec: Omit<TradeRecord, 'id' | 'timeLabel'>
) {
  state.tradeHistory.unshift({
    ...rec,
    id: genUid('tr'),
    timeLabel: nowTimeLabel(rec.timestamp),
  });
  if (state.tradeHistory.length > ECONOMY_CONFIG.maxTradeRecords) {
    state.tradeHistory.length = ECONOMY_CONFIG.maxTradeRecords;
  }
}

export function listAiItemOnMarket(
  state: WorldEconomySaveData,
  seller: AiEcoActor,
  item: ItemInstance,
  now = Date.now()
): MarketListing | null {
  const cfg = ITEMS[item.configId];
  if (!cfg) return null;
  if (state.marketListings.length >= ECONOMY_CONFIG.maxMarketListings) {
    // Evict oldest low-rarity listing first
    let evictIdx = -1;
    let worstScore = Infinity;
    const rarityRank = { normal: 1, fine: 2, woma: 3, zuma: 4, chiyue: 5, legendary: 6 };
    for (let i = 0; i < state.marketListings.length; i++) {
      const l = state.marketListings[i];
      const lc = ITEMS[l.item.configId];
      const sc = (rarityRank[lc?.rarity ?? 'normal'] || 1) * 10 + getExtremePoints(l.item) * 8 - (now - l.listedAt) / 600000;
      if (sc < worstScore) { worstScore = sc; evictIdx = i; }
    }
    if (evictIdx >= 0) state.marketListings.splice(evictIdx, 1);
  }

  const mult = getPriceMultiplier(state.priceIndex, item.configId);
  const fairPrice = computeFairMarketPrice(cfg, item, mult);
  const factor =
    AI_ECOSYSTEM_CONFIG.listingPriceMinFactor +
    Math.random() * (AI_ECOSYSTEM_CONFIG.listingPriceMaxFactor - AI_ECOSYSTEM_CONFIG.listingPriceMinFactor);
  const totalPrice = Math.max(20, Math.round((fairPrice * factor) / 10) * 10);

  const listing: MarketListing = {
    id: genUid('mk'),
    sellerId: seller.id,
    sellerName: seller.name,
    sellerGuild: seller.guildId ? seller.guildName : undefined,
    isPlayerSeller: false,
    item,
    totalPrice,
    unitPrice: Math.max(10, Math.round(totalPrice / item.count)),
    fairPrice,
    listedAt: now,
    expiresAt: now + ECONOMY_CONFIG.listingTtlMs,
    mapName: seller.level >= 22 ? '盟重土城' : '比奇城',
    views: 0,
  };
  state.marketListings.unshift(listing);
  const pe = state.priceIndex[item.configId];
  if (pe) pe.supplyCount += item.count;
  return listing;
}

/**
 * 动态行情波动周期：受实时供需库存、成交量、沙巴克攻城战补给需求与均值回归共同驱动
 */
export function tickMarketPrices(
  state: WorldEconomySaveData,
  siegeActive: boolean,
  now = Date.now()
): { biggestMover?: { name: string; pct: number } } {
  recountSupply(state.marketListings, state.playerStall, state.priceIndex);
  let biggestMover: { name: string; pct: number } | undefined;

  for (const entry of Object.values(state.priceIndex)) {
    const cfg = ITEMS[entry.itemId];
    if (!cfg) continue;
    entry.prevMultiplier = entry.multiplier;

    const isSupply =
      cfg.category === 'potion' ||
      cfg.isBlessOil ||
      cfg.isRepairOil ||
      cfg.category === 'scroll';

    // Scarcity pressure: low supply lifts price, heavy supply depresses price
    const targetSupply = cfg.rarity === 'legendary' || cfg.rarity === 'chiyue' ? 1 : cfg.rarity === 'zuma' ? 2 : isSupply ? 6 : 3;
    const supplyDelta = (targetSupply - entry.supplyCount) * 0.018;
    const volumeBoost = Math.min(0.08, entry.tradedVolume * 0.025);
    const siegeBoost = siegeActive && isSupply ? ECONOMY_CONFIG.siegeSupplyDemandBoost * 0.45 : 0;
    const reversion = (1.0 - entry.multiplier) * ECONOMY_CONFIG.meanReversionRate;
    const noise = (Math.random() - 0.5) * 0.065;

    const next = Math.max(
      ECONOMY_CONFIG.minPriceMult,
      Math.min(ECONOMY_CONFIG.maxPriceMult, entry.multiplier + supplyDelta + volumeBoost + siegeBoost + reversion + noise)
    );
    entry.multiplier = Math.round(next * 1000) / 1000;
    entry.currentPrice = computeFairMarketPrice(cfg, null, entry.multiplier);
    entry.demandScore = Math.round((1 + volumeBoost * 4 + siegeBoost * 3 + Math.max(0, supplyDelta * 3)) * 100) / 100;
    entry.tradedVolume = Math.max(0, Math.floor(entry.tradedVolume * 0.5)); // decay rolling window
    entry.history.push(entry.multiplier);
    if (entry.history.length > ECONOMY_CONFIG.maxPriceHistoryPoints) {
      entry.history.shift();
    }

    const pct = ((entry.multiplier - entry.prevMultiplier) / Math.max(0.01, entry.prevMultiplier)) * 100;
    if (!biggestMover || Math.abs(pct) > Math.abs(biggestMover.pct)) {
      biggestMover = { name: cfg.name, pct };
    }
  }

  // Refresh fairPrice estimates on live listings
  for (const l of state.marketListings) {
    const c = ITEMS[l.item.configId];
    if (c) l.fairPrice = computeFairMarketPrice(c, l.item, getPriceMultiplier(state.priceIndex, l.item.configId));
  }
  for (const l of state.playerStall) {
    const c = ITEMS[l.item.configId];
    if (c) l.fairPrice = computeFairMarketPrice(c, l.item, getPriceMultiplier(state.priceIndex, l.item.configId));
  }

  state.metrics.lastPriceTickAt = now;
  return { biggestMover };
}

export interface EcoTickCallbacks {
  currentPlayerMapId: string;
  playerName: string;
  siegeActive: boolean;
  stallOpen: boolean;
  guilds: GuildData[];
  bossRespawnMult: number;
  onAddSabukTax: (gold: number) => void;
  onPlayerStallSold: (listing: MarketListing, buyer: AiEcoActor, netGold: number, taxPaid: number) => void;
  onWorldAnnounce: (channel: 'system' | 'loot' | 'siege', text: string, color: string, bannerTone?: 'gold' | 'crimson' | 'cyan') => void;
}

/**
 * 执行一轮真实的 AI 江湖生态模拟：
 * 自主练级、消耗药水、回城买药、真实掉宝、更换极品装备、散人入会、争夺空闲BOSS、
 * 逛玩家摊位买货、AI之间撮合交易与挂单清理。
 */
export function runAiEcosystemTick(
  state: WorldEconomySaveData,
  cb: EcoTickCallbacks,
  now = Date.now()
) {
  const { guilds, siegeActive, stallOpen, currentPlayerMapId } = cb;

  // 1. Clean expired AI listings
  for (let i = state.marketListings.length - 1; i >= 0; i--) {
    if (now >= state.marketListings[i].expiresAt) {
      state.marketListings.splice(i, 1);
    }
  }

  // 2. Pick a rotating subset of 6 AI adventurers per tick for realistic smooth CPU cost
  const sampleCount = Math.min(6, state.aiActors.length);
  for (let k = 0; k < sampleCount; k++) {
    const actor = state.aiActors[Math.floor(Math.random() * state.aiActors.length)];

    // During active Sabuk siege, guild members march to Sabuk!
    if (siegeActive && actor.guildId) {
      actor.activity = 'siege';
      actor.mapId = 'sabuk_city';
      actor.mapName = '沙巴克城';
      actor.lastAction = `正随【${actor.guildName}】参加沙巴克攻城战`;
      actor.lastActionAt = now;
      if (actor.potions < AI_ECOSYSTEM_CONFIG.lowPotionThreshold) {
        const unitCost = AI_ECOSYSTEM_CONFIG.potionCostByLevel(actor.level);
        const qty = 10;
        const cost = unitCost * qty;
        if (actor.gold >= cost) {
          actor.gold -= cost;
          actor.potions += qty;
          const tax = Math.floor(cost * ECONOMY_CONFIG.npcShopSabukTaxRate);
          cb.onAddSabukTax(tax);
          state.metrics.totalGoldSunk += cost - tax;
          state.metrics.totalTaxCollected += tax;
        }
      }
      continue;
    }

    // 2a. Restock potions in town if running low (real gold sink!)
    if (actor.potions <= AI_ECOSYSTEM_CONFIG.lowPotionThreshold) {
      const townId = actor.level >= 22 ? 'mengzhong_town' : 'biqi_city';
      const unitCost = AI_ECOSYSTEM_CONFIG.potionCostByLevel(actor.level);
      const qty = AI_ECOSYSTEM_CONFIG.restockPotionCount;
      const cost = unitCost * qty;
      actor.mapId = townId;
      actor.mapName = MAPS[townId]?.name || townId;
      actor.activity = 'shopping';
      if (actor.gold >= cost) {
        actor.gold -= cost;
        actor.potions += qty;
        const tax = Math.max(5, Math.floor(cost * ECONOMY_CONFIG.npcShopSabukTaxRate));
        cb.onAddSabukTax(tax);
        state.metrics.totalGoldSunk += cost - tax;
        state.metrics.totalTaxCollected += tax;
        actor.lastAction = `在【${actor.mapName}】购入补给药水 ×${qty} (-${cost.toLocaleString()}金)`;
        actor.lastActionAt = now;
        if (Math.random() < 0.16) {
          pushEcoLog(state, 'shop', `【${actor.name}】回${actor.mapName}药店补给药水 ×${qty}，花费 ${cost.toLocaleString()} 金币。`, '#a8967a', now);
        }
      } else {
        // Low gold fallback: hunt starter/low-tier zone to recover
        actor.potions += 4;
        actor.lastAction = `盘缠紧缺，在【${actor.mapName}】休整回血`;
        actor.lastActionAt = now;
      }
      continue;
    }

    // 2b. Unaffiliated solo AI >= Lv.18 organically joins a guild!
    if (!actor.guildId && actor.level >= AI_ECOSYSTEM_CONFIG.minGuildJoinLevel && guilds.length > 0 && Math.random() < 0.08) {
      // Pick guild slightly favoring smaller roster to keep rivalry balanced
      const pick = [...guilds].sort((a, b) => a.members.length - b.members.length + (Math.random() - 0.5) * 4)[0];
      actor.guildId = pick.id;
      actor.guildName = pick.name;
      actor.guildColor = pick.color;
      if (!pick.members.some((m) => m.id === actor.id || m.name === actor.name)) {
        pick.members.push({
          id: actor.id,
          name: actor.name,
          playerClass: actor.playerClass,
          level: actor.level,
          role: 'member',
          online: true,
          contribution: 100,
        });
      }
      actor.lastAction = `正式加入行会【${pick.name}】`;
      actor.lastActionAt = now;
      pushEcoLog(state, 'guild', `散人【${actor.name}】(Lv.${actor.level}) 宣布加入行会【${pick.name}】！`, pick.color, now);
      continue;
    }

    // 2c. Grind in appropriate 1-46 map stage using real monster configs
    const stage = getGrowthStageForLevel(actor.level);
    const huntMapId = stage.mapIds[Math.floor(Math.random() * stage.mapIds.length)] || stage.primaryMapId;
    const huntMap = MAPS[huntMapId];
    if (!huntMap) continue;
    actor.mapId = huntMapId;
    actor.mapName = huntMap.name;
    actor.activity = 'grinding';

    const normalSpawns = huntMap.spawns.filter((sp) => {
      const mc = MONSTERS[sp.monsterId];
      return mc && mc.tier !== 'boss';
    });
    const pickSpawn = normalSpawns[Math.floor(Math.random() * normalSpawns.length)];
    const monCfg = pickSpawn ? MONSTERS[pickSpawn.monsterId] : undefined;
    if (!monCfg) continue;

    // Simulate 1-2 monster kills per active turn
    const killCnt = 1 + (Math.random() < 0.55 ? 1 : 0);
    const expGain = Math.round(monCfg.exp * killCnt * (actor.guildId ? 1.1 : 1.0));
    const goldGain = Math.round(
      (monCfg.goldMin + Math.random() * (monCfg.goldMax - monCfg.goldMin)) * killCnt * DROP_BALANCE.goldDropScale
    );
    const potionUsed = monCfg.level >= 28 ? 2 : 1;

    actor.kills += killCnt;
    actor.gold += goldGain;
    actor.potions = Math.max(0, actor.potions - potionUsed);
    state.metrics.totalGoldMinted += goldGain;

    if (actor.level < MAX_LEVEL) {
      actor.exp += expGain;
      const need = getBalanceExpForLevel(actor.level);
      if (actor.exp >= need) {
        actor.exp -= need;
        actor.level += 1;
        // Sync level into guild member roster
        if (actor.guildId) {
          const g = guilds.find((x) => x.id === actor.guildId);
          const gm = g?.members.find((x) => x.id === actor.id || x.name === actor.name);
          if (gm) gm.level = actor.level;
        }
        actor.lastAction = `在【${huntMap.name}】突破至 ${actor.level} 级！`;
        actor.lastActionAt = now;
        pushEcoLog(state, 'level', `【${actor.name}】(${actor.guildName}) 刻苦练级，升至 Lv.${actor.level}！`, '#ffd43b', now);
      } else {
        actor.lastAction = `在【${huntMap.name}】击杀 ${monCfg.name} (+${expGain}经验)`;
        actor.lastActionAt = now;
      }
    } else {
      actor.lastAction = `在【${huntMap.name}】打宝寻珍`;
      actor.lastActionAt = now;
    }

    // Roll real loot drops (using authentic drop rate!)
    if (Math.random() < 0.35) {
      const drops = rollMonsterDrops(monCfg, { dropMult: 1, playerLevel: actor.level, allowExtreme: true });
      for (const inst of drops) {
        const icfg = ITEMS[inst.configId];
        if (!icfg) continue;
        if (icfg.category === 'potion') {
          actor.potions += inst.count;
          continue;
        }
        if (icfg.category === 'scroll') continue;

        const upgraded = tryAiEquipUpgrade(state, actor, inst, now);
        if (upgraded) continue;

        const pts = getExtremePoints(inst);
        const worthListing =
          pts >= 1 ||
          icfg.rarity === 'woma' ||
          icfg.rarity === 'zuma' ||
          icfg.rarity === 'chiyue' ||
          icfg.rarity === 'legendary' ||
          icfg.category === 'book' ||
          icfg.isBlessOil ||
          icfg.isRepairOil ||
          icfg.isWomaHorn;

        if (worthListing) {
          const listing = listAiItemOnMarket(state, actor, inst, now);
          if (listing) {
            actor.activity = 'trading';
            actor.lastAction = `上架【${getDisplayItemName(inst)}】(${listing.totalPrice.toLocaleString()}金)`;
            if (pts >= EXTREME_ROLL_CONFIG.worldAnnounceMinPoints) {
              const msg = `逆天极品！江湖豪侠【${actor.name}】在【${huntMap.name}】爆出【${getDisplayItemName(inst)}】(+${pts}点)！`;
              cb.onWorldAnnounce('loot', `✦ ${msg}`, '#ff6bd6', 'gold');
              pushEcoLog(state, 'drop', msg, '#ff6bd6', now);
            } else if (pts >= 2 || icfg.rarity === 'zuma' || icfg.rarity === 'chiyue' || icfg.rarity === 'legendary') {
              pushEcoLog(
                state,
                'drop',
                `【${actor.name}】在${huntMap.name}获得【${getDisplayItemName(inst)}】，已挂牌 ${listing.totalPrice.toLocaleString()} 金币。`,
                pts > 0 ? '#66f0a8' : RARITY_COLORS[icfg.rarity],
                now
              );
            }
          }
        } else {
          // Sell trash normal gear to NPC
          const npcGold = Math.max(10, Math.floor(icfg.price * ECONOMY_CONFIG.npcSellRatio));
          actor.gold += npcGold;
          state.metrics.totalGoldMinted += npcGold;
        }
      }
    }
  }

  // 3. Off-map World BOSS guild rivalry (only when player is NOT on that map!)
  if (!siegeActive) {
    const tickMinutes = ECONOMY_CONFIG.aiEcoTickIntervalSec / 60;
    for (const br of state.bossTimers) {
      if (br.status !== 'alive') continue;
      if (br.mapId === currentPlayerMapId) continue; // Live MarfaScene handles BOSS when player is inside!
      const sch = BOSS_SCHEDULES.find((s) => s.id === br.scheduleId);
      if (!sch) continue;
      if (Math.random() < sch.aiHuntChancePerMin * tickMinutes) {
        const candidates = state.aiActors.filter((a) => a.level >= sch.minContestLevel && a.potions >= 4);
        if (candidates.length === 0) continue;
        // Favor guild squads for contested world BOSSes!
        const killer = candidates[Math.floor(Math.random() * candidates.length)];
        const monCfg = MONSTERS[br.monsterId];
        if (!monCfg) continue;

        // Rival guild skirmish flavor
        const rival = candidates.find((a) => a.guildId && killer.guildId && a.guildId !== killer.guildId);
        const respawnMs = Math.max(10_000, Math.round((sch.respawnSec * 1000) / Math.max(1, cb.bossRespawnMult)));
        br.status = 'dead';
        br.lastKilledAt = now;
        br.respawnAt = now + respawnMs;
        br.respawnDurationMs = respawnMs;
        br.lastKillerName = killer.name;
        br.lastKillerGuild = killer.guildName;
        br.lastKillerIsPlayer = false;
        br.preAnnounced = false;

        killer.bossKills += 1;
        killer.potions = Math.max(0, killer.potions - 6);
        killer.activity = 'boss_hunt';
        killer.mapId = br.mapId;
        killer.mapName = br.mapName;
        const bossGold = Math.round((monCfg.goldMin + Math.random() * (monCfg.goldMax - monCfg.goldMin)) * DROP_BALANCE.goldDropScale);
        killer.gold += bossGold;
        state.metrics.totalGoldMinted += bossGold;

        // Update guild kills if rival contested
        if (rival && killer.guildId) {
          const kg = guilds.find((x) => x.id === killer.guildId);
          if (kg) kg.kills += 1;
        }

        const drops = rollMonsterDrops(monCfg, { dropMult: 1, allowExtreme: true });
        const notableNames: string[] = [];
        for (const inst of drops) {
          const icfg = ITEMS[inst.configId];
          if (!icfg || icfg.category === 'potion' || icfg.category === 'scroll') continue;
          const pts = getExtremePoints(inst);
          const dName = getDisplayItemName(inst);
          if (icfg.rarity === 'zuma' || icfg.rarity === 'chiyue' || icfg.rarity === 'legendary' || pts >= 3 || icfg.isWomaHorn) {
            notableNames.push(dName);
          }
          if (!tryAiEquipUpgrade(state, killer, inst, now)) {
            listAiItemOnMarket(state, killer, inst, now);
          }
        }

        const contestNote = rival ? `（击退【${rival.guildName}】争夺）` : '';
        const dropNote = notableNames.length > 0 ? `，爆出【${notableNames.slice(0, 2).join('、')}】！` : '！';
        const announce = `江湖快报：【${killer.guildName}】${killer.name} 在【${br.mapName}】击杀 ${br.monsterName}${contestNote}${dropNote}`;
        killer.lastAction = `击杀【${br.monsterName}】${notableNames[0] ? `获${notableNames[0]}` : ''}`;
        killer.lastActionAt = now;

        pushEcoLog(state, 'boss', announce, '#ff9f43', now);
        if (br.tierLabel !== '精英' || notableNames.length > 0) {
          cb.onWorldAnnounce('system', `⚔ ${announce}`, '#ffae52');
        }
        break; // At most 1 off-map BOSS kill per tick
      }
    }
  }

  // 4. AI players browse and genuinely BUY from player's open stall!
  if (stallOpen && state.playerStall.length > 0) {
    for (let i = state.playerStall.length - 1; i >= 0; i--) {
      const listing = state.playerStall[i];
      listing.views += Math.random() < 0.55 ? 1 : 0;
      const cfg = ITEMS[listing.item.configId];
      if (!cfg) continue;
      const fair = computeFairMarketPrice(cfg, listing.item, getPriceMultiplier(state.priceIndex, listing.item.configId));
      listing.fairPrice = fair;
      const appeal = evaluateStallPriceAppeal(listing.totalPrice, fair);

      if (Math.random() < appeal.buyChancePerTick) {
        // Find a real AI buyer with enough gold (prefer matching class for equipment)
        const buyers = state.aiActors.filter(
          (a) =>
            a.gold >= listing.totalPrice &&
            (!cfg.reqClass || cfg.reqClass === a.playerClass || appeal.ratio <= 0.85)
        );
        if (buyers.length === 0) continue;
        const buyer = buyers[Math.floor(Math.random() * buyers.length)];

        const taxPaid = Math.max(1, Math.floor(listing.totalPrice * ECONOMY_CONFIG.marketTaxRate));
        const sabukShare = Math.floor(taxPaid * ECONOMY_CONFIG.marketTaxSabukShare);
        const goldSunk = taxPaid - sabukShare;
        const netGold = listing.totalPrice - taxPaid;

        buyer.gold -= listing.totalPrice;
        buyer.tradesCount += 1;
        buyer.activity = 'trading';
        buyer.lastAction = `从【${cb.playerName}】摊位购入【${getDisplayItemName(listing.item)}】`;
        buyer.lastActionAt = now;

        // If equipment is an upgrade, buyer equips it!
        tryAiEquipUpgrade(state, buyer, listing.item, now);

        state.playerStall.splice(i, 1);
        const pe = state.priceIndex[listing.item.configId];
        if (pe) {
          pe.tradedVolume += listing.item.count;
          pe.supplyCount = Math.max(0, pe.supplyCount - listing.item.count);
        }

        cb.onAddSabukTax(sabukShare);
        state.metrics.totalTaxCollected += taxPaid;
        state.metrics.totalGoldSunk += goldSunk;
        state.metrics.playerTradeEarned += netGold;
        state.metrics.totalMarketTrades += 1;

        pushTradeRecord(state, {
          timestamp: now,
          kind: 'stall_sell',
          buyerName: buyer.name,
          sellerName: cb.playerName,
          itemName: getDisplayItemName(listing.item),
          itemConfigId: listing.item.configId,
          rarity: cfg.rarity,
          isExtreme: listing.item.isExtreme,
          extremePoints: getExtremePoints(listing.item) || undefined,
          count: listing.item.count,
          totalPrice: listing.totalPrice,
          taxPaid,
          sabukTaxShare: sabukShare,
          goldSunk,
          involvesPlayer: true,
        });

        pushEcoLog(
          state,
          'trade',
          `【${buyer.name}】在你的摊位买走【${getDisplayItemName(listing.item)}】，成交 ${listing.totalPrice.toLocaleString()} 金币。`,
          '#66f0a8',
          now
        );

        cb.onPlayerStallSold(listing, buyer, netGold, taxPaid);
        break; // At most 1 stall sale per tick for natural pacing
      }
    }
  }

  // 5. Real AI-to-AI market transaction (keeps market fluid, drives real price history & trade logs!)
  if (state.marketListings.length > 6 && Math.random() < 0.28) {
    const idx = Math.floor(Math.random() * state.marketListings.length);
    const listing = state.marketListings[idx];
    const cfg = ITEMS[listing.item.configId];
    if (cfg && listing.totalPrice <= listing.fairPrice * 1.15) {
      const buyer = state.aiActors.find(
        (a) =>
          a.id !== listing.sellerId &&
          a.gold >= listing.totalPrice &&
          (!cfg.reqClass || cfg.reqClass === a.playerClass) &&
          a.level >= Math.max(1, cfg.reqLevel - 4)
      );
      if (buyer) {
        const taxPaid = Math.max(1, Math.floor(listing.totalPrice * ECONOMY_CONFIG.marketTaxRate));
        const sabukShare = Math.floor(taxPaid * ECONOMY_CONFIG.marketTaxSabukShare);
        const goldSunk = taxPaid - sabukShare;
        buyer.gold -= listing.totalPrice;
        buyer.tradesCount += 1;
        const seller = state.aiActors.find((a) => a.id === listing.sellerId);
        if (seller) {
          seller.gold += listing.totalPrice - taxPaid;
          seller.tradesCount += 1;
        }
        tryAiEquipUpgrade(state, buyer, listing.item, now);
        state.marketListings.splice(idx, 1);

        const pe = state.priceIndex[listing.item.configId];
        if (pe) {
          pe.tradedVolume += listing.item.count;
          pe.supplyCount = Math.max(0, pe.supplyCount - listing.item.count);
        }

        cb.onAddSabukTax(sabukShare);
        state.metrics.totalTaxCollected += taxPaid;
        state.metrics.totalGoldSunk += goldSunk;
        state.metrics.totalMarketTrades += 1;

        pushTradeRecord(state, {
          timestamp: now,
          kind: 'ai_trade',
          buyerName: buyer.name,
          sellerName: listing.sellerName,
          itemName: getDisplayItemName(listing.item),
          itemConfigId: listing.item.configId,
          rarity: cfg.rarity,
          isExtreme: listing.item.isExtreme,
          extremePoints: getExtremePoints(listing.item) || undefined,
          count: listing.item.count,
          totalPrice: listing.totalPrice,
          taxPaid,
          sabukTaxShare: sabukShare,
          goldSunk,
          involvesPlayer: false,
        });

        pushEcoLog(
          state,
          'trade',
          `交易成交：【${buyer.name}】以 ${listing.totalPrice.toLocaleString()} 金购入【${listing.sellerName}】的【${getDisplayItemName(listing.item)}】。`,
          '#8fd3ff',
          now
        );
      }
    }
  }

  // Keep minimal AI supply flowing when market runs low
  if (state.marketListings.length < 10) {
    const restockPool = ['sp_bless_oil', 'sp_repair_oil', 'pt_sun_l', 'wp_zhanma', 'wp_mozhang', 'wp_yinshe', 'hm_skull', 'rg_longzhi', 'rg_bojin'];
    const pickId = restockPool[Math.floor(Math.random() * restockPool.length)];
    const seller = state.aiActors[Math.floor(Math.random() * state.aiActors.length)];
    const inst = createItemInstance(pickId, pickId === 'pt_sun_l' ? 4 : 1, {
      allowExtreme: true,
      sourceTier: 'normal',
    });
    if (inst) listAiItemOnMarket(state, seller, inst, now);
  }

  state.metrics.aiTotalGold = state.aiActors.reduce((s, a) => s + a.gold, 0);
}

function tryAiEquipUpgrade(
  state: WorldEconomySaveData,
  actor: AiEcoActor,
  inst: ItemInstance,
  now: number
): boolean {
  const cfg = ITEMS[inst.configId];
  if (!cfg || actor.level < cfg.reqLevel) return false;
  if (cfg.reqClass && cfg.reqClass !== actor.playerClass) return false;
  if (cfg.category !== 'weapon' && cfg.category !== 'armor' && cfg.category !== 'helmet') return false;

  const newScore = scoreEquipmentForClass(cfg, inst, actor.playerClass);
  const pts = getExtremePoints(inst);

  if (cfg.category === 'weapon') {
    const curCfg = ITEMS[actor.weaponId];
    const curScore = curCfg
      ? scoreEquipmentForClass(curCfg, null, actor.playerClass) + actor.weaponExtreme * 14
      : 0;
    if (newScore > curScore) {
      const oldId = actor.weaponId;
      actor.weaponId = cfg.id;
      actor.weaponExtreme = pts;
      actor.gearScore = calcActorGearScore(actor);
      actor.activity = 'upgrading';
      actor.lastAction = `换上新武器【${getDisplayItemName(inst)}】！`;
      actor.lastActionAt = now;
      pushEcoLog(state, 'upgrade', `【${actor.name}】更换武器为【${getDisplayItemName(inst)}】(评分 ${actor.gearScore})！`, '#7ce8a8', now);
      // List replaced mid/high weapon back onto market!
      const oldCfg = ITEMS[oldId];
      if (oldCfg && oldCfg.rarity !== 'normal') {
        const oldInst = createItemInstance(oldId, 1);
        if (oldInst) listAiItemOnMarket(state, actor, oldInst, now);
      }
      return true;
    }
  } else if (cfg.category === 'armor') {
    const curCfg = ITEMS[actor.armorId];
    const curScore = curCfg ? scoreEquipmentForClass(curCfg, null, actor.playerClass) : 0;
    if (newScore > curScore) {
      const oldId = actor.armorId;
      actor.armorId = cfg.id;
      actor.gearScore = calcActorGearScore(actor);
      actor.activity = 'upgrading';
      actor.lastAction = `换上新战甲【${getDisplayItemName(inst)}】！`;
      actor.lastActionAt = now;
      pushEcoLog(state, 'upgrade', `【${actor.name}】换上【${getDisplayItemName(inst)}】(评分 ${actor.gearScore})！`, '#7ce8a8', now);
      const oldCfg = ITEMS[oldId];
      if (oldCfg && oldCfg.rarity !== 'normal') {
        const oldInst = createItemInstance(oldId, 1);
        if (oldInst) listAiItemOnMarket(state, actor, oldInst, now);
      }
      return true;
    }
  } else if (cfg.category === 'helmet') {
    const curCfg = actor.helmetId ? ITEMS[actor.helmetId] : undefined;
    const curScore = curCfg ? scoreEquipmentForClass(curCfg, null, actor.playerClass) : 0;
    if (newScore > curScore) {
      actor.helmetId = cfg.id;
      actor.gearScore = calcActorGearScore(actor);
      actor.activity = 'upgrading';
      actor.lastAction = `换上新头盔【${getDisplayItemName(inst)}】！`;
      actor.lastActionAt = now;
      return true;
    }
  }
  return false;
}
