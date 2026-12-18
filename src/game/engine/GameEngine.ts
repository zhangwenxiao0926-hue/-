import {
  AiEcoActor,
  BuffState,
  ChatChannel,
  ChatMessage,
  ComputedStats,
  EquipSlot,
  GameSettings,
  GuildData,
  HudSnapshot,
  ItemInstance,
  MapConfig,
  MapNpcDef,
  MarketListing,
  MinimapEntity,
  NameColor,
  PartyMember,
  PartySynergyInfo,
  PerformanceSnapshot,
  PkMode,
  PlayerClass,
  PlayerSaveData,
  QuestCompletionFeedback,
  SiegeBattleLogEntry,
  SiegeDurationMode,
  SiegeGuildStats,
  SiegeHistoryRecord,
  SiegeLeaderboardEntry,
  SiegeOrder,
  SiegePhase,
  SiegeState,
  SpecialEffect,
  TargetSnapshot,
  WorldBossRecord,
  WorldEconomySaveData,
} from '../types';
import {
  createItemInstance,
  genUid,
  getDisplayItemName,
  getExtremePoints,
  getItemSellPrice,
  getRepairCost,
  isEquipmentCategory,
  ITEMS,
} from '../config/items';
import { getSkillsByClass, SKILLS } from '../config/skills';
import { MAPS } from '../config/maps';
import { getBaseStatsForLevel, getExpForLevel, MAX_LEVEL, QUESTS } from '../config/quests';
import { MONSTERS } from '../config/monsters';
import {
  BOSS_SCHEDULES,
  computeFairMarketPrice,
  DEFAULT_GM_RATES,
  ECONOMY_CONFIG,
  GmDebugRates,
  PARTY_SYNERGY_CONFIG,
} from '../config/balance';
import { audio } from '../systems/audio';
import { clearAllSaves, LocalSingleplayerAdapter, saveCharacter } from '../systems/storage';
import {
  DURATION_PRESETS,
  evaluateGuildLeaderOrder,
  getGuildRespawnPos,
  getGuildStrategy,
  ORDER_LABELS,
  SIEGE_PHASE_LABELS,
  SIEGE_PHASE_ORDER,
  STRATEGY_META,
} from '../systems/siegeTactics';
import {
  getPriceMultiplier,
  hydrateWorldEconomy,
  listAiItemOnMarket,
  pushEcoLog,
  pushTradeRecord,
  recountSupply,
  rollMonsterDrops,
  runAiEcosystemTick,
  tickMarketPrices,
} from '../systems/worldEconomy';
import {
  evaluateEquipUpgrade,
  findBestEquipPrompt,
  reconcileOnboardingState,
  resolveQuestHint,
} from '../systems/onboarding';
import {
  EQUIP_SLOT_LABELS,
  evaluateEquipRestrictions,
  getEquippedWeight,
  getItemValuationInfo,
  getMaxEquipWeight,
  ItemValuationInfo,
} from '../systems/equipmentEval';

export interface SceneBridge {
  teleportToMap(mapId: string, x: number, y: number): void;
  castSkillById(skillId: string): void;
  randomTeleport(): void;
  pickupNearestLoot(): void;
  spawnMonsterGm(monsterId: string, count: number): void;
  dropItemOnGround(item: ItemInstance): void;
  onSiegeStateChanged(event: 'start' | 'phase' | 'end' | 'reset_gate'): void;
  revivePlayer(mode: boolean | 'camp'): void;
  summonPartyMemory(): void;
  updateDensity(): void;
  showFloatingText(text: string, color: string): void;
  walkToTile?(gx: number, gy: number, run?: boolean): void;
  onGuildOrderChanged?(guildId: string, order: SiegeOrder): void;
  onBossRespawned?(monsterId: string, mapId: string): void;
  onStallStateChanged?(open: boolean, title: string): void;
  clearSelectionTarget?(): void;
  suppressPointerInput?(ms?: number): void;
}

const DEFAULT_DURATION_MODE: SiegeDurationMode = 15;

function nowClock(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

export class GameEngine {
  public player: PlayerSaveData;
  public buffs: BuffState = {
    magicShieldUntil: 0,
    ghostShieldUntil: 0,
    holyArmorUntil: 0,
    stealthUntil: 0,
    poisonUntil: 0,
    paralyzedUntil: 0,
    fireSlashReadyUntil: 0,
  };
  public skillCooldownUntil: Record<string, number> = {};
  public reviveRingCdUntil = 0;
  public target: TargetSnapshot | null = null;
  public inSafeZone = true;
  public isDead = false;
  public activeNpc: MapNpcDef | null = null;
  public minimapEntities: MinimapEntity[] = [];
  public chat: ChatMessage[] = [];
  public party: PartyMember[] = [];
  public perf: PerformanceSnapshot = { fps: 60, monsterCount: 0, aiCount: 0, lootCount: 0, vfxCount: 0 };
  public summonInfo: { name: string; hp: number; maxHp: number; level: number } | null = null;
  public bannerAlert: { id: string; text: string; tone: 'gold' | 'crimson' | 'cyan' } | null = null;
  public siege: SiegeState;
  public economy: WorldEconomySaveData;
  public stallOpen = false;
  public gmRates: GmDebugRates = { ...DEFAULT_GM_RATES };
  public network = new LocalSingleplayerAdapter();
  public questCompletionFeedback: QuestCompletionFeedback | null = null;
  public liveQuestMonsterPos: { monsterId: string; x: number; y: number } | null = null;
  private preferredEquipUid: string | null = null;

  private scene: SceneBridge | null = null;
  private listeners = new Set<(snap: HudSnapshot) => void>();
  private lastEmit = 0;
  private saveTimer: number | null = null;
  private siegeTimer: number | null = null;
  private bannerTimeout: number | null = null;
  private leaderEvalCooldownSec = 0;
  private ecoTickAccumSec = 0;
  private priceTickAccumSec = 0;
  private enemiesInsideCastle = 0;
  private siegeHoldSecByGuild: Record<string, number> = {};
  private siegeKillsByGuild: Record<string, number> = {};
  private siegeDeathsByGuild: Record<string, number> = {};
  private siegeGateDmgByGuild: Record<string, number> = {};
  private lbMap = new Map<string, SiegeLeaderboardEntry>();
  private lastGateAlertAt = 0;
  private cachedStats: ComputedStats | null = null;
  private statsDirty = true;
  private cachedGhostActive = false;
  private cachedHolyActive = false;
  private cachedStatsLevel = -1;
  private cachedStatsOwner = false;
  private cachedPartySynergy: PartySynergyInfo | null = null;
  private partySynergyDirty = true;
  private chatVersion = 0;
  private cachedChatVersion = -1;
  private cachedChatTail: ChatMessage[] = [];
  private purchaseBusy = false;
  private recentlyPurchasedListingIds = new Set<string>();

  constructor(initialSave: PlayerSaveData) {
    this.player = structuredClone(initialSave);
    if (!Array.isArray(this.player.siegeHistory)) this.player.siegeHistory = [];
    reconcileOnboardingState(this.player);
    this.economy = hydrateWorldEconomy(this.player.worldEconomy, this.player.guilds, this.player.name);
    const ownerId = this.player.sabukOwnerGuildId || 'guild_ironblood';
    const ownerGuild = this.player.guilds.find((g) => g.id === ownerId);
    const preset = DURATION_PRESETS[DEFAULT_DURATION_MODE];
    const initOrders: Record<string, SiegeOrder> = {};
    for (const g of this.player.guilds) {
      initOrders[g.id] = g.id === ownerId ? 'defend_gate' : 'rally_camp';
    }
    this.siege = {
      active: false,
      phase: 'idle',
      phaseLabel: SIEGE_PHASE_LABELS.idle,
      durationMode: DEFAULT_DURATION_MODE,
      remainingSec: 0,
      totalSec: preset.totalSec,
      elapsedSec: 0,
      gateHp: preset.gateMaxHp,
      gateMaxHp: preset.gateMaxHp,
      gateBroken: false,
      gateMilestonesHit: [],
      ownerGuildId: ownerId,
      ownerLeaderName: ownerGuild?.leaderName || '铁血战魂',
      occupyingGuildId: ownerId,
      palaceContestStatus: 'secure',
      capturingGuildId: null,
      captureProgress: 100,
      palaceCounts: {},
      participatingGuildIds: this.player.guilds.map((g) => g.id),
      guildOrders: initOrders,
      manualOrders: {},
      guildStats: this.buildIdleGuildStats(ownerId, initOrders),
      leaderboard: [],
      battleLog: [],
      activeAiCount: 0,
      activeSummonCount: 0,
      targetAiCount: this.player.settings.siegeAiTarget ?? 76,
      history: [...this.player.siegeHistory],
      playerSiegeKills: 0,
      playerSiegeDeaths: 0,
      playerGateDamage: 0,
      playerPalaceSec: 0,
      taxPool: this.player.sabukTaxPool ?? 185000,
      lastClaimTime: 0,
      scheduledHour: 20,
    };

    this.party = [
      {
        id: this.player.id,
        name: this.player.name,
        playerClass: this.player.playerClass,
        level: this.player.level,
        hp: this.player.hp,
        maxHp: this.computeStats().maxHp,
        isLeader: true,
        isPlayer: true,
      },
    ];

    audio.setVolumes(this.player.settings.bgmVolume, this.player.settings.sfxVolume, this.player.settings.muted);

    this.addChat('system', `欢迎回到《玛法·沙城争霸》1.76复古版！左键行走/攻击/对话，右键奔跑，F1-F8施法，1-6喝药。`, '#f2c14e');
    this.addChat('system', `当前沙巴克占领行会：【${this.getGuildName(this.siege.ownerGuildId)}】。按 G 键可随时加入行会或立即开启沙巴克攻城战！`, '#8fd3ff');

    this.saveTimer = window.setInterval(() => {
      this.saveNow();
    }, 15000);

    this.siegeTimer = window.setInterval(() => {
      this.tickSiegeSecond();
    }, 1000);
  }

  public destroy() {
    if (this.saveTimer !== null) clearInterval(this.saveTimer);
    if (this.siegeTimer !== null) clearInterval(this.siegeTimer);
    if (this.bannerTimeout !== null) clearTimeout(this.bannerTimeout);
    this.saveNow();
    audio.playBgm('none');
  }

  public attachScene(bridge: SceneBridge | null) {
    this.scene = bridge;
  }

  public subscribe(fn: (snap: HudSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => this.listeners.delete(fn);
  }

  public emit(force = false) {
    const now = performance.now();
    if (!force && now - this.lastEmit < 180) return;
    this.lastEmit = now;
    const snap = this.getSnapshot();
    for (const fn of this.listeners) fn(snap);
  }

  public invalidateStats() {
    this.statsDirty = true;
  }

  public saveNow() {
    this.player.sabukOwnerGuildId = this.siege.ownerGuildId;
    this.player.sabukTaxPool = this.siege.taxPool;
    this.player.siegeHistory = this.siege.history.slice(0, 20);
    this.player.worldEconomy = this.economy;
    saveCharacter(this.player);
  }

  private buildIdleGuildStats(ownerId: string, orders: Record<string, SiegeOrder>): SiegeGuildStats[] {
    return this.player.guilds.map((g) => {
      const strat = getGuildStrategy(g);
      const roster = g.rosterSize || 24;
      const w = STRATEGY_META[strat].classWeights;
      const warriors = Math.round(roster * w.warrior);
      const mages = Math.round(roster * w.mage);
      const taoists = Math.max(1, roster - warriors - mages);
      const ord = orders[g.id] || (g.id === ownerId ? 'defend_gate' : 'rally_camp');
      return {
        guildId: g.id,
        guildName: g.name,
        color: g.color,
        leaderName: g.leaderName,
        strategy: strat,
        strategyLabel: STRATEGY_META[strat].label,
        order: ord,
        orderLabel: ORDER_LABELS[ord],
        totalCount: roster,
        aliveCount: roster,
        deadCount: 0,
        retreatingCount: 0,
        warriors,
        mages,
        taoists,
        summonsAlive: 0,
        palaceCount: 0,
        siegeKills: 0,
        siegeDeaths: 0,
        gateDamage: 0,
        holdSeconds: 0,
        isDefender: g.id === ownerId,
        isManualOrder: false,
      };
    });
  }

  public getMapConfig(): MapConfig {
    return MAPS[this.player.mapId] || MAPS.ginkgo_valley;
  }

  public getGuild(id: string | null): GuildData | undefined {
    if (!id) return undefined;
    return this.player.guilds.find((g) => g.id === id);
  }

  public getGuildName(id: string | null): string {
    return this.getGuild(id)?.name || '无';
  }

  public isSabukOwnerMember(): boolean {
    return !!this.player.guildId && this.player.guildId === this.siege.ownerGuildId;
  }

  public getPlayerNameColor(): NameColor {
    if (this.player.pkPoints >= 200) return 'red';
    if (this.player.pkPoints >= 60 || Date.now() < this.player.grayUntil) return 'gray';
    return 'white';
  }

  public computeStats(): ComputedStats {
    const p = this.player;
    const now = Date.now();
    const ghostActive = now < this.buffs.ghostShieldUntil;
    const holyActive = now < this.buffs.holyArmorUntil;
    const isOwner = this.isSabukOwnerMember();
    if (
      !this.statsDirty &&
      this.cachedStats &&
      ghostActive === this.cachedGhostActive &&
      holyActive === this.cachedHolyActive &&
      p.level === this.cachedStatsLevel &&
      isOwner === this.cachedStatsOwner
    ) {
      return this.cachedStats;
    }

    const base = getBaseStatsForLevel(p.playerClass, p.level);
    let maxHp = base.hp;
    let maxMp = base.mp;
    let dcMin = base.dcMin;
    let dcMax = base.dcMax;
    let mcMin = base.mcMin;
    let mcMax = base.mcMax;
    let scMin = base.scMin;
    let scMax = base.scMax;
    let acMin = base.acMin;
    let acMax = base.acMax;
    let macMin = base.macMin;
    let macMax = base.macMax;
    let luck = 0;
    let accuracy = 5 + Math.floor(p.level * 0.25);
    let agility = 5 + Math.floor(p.level * 0.15);
    let currentWeight = 0;
    let equippedWeight = 0;
    const activeEffects: SpecialEffect[] = [];
    const setCounts: Record<string, number> = {};

    const slots = Object.values(p.equipment);
    for (const inst of slots) {
      if (!inst) continue;
      const cfg = ITEMS[inst.configId];
      if (!cfg) continue;
      currentWeight += cfg.weight;
      equippedWeight += cfg.weight;
      // Broken gear (dura === 0) grants only 25% stats
      const factor = inst.maxDura > 1 && inst.dura <= 0 ? 0.25 : 1;
      const st = cfg.stats;
      if (st) {
        dcMin += Math.floor((st.dcMin ?? 0) * factor);
        dcMax += Math.floor((st.dcMax ?? 0) * factor);
        mcMin += Math.floor((st.mcMin ?? 0) * factor);
        mcMax += Math.floor((st.mcMax ?? 0) * factor);
        scMin += Math.floor((st.scMin ?? 0) * factor);
        scMax += Math.floor((st.scMax ?? 0) * factor);
        acMin += Math.floor((st.acMin ?? 0) * factor);
        acMax += Math.floor((st.acMax ?? 0) * factor);
        macMin += Math.floor((st.macMin ?? 0) * factor);
        macMax += Math.floor((st.macMax ?? 0) * factor);
        maxHp += Math.floor((st.hpBonus ?? 0) * factor);
        maxMp += Math.floor((st.mpBonus ?? 0) * factor);
        accuracy += st.accuracy ?? 0;
        agility += st.agility ?? 0;
      }
      luck += inst.luck ?? 0;
      if (inst.bonus) {
        dcMin += inst.bonus.dcMin ?? 0;
        dcMax += inst.bonus.dcMax ?? 0;
        mcMin += inst.bonus.mcMin ?? 0;
        mcMax += inst.bonus.mcMax ?? 0;
        scMin += inst.bonus.scMin ?? 0;
        scMax += inst.bonus.scMax ?? 0;
        acMin += inst.bonus.acMin ?? 0;
        acMax += inst.bonus.acMax ?? 0;
        macMin += inst.bonus.macMin ?? 0;
        macMax += inst.bonus.macMax ?? 0;
        accuracy += inst.bonus.accuracy ?? 0;
        agility += inst.bonus.agility ?? 0;
      }
      if (cfg.specialEffect && !activeEffects.includes(cfg.specialEffect)) {
        activeEffects.push(cfg.specialEffect);
      }
      if (cfg.setName) {
        setCounts[cfg.setName] = (setCounts[cfg.setName] || 0) + 1;
      }
    }

    // Set bonuses
    const activeSetBonuses: string[] = [];
    for (const [setName, count] of Object.entries(setCounts)) {
      if (setName === '记忆套装' && count >= 4) {
        activeSetBonuses.push('记忆套装(4/4)：天地合一可用');
      } else if (count >= 3) {
        if (setName.includes('圣战')) {
          dcMax += 8; maxHp += 90;
          activeSetBonuses.push(`${setName}(${count})：攻击+8 生命+90`);
        } else if (setName.includes('法神')) {
          mcMax += 8; maxMp += 110;
          activeSetBonuses.push(`${setName}(${count})：魔法+8 魔法值+110`);
        } else if (setName.includes('天尊')) {
          scMax += 8; maxHp += 60; maxMp += 70;
          activeSetBonuses.push(`${setName}(${count})：道术+8 双值加成`);
        } else if (setName.includes('祖玛')) {
          dcMax += 4; mcMax += 4; scMax += 4; maxHp += 45;
          activeSetBonuses.push(`${setName}(${count})：主属性+4 生命+45`);
        } else if (setName.includes('沃玛')) {
          dcMax += 2; mcMax += 2; scMax += 2; maxHp += 25;
          activeSetBonuses.push(`${setName}(${count})：主属性+2 生命+25`);
        }
      }
    }

    // Passive skills
    const warBasic = this.getSkillLevel('war_basic');
    if (warBasic > 0) {
      accuracy += warBasic * 2;
      dcMax += warBasic * 2;
    }
    const taoSpirit = this.getSkillLevel('tao_spirit');
    if (taoSpirit > 0) {
      accuracy += taoSpirit * 2;
      scMax += taoSpirit * 2;
    }

    // Active buffs
    if (ghostActive) {
      const lv = Math.max(1, this.getSkillLevel('tao_ghost'));
      macMin += 3 + lv * 2;
      macMax += 6 + lv * 3;
    }
    if (holyActive) {
      const lv = Math.max(1, this.getSkillLevel('tao_armor'));
      acMin += 3 + lv * 2;
      acMax += 6 + lv * 3;
    }

    // Sabuk owner prestige bonus
    if (isOwner) {
      maxHp += 30;
      dcMax += 2;
      mcMax += 2;
      scMax += 2;
    }

    // Bag weight
    for (const it of p.inventory) {
      if (!it) continue;
      const cfg = ITEMS[it.configId];
      if (cfg) currentWeight += cfg.weight * Math.min(it.count, 10);
    }

    const res: ComputedStats = {
      maxHp,
      maxMp,
      dcMin,
      dcMax: Math.max(dcMin, dcMax),
      mcMin,
      mcMax: Math.max(mcMin, mcMax),
      scMin,
      scMax: Math.max(scMin, scMax),
      acMin,
      acMax: Math.max(acMin, acMax),
      macMin,
      macMax: Math.max(macMin, macMax),
      luck: Math.min(9, luck),
      accuracy,
      agility,
      maxWeight: base.maxWeight + 120,
      currentWeight,
      equippedWeight,
      maxEquipWeight: base.maxWeight,
      attackSpeedMs: p.playerClass === 'warrior' ? 620 : 720,
      activeEffects,
      activeSetBonuses,
    };
    this.cachedStats = res;
    this.statsDirty = false;
    this.cachedGhostActive = ghostActive;
    this.cachedHolyActive = holyActive;
    this.cachedStatsLevel = p.level;
    this.cachedStatsOwner = isOwner;
    return res;
  }

  public hasFullMemorySet(): boolean {
    let count = 0;
    for (const inst of Object.values(this.player.equipment)) {
      if (inst && ITEMS[inst.configId]?.setName === '记忆套装') count++;
    }
    return count >= 4;
  }

  public rollDamageRange(min: number, max: number, luck: number): number {
    if (max <= min) return min;
    // Authentic Legend luck 9 = guaranteed max damage!
    if (luck >= 9) return max;
    const maxChance = Math.max(0, luck) * 0.1;
    if (Math.random() < maxChance) return max;
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  public getSkillLevel(skillId: string): number {
    return this.player.skills.find((s) => s.skillId === skillId)?.level ?? 0;
  }

  public trainSkill(skillId: string, amount = 1) {
    const entry = this.player.skills.find((s) => s.skillId === skillId);
    const cfg = SKILLS[skillId];
    if (!entry || !cfg || entry.level >= cfg.maxLevel) return;
    entry.proficiency += amount;
    const need = cfg.trainNeeds[Math.max(0, entry.level - 1)] || 200;
    if (entry.proficiency >= need) {
      entry.proficiency = 0;
      entry.level += 1;
      this.addChat('system', `恭喜！你的技能【${cfg.name}】修炼至第 ${entry.level} 级！`, '#f2c14e');
      audio.playLevelUp();
      this.scene?.showFloatingText(`${cfg.name} Lv.${entry.level}!`, '#ffd43b');
    }
  }

  public triggerBanner(text: string, tone: 'gold' | 'crimson' | 'cyan' = 'gold', durationMs = 4800) {
    this.bannerAlert = { id: genUid('bn'), text, tone };
    if (this.bannerTimeout !== null) clearTimeout(this.bannerTimeout);
    this.bannerTimeout = window.setTimeout(() => {
      this.bannerAlert = null;
      this.emit(true);
    }, durationMs);
    this.emit(true);
  }

  public addChat(channel: ChatChannel, text: string, color?: string, sender?: string) {
    this.chat.push({
      id: genUid('msg'),
      channel,
      sender,
      text,
      timestamp: nowClock(),
      color,
    });
    if (this.chat.length > 140) this.chat.shift();
    this.chatVersion++;
    this.emit();
  }

  public sendPlayerChat(channel: ChatChannel, rawText: string) {
    const text = rawText.trim();
    if (!text) return;
    if (channel === 'guild' && !this.player.guildId) {
      this.addChat('system', '你尚未加入任何行会，无法在行会频道发言。', '#f28b82');
      return;
    }
    const senderPrefix = channel === 'guild' ? `[${this.getGuildName(this.player.guildId)}] ${this.player.name}` : this.player.name;
    this.addChat(channel, text, channel === 'guild' ? '#7ce8a8' : '#f2ead8', senderPrefix);

    // Occasional lively AI guildmate reply
    if (channel === 'guild' && this.player.guildId) {
      const g = this.getGuild(this.player.guildId);
      const mate = g?.members.find((m) => !m.isPlayer && m.online);
      if (mate) {
        const replies = [
          '收到！兄弟们药水补齐，随时准备集结沙巴克！',
          '我在盟重土城药店，待会儿一起下猪七打白野猪。',
          '沙城之战全靠兄弟齐心，冲就完了！',
          '道士记得给前排战士上防魔和加血！',
        ];
        window.setTimeout(() => {
          this.addChat('guild', replies[Math.floor(Math.random() * replies.length)], '#7ce8a8', `[${g!.name}] ${mate.name}`);
        }, 900 + Math.random() * 1200);
      }
    }
  }

  // ==================== EXP & Leveling ====================
  public gainExp(amount: number) {
    if (amount <= 0) return;
    if (this.player.level >= MAX_LEVEL) {
      this.addChat('system', `已达当前版本最高等级 ${MAX_LEVEL} 级。`, '#b5a890');
      return;
    }
    this.player.exp += amount;
    let leveled = false;
    while (this.player.level < MAX_LEVEL) {
      const need = getExpForLevel(this.player.level);
      if (this.player.exp >= need) {
        this.player.exp -= need;
        this.player.level += 1;
        leveled = true;
      } else {
        break;
      }
    }
    if (leveled) {
      this.invalidateStats();
      const stats = this.computeStats();
      this.player.hp = stats.maxHp;
      this.player.mp = stats.maxMp;
      this.syncPlayerInGuildAndParty();
      reconcileOnboardingState(this.player);
      if (!this.preferredEquipUid) {
        const upg = findBestEquipPrompt(this.player);
        if (upg) this.preferredEquipUid = upg.item.uid;
      }
      audio.playLevelUp();
      this.addChat('system', `★ 升级啦！你升到了 ${this.player.level} 级，生命值与魔法值已完全恢复！`, '#ffd43b');
      this.scene?.showFloatingText(`LEVEL UP! ${this.player.level}级`, '#ffd43b');
      this.saveNow();
    }
    this.emit();
  }

  public syncPlayerInGuildAndParty() {
    const stats = this.computeStats();
    const pm = this.party.find((m) => m.isPlayer);
    if (pm) {
      pm.level = this.player.level;
      pm.hp = this.player.hp;
      pm.maxHp = stats.maxHp;
    }
    if (this.player.guildId) {
      const g = this.getGuild(this.player.guildId);
      const gm = g?.members.find((m) => m.isPlayer);
      if (gm) gm.level = this.player.level;
    }
  }

  // ==================== Inventory & Equipment ====================
  public canAddItem(inst: ItemInstance): { ok: boolean; reason?: string } {
    const cfg = ITEMS[inst.configId];
    if (!cfg) return { ok: false, reason: '无效物品配置' };
    const inv = this.player.inventory;

    if (cfg.stackable) {
      const maxS = cfg.maxStack ?? 99;
      let capacity = 0;
      for (const slot of inv) {
        if (!slot) {
          capacity += maxS;
        } else if (slot.configId === inst.configId && slot.count < maxS) {
          capacity += maxS - slot.count;
        }
        if (capacity >= inst.count) return { ok: true };
      }
      return {
        ok: false,
        reason: `背包空间不足，无法完整放入 ${inst.count} 个【${cfg.name}】（请先清理背包或存入仓库）。`,
      };
    }

    const hasEmpty = inv.some((s) => s === null);
    if (!hasEmpty) {
      return { ok: false, reason: '背包已满（40/40），请先清理背包或存入仓库！' };
    }
    return { ok: true };
  }

  public addItem(inst: ItemInstance): boolean {
    const cfg = ITEMS[inst.configId];
    if (!cfg) return false;
    const spaceCheck = this.canAddItem(inst);
    if (!spaceCheck.ok) {
      this.addChat('system', spaceCheck.reason || '背包已满！请先清理或存入仓库。', '#f28b82');
      this.emit(true);
      return false;
    }

    const inv = this.player.inventory;

    if (cfg.stackable) {
      const maxS = cfg.maxStack ?? 99;
      let remaining = inst.count;
      for (let i = 0; i < inv.length && remaining > 0; i++) {
        const slot = inv[i];
        if (slot && slot.configId === inst.configId && slot.count < maxS) {
          const take = Math.min(remaining, maxS - slot.count);
          slot.count += take;
          if (inst.locked) slot.locked = true;
          remaining -= take;
        }
      }
      while (remaining > 0) {
        const emptyIdx = inv.findIndex((s) => s === null);
        if (emptyIdx === -1) break;
        const take = Math.min(remaining, maxS);
        const created = createItemInstance(inst.configId, take);
        if (created && inst.locked) created.locked = true;
        inv[emptyIdx] = created;
        remaining -= take;
      }
      this.invalidateStats();
      this.emit(true);
      return true;
    }

    const emptyIdx = inv.findIndex((s) => s === null);
    if (emptyIdx === -1) return false;
    inv[emptyIdx] = inst;
    if (isEquipmentCategory(cfg.category) && evaluateEquipUpgrade(this.player, inst)) {
      this.preferredEquipUid = inst.uid;
    }
    this.invalidateStats();
    this.emit(true);
    return true;
  }

  public countItem(configId: string): number {
    return this.player.inventory.reduce((acc, s) => (s && s.configId === configId ? acc + s.count : acc), 0);
  }

  public consumeItemByConfig(configId: string, count = 1): boolean {
    if (this.countItem(configId) < count) return false;
    let rem = count;
    for (let i = 0; i < this.player.inventory.length && rem > 0; i++) {
      const s = this.player.inventory[i];
      if (s && s.configId === configId) {
        const take = Math.min(rem, s.count);
        s.count -= take;
        rem -= take;
        if (s.count <= 0) this.player.inventory[i] = null;
      }
    }
    this.invalidateStats();
    this.emit(true);
    return true;
  }

  public useInventorySlot(slotIdx: number) {
    const inst = this.player.inventory[slotIdx];
    if (!inst) return;
    const cfg = ITEMS[inst.configId];
    if (!cfg) return;

    if (this.isDead) {
      this.addChat('system', '死亡状态下无法使用物品。', '#f28b82');
      return;
    }

    if (isEquipmentCategory(cfg.category)) {
      this.equipFromBag(slotIdx);
      return;
    }

    if (cfg.category === 'potion') {
      const stats = this.computeStats();
      if (cfg.healHp) {
        this.player.hp = Math.min(stats.maxHp, this.player.hp + cfg.healHp);
        this.scene?.showFloatingText(`+${cfg.healHp} HP`, '#56e088');
      }
      if (cfg.healMp) {
        this.player.mp = Math.min(stats.maxMp, this.player.mp + cfg.healMp);
        this.scene?.showFloatingText(`+${cfg.healMp} MP`, '#66b8ff');
      }
      audio.playPotion();
      inst.count -= 1;
      if (inst.count <= 0) this.player.inventory[slotIdx] = null;
      this.invalidateStats();
      this.syncPlayerInGuildAndParty();
      this.emit(true);
      return;
    }

    if (cfg.category === 'scroll') {
      const mapCfg = this.getMapConfig();
      if (cfg.scrollType === 'random') {
        if (!mapCfg.allowRandomScroll) {
          this.addChat('system', `【${mapCfg.name}】禁止使用随机传送卷！`, '#f28b82');
          return;
        }
        inst.count -= 1;
        if (inst.count <= 0) this.player.inventory[slotIdx] = null;
        this.invalidateStats();
        this.scene?.randomTeleport();
        audio.playPortal();
        this.emit(true);
        return;
      }
      if (cfg.scrollType === 'home') {
        inst.count -= 1;
        if (inst.count <= 0) this.player.inventory[slotIdx] = null;
        this.invalidateStats();
        this.scene?.teleportToMap(mapCfg.homeMapId, mapCfg.homeX, mapCfg.homeY);
        audio.playPortal();
        this.addChat('system', `使用回城卷，已返回【${MAPS[mapCfg.homeMapId]?.name || '主城'}】。`, '#8fd3ff');
        this.emit(true);
        return;
      }
    }

    if (cfg.category === 'book' && cfg.skillId) {
      const sk = SKILLS[cfg.skillId];
      if (!sk) return;
      if (sk.playerClass !== this.player.playerClass) {
        this.addChat('system', `职业不符！只有对应职业才能修炼【${sk.name}】。`, '#f28b82');
        return;
      }
      if (this.player.level < sk.reqLevel) {
        this.addChat('system', `等级不足！学习【${sk.name}】需要 ${sk.reqLevel} 级。`, '#f28b82');
        return;
      }
      if (this.getSkillLevel(sk.id) > 0) {
        this.addChat('system', `你已经学会了【${sk.name}】。`, '#d9c598');
        return;
      }
      this.player.skills.push({ skillId: sk.id, level: 1, proficiency: 0 });
      // Auto-bind to first empty F1-F8 slot if active skill
      if (sk.type !== 'passive') {
        const emptyF = this.player.quickSkills.findIndex((q) => !q);
        if (emptyF >= 0) this.player.quickSkills[emptyF] = sk.id;
      }
      inst.count -= 1;
      if (inst.count <= 0) this.player.inventory[slotIdx] = null;
      this.invalidateStats();
      audio.playLevelUp();
      this.addChat('system', `领悟成功！你学会了新技能【${sk.name}】！`, '#ffd43b');
      this.scene?.showFloatingText(`习得 ${sk.name}`, '#ffd43b');
      this.saveNow();
      this.emit(true);
      return;
    }

    if (cfg.isBlessOil) {
      const wp = this.player.equipment.weapon;
      if (!wp) {
        this.addChat('system', '请先佩戴武器再使用祝福油！', '#f28b82');
        return;
      }
      if (wp.luck >= 7) {
        this.addChat('system', '当前武器幸运值已达祝福油上限 (+7)！', '#ffd43b');
        return;
      }
      inst.count -= 1;
      if (inst.count <= 0) this.player.inventory[slotIdx] = null;
      const roll = Math.random();
      const successRate = Math.max(0.18, 0.72 - wp.luck * 0.09);
      if (roll < successRate) {
        wp.luck += 1;
        audio.playRareDrop();
        this.addChat('system', `★ 武器获得祝福！【${getDisplayItemName(wp)}】幸运 +${wp.luck}！`, '#ffd43b');
        this.scene?.showFloatingText(`幸运 +${wp.luck}!`, '#ffd43b');
      } else if (roll < successRate + 0.14 && wp.luck > 0) {
        wp.luck -= 1;
        this.addChat('system', `武器被轻微诅咒，【${getDisplayItemName(wp)}】幸运降至 +${wp.luck}。`, '#f28b82');
      } else {
        this.addChat('system', '祝福油无效，武器没有发生变化。', '#b5a890');
      }
      this.invalidateStats();
      this.emit(true);
      return;
    }

    if (cfg.isRepairOil) {
      let repaired = 0;
      for (const eq of Object.values(this.player.equipment)) {
        if (eq && eq.dura < eq.maxDura) {
          eq.dura = eq.maxDura;
          repaired++;
        }
      }
      if (repaired === 0) {
        this.addChat('system', '全身装备耐久已满，无需使用修复神水。', '#b5a890');
        return;
      }
      inst.count -= 1;
      if (inst.count <= 0) this.player.inventory[slotIdx] = null;
      this.invalidateStats();
      audio.playHeal();
      this.addChat('system', `使用修复神水，特修了全身 ${repaired} 件装备！`, '#66e0c2');
      this.emit(true);
    }
  }

  public useQuickPotion(quickIdx: number) {
    const configId = this.player.quickPotions[quickIdx];
    if (!configId) return;
    const bagIdx = this.player.inventory.findIndex((s) => s && s.configId === configId);
    if (bagIdx === -1) {
      this.addChat('system', `快捷栏【${ITEMS[configId]?.name || '药品'}】已耗尽！`, '#f28b82');
      return;
    }
    this.useInventorySlot(bagIdx);
  }

  public bindQuickPotion(quickIdx: number, configId: string | null) {
    if (quickIdx < 0 || quickIdx >= 6) return;
    this.player.quickPotions[quickIdx] = configId;
    this.emit(true);
  }

  public bindQuickSkill(quickIdx: number, skillId: string | null) {
    if (quickIdx < 0 || quickIdx >= 8) return;
    this.player.quickSkills[quickIdx] = skillId;
    this.emit(true);
  }

  public toggleInventoryLock(slotIdx: number): boolean {
    const inst = this.player.inventory[slotIdx];
    if (!inst) return false;
    inst.locked = !inst.locked;
    this.addChat(
      'system',
      inst.locked
        ? `已锁定【${getDisplayItemName(inst)}】（锁定后不可出售、丢弃或上架摆摊）。`
        : `已解锁【${getDisplayItemName(inst)}】。`,
      inst.locked ? '#ffd43b' : '#d9c598'
    );
    this.saveNow();
    this.emit(true);
    return inst.locked;
  }

  public toggleEquipmentLock(slot: EquipSlot): boolean {
    const inst = this.player.equipment[slot];
    if (!inst) return false;
    inst.locked = !inst.locked;
    this.addChat(
      'system',
      inst.locked
        ? `已锁定【${EQUIP_SLOT_LABELS[slot]} · ${getDisplayItemName(inst)}】。`
        : `已解锁【${EQUIP_SLOT_LABELS[slot]} · ${getDisplayItemName(inst)}】。`,
      inst.locked ? '#ffd43b' : '#d9c598'
    );
    this.saveNow();
    this.emit(true);
    return inst.locked;
  }

  public equipFromBag(slotIdx: number, preferredSlot?: EquipSlot): boolean {
    const inst = this.player.inventory[slotIdx];
    if (!inst) return false;
    const cfg = ITEMS[inst.configId];
    if (!cfg || !isEquipmentCategory(cfg.category)) return false;

    const stats = this.computeStats();
    const check = evaluateEquipRestrictions(this.player, stats, inst, preferredSlot);
    if (!check.canEquip) {
      this.addChat(
        'system',
        `无法穿戴【${getDisplayItemName(inst)}】：${check.reasons.join('；')}。`,
        '#f28b82'
      );
      return false;
    }

    let targetSlot: EquipSlot | null = null;
    if (preferredSlot && check.candidateSlots.includes(preferredSlot)) {
      targetSlot = preferredSlot;
    } else if (check.candidateSlots.length === 1) {
      targetSlot = check.candidateSlots[0];
    } else if (check.candidateSlots.length === 2) {
      const [slotL, slotR] = check.candidateSlots;
      if (!this.player.equipment[slotL]) targetSlot = slotL;
      else if (!this.player.equipment[slotR]) targetSlot = slotR;
      else {
        this.addChat(
          'system',
          `【${EQUIP_SLOT_LABELS[slotL]}】与【${EQUIP_SLOT_LABELS[slotR]}】均已佩戴装备，请在背包中选择要替换的左/右槽位！`,
          '#ffd43b'
        );
        return false;
      }
    }

    if (!targetSlot) return false;

    // Re-check exact slot weight delta when resolved
    const prev = this.player.equipment[targetSlot] ?? null;
    const prevWeight = prev ? (ITEMS[prev.configId]?.weight ?? 0) : 0;
    const curEquippedWeight = getEquippedWeight(this.player);
    const maxEquipWeight = getMaxEquipWeight(this.player);
    const nextEquipW = curEquippedWeight - prevWeight + cfg.weight;
    if (nextEquipW > maxEquipWeight) {
      this.addChat(
        'system',
        `无法穿戴【${getDisplayItemName(inst)}】：穿戴负重不足（更换后 ${nextEquipW} / 腕力上限 ${maxEquipWeight}）。`,
        '#f28b82'
      );
      return false;
    }

    this.player.equipment[targetSlot] = inst;
    this.player.inventory[slotIdx] = prev;
    if (this.preferredEquipUid === inst.uid) {
      this.preferredEquipUid = null;
    }
    reconcileOnboardingState(this.player);
    this.invalidateStats();
    audio.playSword(false);
    if (check.isDualSlot) {
      this.addChat(
        'system',
        `已佩戴【${getDisplayItemName(inst)}】至【${EQUIP_SLOT_LABELS[targetSlot]}】${
          prev ? `（替换下【${getDisplayItemName(prev)}】）` : ''
        }。`,
        '#7ce8a8'
      );
    }
    this.saveNow();
    this.emit(true);
    return true;
  }

  public unequipSlot(slot: EquipSlot) {
    const inst = this.player.equipment[slot];
    if (!inst) return;
    const emptyIdx = this.player.inventory.findIndex((s) => s === null);
    if (emptyIdx === -1) {
      this.addChat('system', '背包已满，无法卸下装备。', '#f28b82');
      return;
    }
    this.player.inventory[emptyIdx] = inst;
    delete this.player.equipment[slot];
    this.invalidateStats();
    this.emit(true);
  }

  public dropInventorySlot(slotIdx: number): boolean {
    const inst = this.player.inventory[slotIdx];
    if (!inst) return false;
    if (inst.locked) {
      this.addChat('system', `【${getDisplayItemName(inst)}】已锁定（🔒），无法丢弃！请先在背包中解锁。`, '#f28b82');
      return false;
    }
    this.player.inventory[slotIdx] = null;
    this.invalidateStats();
    this.scene?.dropItemOnGround(inst);
    this.addChat('loot', `丢弃了【${getDisplayItemName(inst)}】。`, '#b5a890');
    this.saveNow();
    this.emit(true);
    return true;
  }

  public sortInventory() {
    const items = this.player.inventory.filter((x): x is ItemInstance => x !== null);
    const merged: ItemInstance[] = [];
    for (const it of items) {
      const cfg = ITEMS[it.configId];
      if (cfg?.stackable) {
        const existing = merged.find((m) => m.configId === it.configId && m.count < (cfg.maxStack ?? 99));
        if (existing) {
          const maxS = cfg.maxStack ?? 99;
          const add = Math.min(it.count, maxS - existing.count);
          existing.count += add;
          if (it.locked) existing.locked = true;
          it.count -= add;
          if (it.count <= 0) continue;
        }
      }
      merged.push(it);
    }
    const order = ['potion', 'scroll', 'special', 'book', 'weapon', 'armor', 'helmet', 'necklace', 'bracelet', 'ring'];
    merged.sort((a, b) => {
      const ca = ITEMS[a.configId];
      const cb = ITEMS[b.configId];
      const oa = order.indexOf(ca?.category ?? 'ring');
      const ob = order.indexOf(cb?.category ?? 'ring');
      if (oa !== ob) return oa - ob;
      return (cb?.price ?? 0) - (ca?.price ?? 0);
    });
    this.player.inventory = new Array(40).fill(null);
    merged.slice(0, 40).forEach((m, i) => {
      this.player.inventory[i] = m;
    });
    this.invalidateStats();
    this.emit(true);
  }

  public wearDurability(kind: 'weapon' | 'armor', amount = 18) {
    if (kind === 'weapon') {
      const wp = this.player.equipment.weapon;
      if (wp && wp.dura > 0) {
        wp.dura = Math.max(0, wp.dura - amount);
        if (wp.dura === 0) {
          this.invalidateStats();
          this.addChat('system', `警告：你的武器【${getDisplayItemName(wp)}】耐久已耗尽，请尽快修理！`, '#ff6b6b');
        }
      }
    } else {
      const slots: EquipSlot[] = ['armor', 'helmet', 'necklace', 'braceletL', 'braceletR', 'ringL', 'ringR'];
      const pick = slots[Math.floor(Math.random() * slots.length)];
      const eq = this.player.equipment[pick];
      if (eq && eq.dura > 0) {
        eq.dura = Math.max(0, eq.dura - amount);
        if (eq.dura === 0) this.invalidateStats();
      }
    }
  }

  // ==================== Shop, Repair & Warehouse ====================
  public getShopPrice(configId: string): number {
    const cfg = ITEMS[configId];
    if (!cfg) return 0;
    const map = this.getMapConfig();
    const isSabukShop = map.id === 'sabuk_city' || map.id === 'sabuk_weapon_shop';
    const discount = isSabukShop && this.isSabukOwnerMember() ? ECONOMY_CONFIG.sabukOwnerDiscount : 1.0;
    return Math.max(1, Math.floor(cfg.price * discount));
  }

  public buyItem(configId: string, count = 1): boolean {
    const cfg = ITEMS[configId];
    const safeCount = Math.max(1, Math.floor(count));
    if (!cfg || this.purchaseBusy) return false;
    this.purchaseBusy = true;
    try {
      const total = this.getShopPrice(configId) * safeCount;
      if (this.player.gold < total) {
        this.addChat(
          'system',
          `金币不足！购买需要 ${total.toLocaleString()} 金币（当前余额 ${this.player.gold.toLocaleString()} 金）。`,
          '#f28b82'
        );
        return false;
      }
      // Authentic tiny chance of rolling a small extreme bonus when purchasing equipment from NPC shops!
      const inst = createItemInstance(configId, safeCount, {
        allowExtreme: isEquipmentCategory(cfg.category),
        sourceTier: 'shop',
      });
      if (!inst) return false;
      const spaceCheck = this.canAddItem(inst);
      if (!spaceCheck.ok) {
        this.addChat('system', spaceCheck.reason || '背包空间不足，无法购买！', '#f28b82');
        return false;
      }
      if (!this.addItem(inst)) return false;
      this.player.gold -= total;
      const tax = Math.max(5, Math.floor(total * ECONOMY_CONFIG.npcShopSabukTaxRate));
      this.siege.taxPool += tax;
      this.economy.metrics.totalTaxCollected += tax;
      this.economy.metrics.totalGoldSunk += Math.max(0, total - tax);
      audio.playGoldPickup();
      if (inst.isExtreme) {
        this.addChat('loot', `✦ 慧眼识珠！在商铺淘到【${getDisplayItemName(inst)}】，花费 ${total.toLocaleString()} 金币！`, '#66f0a8');
        audio.playRareDrop();
      } else {
        this.addChat('system', `购买了 ${cfg.name} ×${safeCount}，花费 ${total.toLocaleString()} 金币。`, '#e8d5b0');
      }
      this.saveNow();
      this.emit(true);
      return true;
    } finally {
      this.purchaseBusy = false;
    }
  }

  public sellInventorySlot(slotIdx: number): boolean {
    const inst = this.player.inventory[slotIdx];
    if (!inst) return false;
    if (inst.locked) {
      this.addChat('system', `【${getDisplayItemName(inst)}】已锁定（🔒），无法出售！请先在背包中解锁。`, '#f28b82');
      return false;
    }
    const cfg = ITEMS[inst.configId];
    const gold = getItemSellPrice(inst);
    this.player.inventory[slotIdx] = null;
    this.invalidateStats();
    this.player.gold += gold;
    this.economy.metrics.totalGoldMinted += gold;
    if (cfg && gold >= 500) {
      pushTradeRecord(this.economy, {
        timestamp: Date.now(),
        kind: 'npc_sell',
        buyerName: '城镇商铺',
        sellerName: this.player.name,
        itemName: getDisplayItemName(inst),
        itemConfigId: inst.configId,
        rarity: cfg.rarity,
        isExtreme: inst.isExtreme,
        extremePoints: getExtremePoints(inst) || undefined,
        count: inst.count,
        totalPrice: gold,
        taxPaid: 0,
        sabukTaxShare: 0,
        goldSunk: 0,
        involvesPlayer: true,
      });
    }
    audio.playGoldPickup();
    this.addChat('system', `出售【${getDisplayItemName(inst)}】，获得 ${gold.toLocaleString()} 金币。`, '#ffd43b');
    this.saveNow();
    this.emit(true);
    return true;
  }

  public repairAllEquipped(special = false) {
    let totalCost = 0;
    let count = 0;
    for (const eq of Object.values(this.player.equipment)) {
      if (eq && eq.dura < eq.maxDura) {
        totalCost += getRepairCost(eq, special);
        count++;
      }
    }
    if (count === 0) {
      this.addChat('system', '所有已穿戴装备均为满耐久状态。', '#b5a890');
      return;
    }
    if (this.isSabukOwnerMember() && (this.player.mapId === 'sabuk_city' || this.player.mapId === 'sabuk_weapon_shop')) {
      totalCost = Math.floor(totalCost * ECONOMY_CONFIG.sabukOwnerDiscount);
    }
    if (this.player.gold < totalCost) {
      this.addChat('system', `金币不足！修理需要 ${totalCost.toLocaleString()} 金币。`, '#f28b82');
      return;
    }
    this.player.gold -= totalCost;
    this.economy.metrics.totalGoldSunk += totalCost;
    for (const eq of Object.values(this.player.equipment)) {
      if (eq && eq.dura < eq.maxDura) {
        if (!special && eq.maxDura > 2000) {
          eq.maxDura = Math.max(2000, eq.maxDura - 120);
        }
        eq.dura = eq.maxDura;
      }
    }
    this.invalidateStats();
    audio.playGoldPickup();
    this.addChat('system', `${special ? '特修' : '普修'}完成！共修复 ${count} 件装备，花费 ${totalCost.toLocaleString()} 金币。`, '#66e0c2');
    this.emit(true);
  }

  public depositToWarehouse(bagIdx: number) {
    const inst = this.player.inventory[bagIdx];
    if (!inst) return;
    const whIdx = this.player.warehouse.findIndex((s) => s === null);
    if (whIdx === -1) {
      this.addChat('system', '仓库已满！', '#f28b82');
      return;
    }
    this.player.warehouse[whIdx] = inst;
    this.player.inventory[bagIdx] = null;
    this.invalidateStats();
    this.emit(true);
  }

  public withdrawFromWarehouse(whIdx: number) {
    const inst = this.player.warehouse[whIdx];
    if (!inst) return;
    if (!this.addItem(inst)) return;
    this.player.warehouse[whIdx] = null;
    this.invalidateStats();
    this.emit(true);
  }

  // ==================== Quests & Onboarding ====================
  public advanceQuest(targetType: 'kill' | 'visit' | 'guild' | 'siege', targetId: string) {
    let completedNow = false;
    for (const qp of this.player.quests) {
      if (qp.completed || qp.claimed) continue;
      const cfg = QUESTS.find((q) => q.id === qp.questId);
      if (!cfg) continue;
      if (cfg.targetType === targetType && (cfg.targetId === targetId || cfg.targetId === 'any')) {
        qp.count = Math.min(cfg.targetCount, qp.count + 1);
        if (qp.count >= cfg.targetCount) {
          qp.completed = true;
          completedNow = true;
          this.questCompletionFeedback = {
            questId: cfg.id,
            title: cfg.title,
            rewardExp: cfg.rewardExp,
            rewardGold: cfg.rewardGold,
            rewardItems: cfg.rewardItems ?? [],
            turnInNpcName: cfg.id === 'q_01_village' ? '银杏老兵' : undefined,
            turnInMapId: cfg.id === 'q_01_village' ? 'ginkgo_valley' : undefined,
            completedAt: Date.now(),
          };
          this.addChat('system', `任务达成：【${cfg.title}】！可直接点击“领取奖励”或前往交付NPC领奖。`, '#7ce8a8');
          audio.playRareDrop();
        }
      }
    }
    if (
      targetType === 'kill' &&
      targetId === 'm_rakecat' &&
      this.player.onboarding &&
      !this.player.onboarding.completed &&
      this.player.onboarding.step === 'rakecat'
    ) {
      this.player.onboarding.step = 'done';
      this.player.onboarding.completed = true;
    }
    reconcileOnboardingState(this.player);
    this.emit(completedNow);
  }

  public claimQuest(questId: string) {
    const qp = this.player.quests.find((q) => q.questId === questId);
    const cfg = QUESTS.find((q) => q.id === questId);
    if (!qp || !cfg || !qp.completed || qp.claimed) return;
    qp.claimed = true;
    if (this.questCompletionFeedback?.questId === questId) {
      this.questCompletionFeedback = null;
    }
    this.player.gold += cfg.rewardGold;
    this.recordGoldMinted(cfg.rewardGold);
    this.gainExp(cfg.rewardExp);
    if (cfg.rewardItems) {
      for (const ri of cfg.rewardItems) {
        const it = createItemInstance(ri.itemId, ri.count);
        if (it) {
          this.addItem(it);
        }
      }
    }
    this.addChat('system', `领取任务【${cfg.title}】奖励：经验 +${cfg.rewardExp}，金币 +${cfg.rewardGold}！`, '#ffd43b');
    audio.playGoldPickup();
    if (cfg.nextQuestId && !this.player.quests.some((q) => q.questId === cfg.nextQuestId)) {
      this.player.quests.push({ questId: cfg.nextQuestId, count: 0, completed: false, claimed: false });
      const next = QUESTS.find((q) => q.id === cfg.nextQuestId);
      if (next) this.addChat('system', `接取新任务：【${next.title}】`, '#8fd3ff');
    }
    reconcileOnboardingState(this.player);
    this.saveNow();
    this.emit(true);
  }

  public notifyPlayerMoved(gx: number, gy: number) {
    const ob = this.player.onboarding;
    if (!ob || ob.completed || ob.skipped || ob.step !== 'move') return;
    if (this.player.mapId !== 'ginkgo_valley' || Math.hypot(gx - 26, gy - 26) >= 1.8) {
      ob.step = 'attack';
      this.saveNow();
      this.emit(true);
    }
  }

  public notifyMonsterEngaged(monsterId: string) {
    const ob = this.player.onboarding;
    if (!ob || ob.completed || ob.skipped) return;
    if (ob.step === 'move' && monsterId === 'm_scarecrow') {
      ob.step = 'attack';
      this.saveNow();
      this.emit(true);
      return;
    }
    if (ob.step === 'rakecat' && monsterId === 'm_rakecat') {
      ob.step = 'done';
      ob.completed = true;
      this.saveNow();
      this.emit(true);
    }
  }

  public skipOnboarding() {
    const ob = reconcileOnboardingState(this.player);
    ob.step = 'done';
    ob.completed = true;
    ob.skipped = true;
    this.saveNow();
    this.emit(true);
  }

  public setTrackerCollapsed(collapsed: boolean) {
    const ob = reconcileOnboardingState(this.player);
    ob.trackerCollapsed = collapsed;
    this.saveNow();
    this.emit(true);
  }

  public dismissEquipPrompt(uid: string) {
    const ob = reconcileOnboardingState(this.player);
    if (!ob.dismissedEquipUids.includes(uid)) {
      ob.dismissedEquipUids = [...ob.dismissedEquipUids.slice(-39), uid];
    }
    if (this.preferredEquipUid === uid) {
      this.preferredEquipUid = null;
    }
    reconcileOnboardingState(this.player);
    this.saveNow();
    this.emit(true);
  }

  public equipItemByUid(uid: string, preferredSlot?: EquipSlot): boolean {
    const idx = this.player.inventory.findIndex((it) => it && it.uid === uid);
    if (idx < 0) return false;
    return this.equipFromBag(idx, preferredSlot);
  }

  public dismissQuestCompletionFeedback() {
    this.questCompletionFeedback = null;
    this.emit(true);
  }

  public walkToQuestTarget() {
    const mapCfg = this.getMapConfig();
    const hint = resolveQuestHint(this.player, mapCfg, this.liveQuestMonsterPos);
    if (!hint) return;
    if (hint.targetKind === 'npc') {
      const npc = mapCfg.npcs.find((n) => n.id === hint.targetId);
      if (npc && Math.hypot(this.player.x - npc.x, this.player.y - npc.y) <= 3.5) {
        this.activeNpc = npc;
        this.emit(true);
        return;
      }
    }
    this.walkToTile(hint.x, hint.y, true);
  }

  public walkToVeteranNpc() {
    const mapCfg = this.getMapConfig();
    const vet = mapCfg.npcs.find((n) => n.role === 'veteran');
    if (!vet) {
      this.addChat('system', '银杏老兵位于【银杏山谷】安全区旁，请先返回银杏山谷。', '#f2c14e');
      return;
    }
    if (Math.hypot(this.player.x - vet.x, this.player.y - vet.y) <= 3.5) {
      this.activeNpc = vet;
      this.emit(true);
      return;
    }
    this.walkToTile(vet.x, vet.y, true);
  }

  // ==================== PK, Guilds & Diplomacy ====================
  public setPkMode(mode: PkMode) {
    this.player.pkMode = mode;
    const labels: Record<PkMode, string> = {
      peace: '和平模式',
      all: '全体攻击',
      guild: '行会攻击',
      group: '组队攻击',
      karma: '善恶攻击',
    };
    this.addChat('system', `攻击模式已切换为：【${labels[mode]}】`, '#d9c598');
    this.emit(true);
  }

  public joinGuild(guildId: string) {
    const target = this.getGuild(guildId);
    if (!target) return;
    if (this.player.guildId === guildId) return;
    if (this.player.guildId) this.leaveGuild(true);

    this.player.guildId = guildId;
    this.player.guildRole = 'member';
    target.members.push({
      id: this.player.id,
      name: this.player.name,
      playerClass: this.player.playerClass,
      level: this.player.level,
      role: 'member',
      isPlayer: true,
      online: true,
      contribution: 100,
    });
    this.updateSabukTitle();
    this.addChat('system', `你已正式加入行会【${target.name}】！`, '#7ce8a8');
    this.advanceQuest('guild', 'any');
    this.saveNow();
    this.emit(true);
  }

  public leaveGuild(silent = false) {
    if (!this.player.guildId) return;
    const g = this.getGuild(this.player.guildId);
    if (g) {
      g.members = g.members.filter((m) => !m.isPlayer);
    }
    const oldName = g?.name || '';
    this.player.guildId = null;
    this.player.guildRole = 'member';
    this.updateSabukTitle();
    if (!silent) {
      this.addChat('system', `你已退出行会【${oldName}】。`, '#d9c598');
      this.saveNow();
      this.emit(true);
    }
  }

  public createGuild(nameRaw: string): boolean {
    const name = nameRaw.trim().slice(0, 10);
    if (name.length < 2) {
      this.addChat('system', '行会名称至少需要2个字符！', '#f28b82');
      return false;
    }
    if (this.player.guilds.some((g) => g.name === name)) {
      this.addChat('system', '该行会名称已被占用！', '#f28b82');
      return false;
    }
    const hasHorn = this.countItem('sp_woma_horn') >= 1;
    const cost = 100000;
    if (!hasHorn) {
      this.addChat('system', '创建行会需要【沃玛号角】×1（击败沃玛教主掉落，或可在GM面板获取）。', '#f28b82');
      return false;
    }
    if (this.player.gold < cost) {
      this.addChat('system', `创建行会需要 ${cost.toLocaleString()} 金币！`, '#f28b82');
      return false;
    }
    if (this.player.guildId) this.leaveGuild(true);
    this.consumeItemByConfig('sp_woma_horn', 1);
    this.player.gold -= cost;

    const newGuild: GuildData = {
      id: genUid('guild'),
      name,
      color: '#4be0a0',
      bannerText: name[0],
      notice: `欢迎加入【${name}】！团结一心，剑指沙巴克！`,
      leaderName: this.player.name,
      level: 1,
      funds: 100000,
      allies: [],
      enemies: ['guild_ironblood'],
      siegeRegistered: true,
      kills: 0,
      strategy: 'balanced',
      rosterSize: 22,
      createdAt: Date.now(),
      members: [
        {
          id: this.player.id,
          name: this.player.name,
          playerClass: this.player.playerClass,
          level: this.player.level,
          role: 'leader',
          isPlayer: true,
          online: true,
          contribution: 1000,
        },
        // Recruit loyal starter AI guildmates so the player's guild can fight in Sabuk!
        { id: genUid('aim'), name: `${name[0]}影战将`, playerClass: 'warrior', level: Math.max(28, this.player.level), role: 'vice', online: true, contribution: 500 },
        { id: genUid('aim'), name: `${name[0]}火法尊`, playerClass: 'mage', level: Math.max(28, this.player.level), role: 'member', online: true, contribution: 420 },
        { id: genUid('aim'), name: `${name[0]}灵道仙`, playerClass: 'taoist', level: Math.max(28, this.player.level), role: 'member', online: true, contribution: 380 },
      ],
    };
    this.player.guilds.push(newGuild);
    this.player.guildId = newGuild.id;
    this.player.guildRole = 'leader';
    this.siege.participatingGuildIds = this.player.guilds.map((g) => g.id);
    this.advanceQuest('guild', 'any');
    audio.playSiegeHorn();
    this.triggerBanner(`全服公告：勇士【${this.player.name}】吹响沃玛号角，创立行会【${name}】！`, 'gold');
    this.addChat('system', `★ 全服公告：【${this.player.name}】创立了新行会【${name}】！`, '#ffd43b');
    this.saveNow();
    this.emit(true);
    return true;
  }

  public toggleGuildDiplomacy(otherGuildId: string, relation: 'ally' | 'enemy') {
    const myGuild = this.getGuild(this.player.guildId);
    if (!myGuild || myGuild.id === otherGuildId) return;
    if (relation === 'ally') {
      myGuild.enemies = myGuild.enemies.filter((id) => id !== otherGuildId);
      if (myGuild.allies.includes(otherGuildId)) {
        myGuild.allies = myGuild.allies.filter((id) => id !== otherGuildId);
        this.addChat('guild', `已解除与【${this.getGuildName(otherGuildId)}】的联盟关系。`, '#d9c598');
      } else {
        myGuild.allies.push(otherGuildId);
        this.addChat('guild', `本行会已与【${this.getGuildName(otherGuildId)}】缔结同盟！`, '#7ce8a8');
      }
    } else {
      myGuild.allies = myGuild.allies.filter((id) => id !== otherGuildId);
      if (myGuild.enemies.includes(otherGuildId)) {
        myGuild.enemies = myGuild.enemies.filter((id) => id !== otherGuildId);
        this.addChat('guild', `已取消与【${this.getGuildName(otherGuildId)}】的敌对状态。`, '#d9c598');
      } else {
        myGuild.enemies.push(otherGuildId);
        this.addChat('guild', `本行会已向【${this.getGuildName(otherGuildId)}】正式宣战！`, '#ff7676');
      }
    }
    this.emit(true);
  }

  public setMemberRole(memberId: string, role: 'vice' | 'member') {
    const myGuild = this.getGuild(this.player.guildId);
    if (!myGuild || this.player.guildRole !== 'leader') return;
    const m = myGuild.members.find((x) => x.id === memberId && !x.isPlayer);
    if (!m) return;
    m.role = role;
    this.addChat('guild', `任命【${m.name}】为${role === 'vice' ? '副会长' : '普通成员'}。`, '#ffd43b');
    this.emit(true);
  }

  public registerSiege() {
    const myGuild = this.getGuild(this.player.guildId);
    if (!myGuild) {
      this.addChat('system', '请先加入或创建行会！', '#f28b82');
      return;
    }
    myGuild.siegeRegistered = true;
    if (!this.siege.participatingGuildIds.includes(myGuild.id)) {
      this.siege.participatingGuildIds.push(myGuild.id);
    }
    this.addChat('siege', `【${myGuild.name}】已成功递交祖玛头像，获得沙巴克攻城战资格！`, '#ffd43b');
    this.emit(true);
  }

  public claimSabukTax() {
    if (!this.isSabukOwnerMember()) {
      this.addChat('system', '只有沙巴克占领行会成员才能领取沙城税收收益！', '#f28b82');
      return;
    }
    const now = Date.now();
    if (now - this.siege.lastClaimTime < 60000) {
      this.addChat('system', '税收收益每分钟可领取一次，请稍后再来。', '#d9c598');
      return;
    }
    const share = this.player.guildRole === 'leader' ? Math.floor(this.siege.taxPool * 0.5) : Math.floor(this.siege.taxPool * 0.15);
    if (share < 100) {
      this.addChat('system', '当前国库税收较少，稍后再来领取吧。', '#b5a890');
      return;
    }
    this.siege.taxPool -= share;
    this.siege.lastClaimTime = now;
    this.player.gold += share;
    audio.playGoldPickup();
    this.addChat('system', `领取沙巴克城主/成员税收分红：+${share.toLocaleString()} 金币！`, '#ffd43b');
    this.emit(true);
  }

  public updateSabukTitle() {
    if (this.isSabukOwnerMember()) {
      this.player.title = this.player.guildRole === 'leader' ? '沙巴克城主' : '沙巴克战将';
    } else if (this.player.guildId) {
      this.player.title = this.player.guildRole === 'leader' ? `${this.getGuildName(this.player.guildId)}掌门` : '';
    } else {
      this.player.title = '';
    }
  }

  // ==================== Sabuk Siege State Machine ====================
  public setSiegeDurationMode(mode: SiegeDurationMode) {
    this.siege.durationMode = mode;
    if (!this.siege.active) {
      const preset = DURATION_PRESETS[mode];
      this.siege.totalSec = preset.totalSec;
      this.siege.gateMaxHp = preset.gateMaxHp;
      this.siege.gateHp = preset.gateMaxHp;
    }
    this.emit(true);
  }

  public addSiegeLog(kind: SiegeBattleLogEntry['kind'], text: string, color = '#f2d694') {
    const entry: SiegeBattleLogEntry = {
      id: genUid('sl'),
      time: nowClock(),
      elapsedSec: this.siege.elapsedSec,
      kind,
      text,
      color,
    };
    this.siege.battleLog = [entry, ...this.siege.battleLog].slice(0, 90);
  }

  public startSiegeNow(teleportPlayer = false, mode?: SiegeDurationMode) {
    const durationMode = mode ?? this.siege.durationMode ?? 15;
    const preset = DURATION_PRESETS[durationMode];
    const ownerId = this.siege.ownerGuildId || 'guild_ironblood';
    const ownerGuild = this.getGuild(ownerId);

    this.siegeHoldSecByGuild = {};
    this.siegeKillsByGuild = {};
    this.siegeDeathsByGuild = {};
    this.siegeGateDmgByGuild = {};
    this.lbMap.clear();
    this.enemiesInsideCastle = 0;
    this.leaderEvalCooldownSec = 6;

    const orders: Record<string, SiegeOrder> = {};
    for (const g of this.player.guilds) {
      orders[g.id] = g.id === ownerId ? 'defend_gate' : 'rally_camp';
      this.siegeHoldSecByGuild[g.id] = 0;
      this.siegeKillsByGuild[g.id] = 0;
      this.siegeDeathsByGuild[g.id] = 0;
      this.siegeGateDmgByGuild[g.id] = 0;
    }

    this.siege.active = true;
    this.siege.durationMode = durationMode;
    this.siege.remainingSec = preset.totalSec;
    this.siege.totalSec = preset.totalSec;
    this.siege.elapsedSec = 0;
    this.siege.gateMaxHp = preset.gateMaxHp;
    this.siege.gateHp = preset.gateMaxHp;
    this.siege.gateBroken = false;
    this.siege.gateBrokenAtSec = undefined;
    this.siege.gateMilestonesHit = [];
    this.siege.ownerLeaderName = ownerGuild?.leaderName || '铁血战魂';
    this.siege.occupyingGuildId = ownerId;
    this.siege.palaceContestStatus = 'secure';
    this.siege.capturingGuildId = null;
    this.siege.captureProgress = 100;
    this.siege.palaceCounts = {};
    this.siege.participatingGuildIds = this.player.guilds.map((g) => g.id);
    this.siege.guildOrders = orders;
    this.siege.manualOrders = {};
    this.siege.guildStats = this.buildIdleGuildStats(ownerId, orders);
    this.siege.leaderboard = [];
    this.siege.battleLog = [];
    this.siege.targetAiCount = this.player.settings.siegeAiTarget ?? 76;
    this.siege.winnerGuildName = undefined;
    this.siege.winnerLeaderName = undefined;
    this.siege.winnerColor = undefined;
    this.siege.showSettlementModal = false;
    this.siege.playerSiegeKills = 0;
    this.siege.playerSiegeDeaths = 0;
    this.siege.playerGateDamage = 0;
    this.siege.playerPalaceSec = 0;

    // Seed player entry in leaderboard if participating
    const pg = this.getGuild(this.player.guildId);
    this.lbMap.set(this.player.id, {
      id: this.player.id,
      name: this.player.name,
      playerClass: this.player.playerClass,
      guildId: pg?.id || 'freelance',
      guildName: pg?.name || '散人勇士',
      guildColor: pg?.color || '#d6c3a3',
      kills: 0,
      deaths: 0,
      streak: 0,
      gateDamage: 0,
      isPlayer: true,
      isLeader: this.player.guildRole === 'leader',
    });

    const guildNames = this.player.guilds.map((g) => `【${g.name}】`).join('');
    this.setSiegePhase(
      'prepare',
      `沙巴克攻城战（${durationMode}分钟模式）正式开启！${guildNames}进入战前准备阶段！`
    );
    this.addSiegeLog('order', `守城方【${ownerGuild?.name || '铁血盟'}】(城主：${this.siege.ownerLeaderName}) 已接管城门与皇宫防线。`, ownerGuild?.color || '#d9534f');
    audio.playSiegeHorn();
    this.scene?.onSiegeStateChanged('start');

    if (teleportPlayer) {
      const myG = this.getGuild(this.player.guildId);
      if (myG && myG.id === ownerId) {
        this.teleportToMap('sabuk_city', 28, 34);
      } else if (myG) {
        const camp = getGuildRespawnPos(myG, false);
        this.teleportToMap('sabuk_city', camp.x, camp.y);
      } else {
        this.teleportToMap('sabuk_city', 36, 56);
      }
    }
    this.emit(true);
  }

  public advanceSiegePhaseGm() {
    if (!this.siege.active) {
      this.startSiegeNow(false);
      return;
    }
    const idx = SIEGE_PHASE_ORDER.indexOf(this.siege.phase);
    const next = SIEGE_PHASE_ORDER[Math.min(SIEGE_PHASE_ORDER.length - 1, idx + 1)];
    if (next === 'streets' && !this.siege.gateBroken) {
      this.recordGateDamage(
        { id: 'gm_ram', name: '攻城测试指令', playerClass: 'warrior', guildId: 'system', guildName: '攻城大军', guildColor: '#ff9f43' },
        this.siege.gateHp
      );
      return;
    }
    if (next === 'ended') {
      this.finishSiege();
    } else {
      const announce: Record<SiegePhase, string> = {
        idle: '',
        prepare: '进入【准备阶段】：各方补充药水、召唤神兽！',
        rally: '进入【城外集结】：进攻方大军列阵护城河南岸，守军登城布防！',
        gate: '进入【城门攻防】：总攻号角吹响！猛攻沙巴克城门，奇袭队潜入密道！',
        streets: '进入【城内巷战】：战火烧入沙巴克广场与商铺街巷！',
        palace: '进入【皇宫争夺】：终局决战！占领沙巴克皇宫直至结束的行会将加冕霸主！',
        ended: '',
      };
      this.setSiegePhase(next, announce[next]);
      this.evaluateAllGuildOrders(true);
      this.scene?.onSiegeStateChanged('phase');
    }
  }

  private setSiegePhase(phase: SiegePhase, announcement?: string) {
    this.siege.phase = phase;
    this.siege.phaseLabel = SIEGE_PHASE_LABELS[phase];
    if (announcement) {
      this.addChat('siege', `⚔ ${announcement}`, '#ff9f43');
      this.addSiegeLog('phase', announcement, '#ffb86c');
      this.triggerBanner(announcement, 'crimson', 5000);
    }
    this.emit(true);
  }

  public setGuildOrder(guildId: string, order: SiegeOrder, manual = false, cry?: string) {
    const g = this.getGuild(guildId);
    if (!g) return;
    this.siege.guildOrders[guildId] = order;
    this.siege.manualOrders[guildId] = manual;
    const gs = this.siege.guildStats.find((x) => x.guildId === guildId);
    if (gs) {
      gs.order = order;
      gs.orderLabel = ORDER_LABELS[order];
      gs.isManualOrder = manual;
    }
    if (cry) {
      this.addSiegeLog('order', cry, g.color);
      this.addChat('siege', `⚑ ${cry}`, g.color);
    }
    this.scene?.onGuildOrderChanged?.(guildId, order);
    this.emit(true);
  }

  public clearManualGuildOrder(guildId: string) {
    this.siege.manualOrders[guildId] = false;
    const gs = this.siege.guildStats.find((x) => x.guildId === guildId);
    if (gs) gs.isManualOrder = false;
    this.evaluateAllGuildOrders(true);
    this.emit(true);
  }

  public claimFieldCommanderRole() {
    const g = this.getGuild(this.player.guildId);
    if (!g) {
      this.addChat('system', '请先加入一个行会再申请前线指挥权！', '#f28b82');
      return;
    }
    if (this.player.guildRole === 'member') {
      this.player.guildRole = 'vice';
      const m = g.members.find((x) => x.isPlayer);
      if (m) m.role = 'vice';
      this.addChat('siege', `★ 会长【${g.leaderName}】授予你【${g.name}】前线副会长指挥权！现在可直接下达战术指令。`, '#ffd43b');
      this.addSiegeLog('order', `【${this.player.name}】接任【${g.name}】前线战术指挥！`, g.color);
      this.updateSabukTitle();
      this.emit(true);
    }
  }

  public playerIssueGuildOrder(order: SiegeOrder) {
    const g = this.getGuild(this.player.guildId);
    if (!g) {
      this.addChat('system', '请先加入或创建行会才能指挥队友！', '#f28b82');
      return;
    }
    if (this.player.guildRole === 'member') {
      this.claimFieldCommanderRole();
    }
    const cry = `【${g.name}】指挥官 ${this.player.name} 下令：全军执行【${ORDER_LABELS[order]}】！`;
    this.setGuildOrder(g.id, order, true, cry);
  }

  public evaluateAllGuildOrders(force = false) {
    if (!this.siege.active) return;
    for (const g of this.player.guilds) {
      if (this.siege.manualOrders[g.id] && !force) continue;
      if (this.siege.manualOrders[g.id] && this.siege.phase !== 'palace') continue;
      const gs = this.siege.guildStats.find((x) => x.guildId === g.id);
      const ownPalace = this.siege.palaceCounts[g.id] || 0;
      const totalPalace = Object.values(this.siege.palaceCounts).reduce((a, b) => a + b, 0);
      const enemyPalace = Math.max(0, totalPalace - ownPalace);
      const curOrder = this.siege.guildOrders[g.id] || 'rally_camp';
      const res = evaluateGuildLeaderOrder({
        guild: g,
        isOwner: g.id === this.siege.ownerGuildId,
        isOccupying: g.id === this.siege.occupyingGuildId,
        phase: this.siege.phase,
        remainingSec: this.siege.remainingSec,
        totalSec: this.siege.totalSec,
        gateBroken: this.siege.gateBroken,
        gateHpRatio: this.siege.gateMaxHp > 0 ? this.siege.gateHp / this.siege.gateMaxHp : 0,
        aliveCount: gs?.aliveCount ?? g.rosterSize ?? 24,
        totalCount: gs?.totalCount ?? g.rosterSize ?? 24,
        ownPalaceCount: ownPalace,
        enemyPalaceCount: enemyPalace,
        enemiesInsideCastle: this.enemiesInsideCastle,
        currentOrder: curOrder,
      });
      if (res.order !== curOrder || force) {
        this.siege.guildOrders[g.id] = res.order;
        if (gs) {
          gs.order = res.order;
          gs.orderLabel = ORDER_LABELS[res.order];
        }
        if (res.cry) {
          this.addSiegeLog('order', res.cry, g.color);
          this.addChat('siege', `⚑ ${res.cry}`, g.color);
        }
        this.scene?.onGuildOrderChanged?.(g.id, res.order);
      }
    }
  }

  public damageSabukGate(amount: number, attackerLabel?: string) {
    this.recordGateDamage(
      {
        id: attackerLabel === this.player.name ? this.player.id : 'ext_gate',
        name: attackerLabel || '攻城大军',
        playerClass: this.player.playerClass,
        guildId: attackerLabel === this.player.name ? this.player.guildId || 'freelance' : 'system',
        guildName: attackerLabel || '攻城大军',
        guildColor: '#ff9f43',
        isPlayer: attackerLabel === this.player.name,
      },
      amount
    );
  }

  public recordGateDamage(
    actor: {
      id: string;
      name: string;
      playerClass: PlayerClass;
      guildId: string;
      guildName: string;
      guildColor: string;
      isPlayer?: boolean;
      isLeader?: boolean;
    },
    amount: number
  ) {
    if (this.siege.gateBroken || amount <= 0) return;
    const dmg = Math.round(amount);
    const actual = Math.min(this.siege.gateHp, dmg);
    this.siege.gateHp = Math.max(0, this.siege.gateHp - actual);

    if (actor.guildId && actor.guildId !== 'system' && actor.guildId !== 'freelance') {
      this.siegeGateDmgByGuild[actor.guildId] = (this.siegeGateDmgByGuild[actor.guildId] || 0) + actual;
    }
    if (actor.isPlayer) {
      this.siege.playerGateDamage += actual;
    }
    if (actor.id !== 'gm_ram' && actor.id !== 'ext_gate') {
      const existing = this.lbMap.get(actor.id);
      if (existing) {
        existing.gateDamage += actual;
      } else {
        this.lbMap.set(actor.id, {
          id: actor.id,
          name: actor.name,
          playerClass: actor.playerClass,
          guildId: actor.guildId,
          guildName: actor.guildName,
          guildColor: actor.guildColor,
          kills: 0,
          deaths: 0,
          streak: 0,
          gateDamage: actual,
          isPlayer: actor.isPlayer,
          isLeader: actor.isLeader,
        });
      }
    }

    // Gate damage milestones (75%, 50%, 25%)
    const pct = this.siege.gateMaxHp > 0 ? (this.siege.gateHp / this.siege.gateMaxHp) * 100 : 0;
    const now = Date.now();
    for (const ms of [75, 50, 25]) {
      if (pct <= ms && this.siege.gateHp > 0 && !this.siege.gateMilestonesHit.includes(ms)) {
        this.siege.gateMilestonesHit.push(ms);
        if (now - this.lastGateAlertAt > 2500) {
          this.lastGateAlertAt = now;
          const text = `沙巴克城门耐久跌破 ${ms}%！（剩余 ${this.siege.gateHp.toLocaleString()}）`;
          this.addSiegeLog('gate', text, '#fb923c');
          this.addChat('siege', `🔥 ${text}`, '#fb923c');
        }
      }
    }

    if (this.siege.gateHp <= 0) {
      this.siege.gateBroken = true;
      this.siege.gateBrokenAtSec = this.siege.elapsedSec;
      audio.playSiegeHorn();
      const breaker = actor.isPlayer
        ? `勇士【${actor.name}】(${actor.guildName})`
        : `【${actor.guildName}】${actor.name}`;
      this.addSiegeLog('gate', `轰隆巨响！沙巴克城门已被 ${breaker} 彻底击碎！`, '#ff6b4a');
      if (this.siege.phase === 'prepare' || this.siege.phase === 'rally' || this.siege.phase === 'gate') {
        this.setSiegePhase('streets', `沙巴克城门已被 ${breaker} 攻破！大军涌入广场，城内巷战爆发！`);
        this.evaluateAllGuildOrders(true);
      } else {
        this.triggerBanner(`沙巴克城门已被 ${breaker} 攻破！`, 'crimson', 4500);
      }
      this.scene?.onSiegeStateChanged('phase');
    }
    this.emit();
  }

  public recordSiegeKill(
    killer: {
      id: string;
      name: string;
      playerClass: PlayerClass;
      guildId: string;
      guildName: string;
      guildColor: string;
      isPlayer?: boolean;
      isLeader?: boolean;
    },
    victim: {
      id: string;
      name: string;
      playerClass: PlayerClass;
      guildId: string;
      guildName: string;
      guildColor: string;
      isPlayer?: boolean;
      isLeader?: boolean;
    }
  ) {
    if (!this.siege.active) return;

    // Guild totals
    const kg = this.getGuild(killer.guildId);
    if (kg) {
      kg.kills += 1;
      this.siegeKillsByGuild[kg.id] = (this.siegeKillsByGuild[kg.id] || 0) + 1;
    }
    if (victim.guildId && victim.guildId !== 'freelance') {
      this.siegeDeathsByGuild[victim.guildId] = (this.siegeDeathsByGuild[victim.guildId] || 0) + 1;
    }

    // Killer leaderboard entry
    let ke = this.lbMap.get(killer.id);
    if (!ke) {
      ke = {
        id: killer.id,
        name: killer.name,
        playerClass: killer.playerClass,
        guildId: killer.guildId,
        guildName: killer.guildName,
        guildColor: killer.guildColor,
        kills: 0,
        deaths: 0,
        streak: 0,
        gateDamage: 0,
        isPlayer: killer.isPlayer,
        isLeader: killer.isLeader,
      };
      this.lbMap.set(killer.id, ke);
    }
    ke.kills += 1;
    ke.streak += 1;

    // Victim leaderboard entry
    let ve = this.lbMap.get(victim.id);
    if (!ve) {
      ve = {
        id: victim.id,
        name: victim.name,
        playerClass: victim.playerClass,
        guildId: victim.guildId,
        guildName: victim.guildName,
        guildColor: victim.guildColor,
        kills: 0,
        deaths: 0,
        streak: 0,
        gateDamage: 0,
        isPlayer: victim.isPlayer,
        isLeader: victim.isLeader,
      };
      this.lbMap.set(victim.id, ve);
    }
    ve.deaths += 1;
    ve.streak = 0;

    if (killer.isPlayer) {
      this.siege.playerSiegeKills += 1;
      this.advanceQuest('siege', 'sabuk_city');
      this.addSiegeLog('kill', `你斩杀了 [${victim.guildName}] ${victim.name}！(连斩 ${ke.streak})`, '#ffd43b');
    } else if (victim.isPlayer) {
      this.siege.playerSiegeDeaths += 1;
      this.addSiegeLog('kill', `你被 [${killer.guildName}] ${killer.name} 击杀！`, '#f87171');
    } else if (victim.isLeader) {
      this.addSiegeLog('kill', `★ [${killer.guildName}] ${killer.name} 阵斩敌方会长 [${victim.guildName}] ${victim.name}！`, '#ff9f43');
    }

    // Streak milestones
    if (ke.streak === 3 || ke.streak === 5 || ke.streak === 8 || ke.streak === 12) {
      const title =
        ke.streak >= 12 ? '天下无双' : ke.streak >= 8 ? '势不可挡' : ke.streak >= 5 ? '五连斩·横扫沙城' : '三连斩';
      this.addSiegeLog('streak', `🔥 [${killer.guildName}] ${killer.name} 达成 ${title}（${ke.kills}杀）！`, killer.isPlayer ? '#ffd43b' : killer.guildColor);
      if (killer.isPlayer || ke.streak >= 8) {
        this.addChat('siege', `🔥 [${killer.guildName}] ${killer.name} 达成【${title}】！`, '#ffd43b');
      }
    }

    this.refreshLeaderboard();
  }

  private refreshLeaderboard() {
    const arr = Array.from(this.lbMap.values());
    arr.sort((a, b) => {
      if (b.kills !== a.kills) return b.kills - a.kills;
      if (b.gateDamage !== a.gateDamage) return b.gateDamage - a.gateDamage;
      return a.deaths - b.deaths;
    });
    this.siege.leaderboard = arr.slice(0, 24);
  }

  public updateSiegeRosterStats(
    rawStats: Omit<SiegeGuildStats, 'siegeKills' | 'siegeDeaths' | 'gateDamage' | 'holdSeconds' | 'order' | 'orderLabel' | 'isManualOrder' | 'strategy' | 'strategyLabel' | 'isDefender'>[],
    activeAi: number,
    activeSummons: number,
    enemiesInsideCastle: number
  ) {
    this.siege.activeAiCount = activeAi;
    this.siege.activeSummonCount = activeSummons;
    this.enemiesInsideCastle = enemiesInsideCastle;

    this.siege.guildStats = this.player.guilds.map((g) => {
      const r = rawStats.find((x) => x.guildId === g.id);
      const strat = getGuildStrategy(g);
      const ord = this.siege.guildOrders[g.id] || (g.id === this.siege.ownerGuildId ? 'defend_gate' : 'rally_camp');
      return {
        guildId: g.id,
        guildName: g.name,
        color: g.color,
        leaderName: g.leaderName,
        strategy: strat,
        strategyLabel: STRATEGY_META[strat].label,
        order: ord,
        orderLabel: ORDER_LABELS[ord],
        totalCount: r?.totalCount ?? (g.rosterSize || 24),
        aliveCount: r?.aliveCount ?? 0,
        deadCount: r?.deadCount ?? 0,
        retreatingCount: r?.retreatingCount ?? 0,
        warriors: r?.warriors ?? 0,
        mages: r?.mages ?? 0,
        taoists: r?.taoists ?? 0,
        summonsAlive: r?.summonsAlive ?? 0,
        palaceCount: this.siege.palaceCounts[g.id] || 0,
        siegeKills: this.siegeKillsByGuild[g.id] || 0,
        siegeDeaths: this.siegeDeathsByGuild[g.id] || 0,
        gateDamage: this.siegeGateDmgByGuild[g.id] || 0,
        holdSeconds: this.siegeHoldSecByGuild[g.id] || 0,
        isDefender: g.id === this.siege.ownerGuildId,
        isManualOrder: Boolean(this.siege.manualOrders[g.id]),
      };
    });
  }

  public setPalaceOccupancy(counts: Record<string, number>, dtSec = 1.0, playerInPalace = false) {
    this.siege.palaceCounts = counts;
    if (!this.siege.active) return;

    if (playerInPalace && this.player.guildId && this.player.guildId === this.siege.occupyingGuildId) {
      this.siege.playerPalaceSec += dtSec;
    }

    // Don't flip palace during pre-battle prepare/rally before gate fights begin
    if (this.siege.phase === 'prepare' || this.siege.phase === 'rally') {
      this.siege.palaceContestStatus = 'secure';
      this.siege.capturingGuildId = null;
      this.siege.captureProgress = 100;
      return;
    }

    const entries = Object.entries(counts)
      .filter(([, c]) => c > 0)
      .sort((a, b) => b[1] - a[1]);

    if (entries.length === 0) {
      this.siege.palaceContestStatus = 'secure';
      this.siege.capturingGuildId = null;
      this.siege.captureProgress = 100;
      return;
    }

    if (entries.length === 1) {
      const [onlyGuildId] = entries[0];
      if (onlyGuildId === this.siege.occupyingGuildId) {
        this.siege.palaceContestStatus = 'secure';
        this.siege.capturingGuildId = null;
        this.siege.captureProgress = 100;
      } else {
        this.siege.palaceContestStatus = 'capturing';
        if (this.siege.capturingGuildId !== onlyGuildId) {
          this.siege.capturingGuildId = onlyGuildId;
          this.siege.captureProgress = 18;
        } else {
          this.siege.captureProgress = Math.min(100, this.siege.captureProgress + dtSec * 34);
        }
        if (this.siege.captureProgress >= 100) {
          this.siege.occupyingGuildId = onlyGuildId;
          this.siege.palaceContestStatus = 'secure';
          this.siege.capturingGuildId = null;
          const g = this.getGuild(onlyGuildId);
          const gName = g?.name || onlyGuildId;
          audio.playSiegeHorn();
          const msg = `皇宫易主！【${gName}】肃清敌军，成功占领沙巴克皇宫！`;
          this.addChat('siege', `★ ${msg}`, '#ffd43b');
          this.addSiegeLog('palace', `★ ${msg}`, g?.color || '#ffd43b');
          this.triggerBanner(msg, 'gold', 4500);
          this.evaluateAllGuildOrders(true);
        }
      }
    } else {
      // Multiple rival guilds fighting inside palace simultaneously!
      // If one guild has overwhelming 3:1 dominance inside palace (e.g. >= 5 vs 1 straggler), slow capture
      const [topId, topCnt] = entries[0];
      const secondCnt = entries.slice(1).reduce((s, [, c]) => s + c, 0);
      this.siege.palaceContestStatus = 'contested';
      if (topId !== this.siege.occupyingGuildId && topCnt >= secondCnt * 3 && topCnt >= 4) {
        this.siege.capturingGuildId = topId;
        this.siege.captureProgress = Math.min(95, this.siege.captureProgress + dtSec * 8);
      } else if (this.siege.capturingGuildId) {
        this.siege.captureProgress = Math.max(0, this.siege.captureProgress - dtSec * 12);
        if (this.siege.captureProgress <= 0) this.siege.capturingGuildId = null;
      }
    }
  }

  public reviveAtSiegeCamp() {
    this.scene?.revivePlayer('camp');
  }

  public dismissSettlementModal() {
    this.siege.showSettlementModal = false;
    this.emit(true);
  }

  private tickSiegeSecond() {
    const now = Date.now();
    // Slowly decay PK points while online
    if (this.player.pkPoints > 0 && Math.random() < 0.25) {
      this.player.pkPoints = Math.max(0, this.player.pkPoints - 1);
    }

    // 1. World BOSS respawn timers & real pre-spawn / spawn announcements
    let ecoDirty = false;
    for (const br of this.economy.bossTimers) {
      if (br.status !== 'dead') continue;
      const remMs = br.respawnAt - now;
      const sch = BOSS_SCHEDULES.find((s) => s.id === br.scheduleId);
      const preMs = (sch?.preAnnounceSec ?? 60) * 1000;
      if (remMs <= 0) {
        br.status = 'alive';
        br.respawnAt = 0;
        br.preAnnounced = false;
        ecoDirty = true;
        const msg = `BOSS刷新！【${br.monsterName}】已在【${br.displayLocation}】现身，各大行会速往争夺！`;
        this.addChat('system', `★ ${msg}`, '#ff785a');
        if (br.tierLabel === '终极BOSS' || br.tierLabel === '教主') {
          this.triggerBanner(msg, 'crimson', 4800);
        }
        pushEcoLog(this.economy, 'boss', msg, '#ff785a', now);
        this.scene?.onBossRespawned?.(br.monsterId, br.mapId);
      } else if (!br.preAnnounced && remMs <= preMs && br.tierLabel !== '精英') {
        br.preAnnounced = true;
        const sec = Math.max(5, Math.ceil(remMs / 1000));
        this.addChat('system', `⚠ 预警：BOSS【${br.monsterName}】将在约 ${sec} 秒后于【${br.displayLocation}】刷新！`, '#f2c14e');
      }
    }

    // 2. AI adventurer ecosystem & player stall buyer loop
    const ecoSpeed = Math.max(1, this.gmRates.ecoSpeedMult || 1);
    this.ecoTickAccumSec += ecoSpeed;
    if (this.ecoTickAccumSec >= ECONOMY_CONFIG.aiEcoTickIntervalSec) {
      this.ecoTickAccumSec = 0;
      this.stepWorldEconomy(now);
      ecoDirty = true;
    }

    // 3. Dynamic market price fluctuation cycle
    this.priceTickAccumSec += ecoSpeed;
    if (this.priceTickAccumSec >= ECONOMY_CONFIG.priceTickIntervalSec) {
      this.priceTickAccumSec = 0;
      tickMarketPrices(this.economy, this.siege.active, now);
      ecoDirty = true;
    }

    if (!this.siege.active) {
      if (ecoDirty) this.emit();
      return;
    }

    this.siege.remainingSec = Math.max(0, this.siege.remainingSec - 1);
    this.siege.elapsedSec = this.siege.totalSec - this.siege.remainingSec;
    const elapsed = this.siege.elapsedSec;
    const preset = DURATION_PRESETS[this.siege.durationMode || 15];

    // Accumulate real palace hold seconds
    if (this.siege.occupyingGuildId && this.siege.phase !== 'prepare' && this.siege.phase !== 'rally') {
      this.siegeHoldSecByGuild[this.siege.occupyingGuildId] =
        (this.siegeHoldSecByGuild[this.siege.occupyingGuildId] || 0) + 1;
    }

    // 6-stage state machine transitions
    if (this.siege.phase === 'prepare' && elapsed >= preset.prepareEnd) {
      this.setSiegePhase('rally', '【城外集结】三大行会大军开拔！进攻方列阵护城河南岸，守军登城布防！');
      this.evaluateAllGuildOrders(true);
      this.scene?.onSiegeStateChanged('phase');
    } else if (this.siege.phase === 'rally' && elapsed >= preset.rallyEnd) {
      this.setSiegePhase('gate', '【城门攻防】总攻号角吹响！战士强攻城门，法团火墙压制，战神殿奇袭秘密通道！');
      audio.playSiegeHorn();
      this.evaluateAllGuildOrders(true);
      this.scene?.onSiegeStateChanged('phase');
    } else if (this.siege.phase === 'gate' && !this.siege.gateBroken && elapsed >= preset.gateAutoEnd) {
      // Do NOT fake-destroy the gate; transition tactical phase because tunnel flankers widen the battle inside
      this.setSiegePhase('streets', '【城内巷战】密道奇兵不断涌入城内广场！正门与城内巷战同步白热化！');
      this.evaluateAllGuildOrders(true);
      this.scene?.onSiegeStateChanged('phase');
    } else if (this.siege.phase === 'streets' && elapsed >= preset.streetsEnd) {
      this.setSiegePhase('palace', '【皇宫争夺】最终决战打响！结束时占领沙巴克皇宫的行会将加冕霸主！');
      audio.playSiegeHorn();
      this.evaluateAllGuildOrders(true);
      this.scene?.onSiegeStateChanged('phase');
    } else if (this.siege.remainingSec === 60) {
      this.addChat('siege', '⚔ 沙巴克攻城战仅剩最后 60 秒！速速冲入皇宫！', '#ff6b6b');
      this.addSiegeLog('phase', '倒计时最后 60 秒！全军总攻沙巴克皇宫！', '#ff6b6b');
      this.triggerBanner('沙巴克攻城战最后 60 秒！', 'crimson');
      audio.playSiegeHorn();
    } else if (this.siege.remainingSec === 10) {
      this.addSiegeLog('phase', '最后 10 秒！决定沙巴克归属的时刻！', '#ffd43b');
    } else if (this.siege.remainingSec <= 0) {
      this.finishSiege();
      return;
    }

    // Periodic dynamic guild leader tactical evaluation (every 14s)
    this.leaderEvalCooldownSec -= 1;
    if (this.leaderEvalCooldownSec <= 0) {
      this.leaderEvalCooldownSec = 14;
      this.evaluateAllGuildOrders(false);
    }

    this.emit();
  }

  public finishSiege() {
    if (!this.siege.active && this.siege.phase === 'ended') return;
    const prevOwner = this.getGuild(this.siege.ownerGuildId);
    const prevOwnerName = prevOwner?.name || '铁血盟';

    this.siege.active = false;
    this.siege.phase = 'ended';
    this.siege.phaseLabel = SIEGE_PHASE_LABELS.ended;
    this.siege.ownerGuildId = this.siege.occupyingGuildId || this.siege.ownerGuildId;
    const winner = this.getGuild(this.siege.ownerGuildId);
    this.siege.ownerLeaderName = winner?.leaderName || '铁血战魂';
    this.siege.winnerGuildName = winner?.name || '铁血盟';
    this.siege.winnerLeaderName = winner?.leaderName || '铁血战魂';
    this.siege.winnerColor = winner?.color || '#ffd43b';
    this.siege.taxPool += 250000;
    this.refreshLeaderboard();

    const mvp = this.siege.leaderboard[0];
    const totalKills = Object.values(this.siegeKillsByGuild).reduce((a, b) => a + b, 0);
    const nowDate = new Date();
    const dateLabel = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')} ${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;
    const myG = this.getGuild(this.player.guildId);
    const playerWon = this.isSabukOwnerMember();

    const record: SiegeHistoryRecord = {
      id: genUid('sh'),
      endedAt: Date.now(),
      dateLabel,
      durationMin: this.siege.durationMode || 15,
      actualSec: Math.max(1, this.siege.elapsedSec),
      winnerGuildId: this.siege.ownerGuildId,
      winnerGuildName: this.siege.winnerGuildName,
      winnerLeaderName: this.siege.winnerLeaderName,
      winnerColor: this.siege.winnerColor,
      prevOwnerName,
      gateBroken: this.siege.gateBroken,
      gateBrokenAtSec: this.siege.gateBrokenAtSec,
      totalKills,
      mvpName: mvp?.name || this.siege.winnerLeaderName,
      mvpGuildName: mvp?.guildName || this.siege.winnerGuildName,
      mvpKills: mvp?.kills || 0,
      playerGuildName: myG?.name || (this.siege.playerSiegeKills > 0 || this.siege.playerGateDamage > 0 ? '散人勇士' : '未参战'),
      playerKills: this.siege.playerSiegeKills,
      playerGateDamage: this.siege.playerGateDamage,
      playerWon,
      guildSummary: this.player.guilds
        .map((g) => ({
          name: g.name,
          color: g.color,
          kills: this.siegeKillsByGuild[g.id] || 0,
          holdSeconds: this.siegeHoldSecByGuild[g.id] || 0,
        }))
        .sort((a, b) => b.kills - a.kills),
    };

    this.siege.lastResult = record;
    this.siege.history = [record, ...this.siege.history].slice(0, 20);
    this.siege.showSettlementModal = true;

    this.updateSabukTitle();
    audio.playSiegeHorn();
    const isDefended = prevOwner?.id === winner?.id;
    const msg = isDefended
      ? `攻城战落幕！【${this.siege.winnerGuildName}】(城主：${this.siege.winnerLeaderName}) 成功卫冕沙巴克！`
      : `新王加冕！【${this.siege.winnerGuildName}】(城主：${this.siege.winnerLeaderName}) 攻克沙巴克！`;
    this.addChat('siege', `👑 ${msg}`, '#ffd43b');
    this.addSiegeLog('result', `👑 ${msg}`, '#ffd43b');
    this.triggerBanner(msg, 'gold', 8000);

    if (playerWon) {
      const killBonus = this.siege.playerSiegeKills * 2500;
      const goldReward = 80000 + killBonus;
      this.player.gold += goldReward;
      this.gainExp(25000 + this.siege.playerSiegeKills * 1200);
      this.addChat('system', `沙巴克霸主奖励：金币 +${goldReward.toLocaleString()}，经验已发放，专属称号与全城8折特权生效！`, '#ffd43b');
    } else if (this.siege.playerSiegeKills > 0 || this.siege.playerGateDamage > 0) {
      const partGold = 15000 + this.siege.playerSiegeKills * 1500;
      this.player.gold += partGold;
      this.gainExp(8000 + this.siege.playerSiegeKills * 800);
      this.addChat('system', `沙巴克参战嘉奖：金币 +${partGold.toLocaleString()}（斩杀 ${this.siege.playerSiegeKills} 人，城门伤害 ${this.siege.playerGateDamage.toLocaleString()}）！`, '#8fd3ff');
    }

    this.scene?.onSiegeStateChanged('end');
    this.saveNow();
    this.emit(true);
  }

  // ==================== Party & Friends ====================
  public recruitAiPartyMember(name?: string, cls?: 'warrior' | 'mage' | 'taoist') {
    if (this.party.length >= 6) {
      this.addChat('system', '队伍人数已达上限 (6人)。', '#f28b82');
      return;
    }
    const pool: { name: string; cls: 'warrior' | 'mage' | 'taoist' }[] = [
      { name: '狂战天涯', cls: 'warrior' },
      { name: '烈焰冰心', cls: 'mage' },
      { name: '太清道友', cls: 'taoist' },
      { name: '刀锋行者', cls: 'warrior' },
      { name: '雷电法王', cls: 'mage' },
    ];
    const pick = name && cls ? { name, cls } : pool[this.party.length % pool.length];
    const lv = Math.max(1, this.player.level + Math.floor(Math.random() * 4) - 1);
    const maxHp = getBaseStatsForLevel(pick.cls, lv).hp;
    this.party.push({
      id: genUid('pm'),
      name: pick.name,
      playerClass: pick.cls,
      level: lv,
      hp: maxHp,
      maxHp,
    });
    this.partySynergyDirty = true;
    this.addChat('system', `【${pick.name}】加入了你的队伍！（组队可享经验加成）`, '#7ce8a8');
    this.emit(true);
  }

  public kickPartyMember(id: string) {
    this.party = this.party.filter((m) => m.isPlayer || m.id !== id);
    this.partySynergyDirty = true;
    this.emit(true);
  }

  public useMemorySummon() {
    if (!this.hasFullMemorySet()) {
      this.addChat('system', '需穿戴完整【记忆套装】(头盔/项链/手镯/戒指) 才能发动天地合一！', '#f28b82');
      return;
    }
    this.scene?.summonPartyMemory();
    audio.playPortal();
    this.addChat('system', '★ 发动记忆套装秘术【天地合一】！同会精锐已传送至你身边！', '#ffd43b');
  }

  public addFriend(nameRaw: string) {
    const name = nameRaw.trim().slice(0, 12);
    if (!name) return;
    if (this.player.friends.some((f) => f.name === name)) {
      this.addChat('system', `【${name}】已在你的好友列表中。`, '#d9c598');
      return;
    }
    const classes: ('warrior' | 'mage' | 'taoist')[] = ['warrior', 'mage', 'taoist'];
    this.player.friends.push({
      id: genUid('fr'),
      name,
      playerClass: classes[Math.floor(Math.random() * 3)],
      level: Math.max(15, this.player.level + Math.floor(Math.random() * 10) - 3),
      guildName: this.player.guilds[Math.floor(Math.random() * this.player.guilds.length)]?.name,
      mapName: '盟重土城',
      online: true,
    });
    this.addChat('system', `成功添加好友【${name}】。`, '#7ce8a8');
    this.emit(true);
  }

  public removeFriend(id: string) {
    this.player.friends = this.player.friends.filter((f) => f.id !== id);
    this.emit(true);
  }

  public whisperFriend(name: string, text: string) {
    if (!text.trim()) return;
    this.addChat('whisper', `你对【${name}】说：${text.trim()}`, '#f299c2');
    window.setTimeout(() => {
      this.addChat('whisper', `【${name}】回复：收到！待会儿土城安全区见！`, '#f299c2');
    }, 800);
  }

  // ==================== World / Scene Bridge Actions ====================
  public teleportToMap(mapId: string, x?: number, y?: number, fee = 0) {
    const cfg = MAPS[mapId];
    if (!cfg) return;
    const freeByRing = this.computeStats().activeEffects.includes('teleport');
    const actualFee = freeByRing ? 0 : fee;
    if (actualFee > 0 && this.player.gold < actualFee) {
      this.addChat('system', `传送费不足！需要 ${actualFee.toLocaleString()} 金币。`, '#f28b82');
      return;
    }
    if (actualFee > 0) {
      this.player.gold -= actualFee;
      this.recordGoldSunk(actualFee);
    }
    const tx = x ?? Math.floor(cfg.width / 2);
    const ty = y ?? Math.floor(cfg.height / 2);
    this.activeNpc = null;
    this.scene?.teleportToMap(mapId, tx, ty);
    this.advanceQuest('visit', mapId);
    this.saveNow();
    this.emit(true);
  }

  public castSkill(skillId: string) {
    this.scene?.castSkillById(skillId);
  }

  public pickupNearest() {
    this.scene?.pickupNearestLoot();
  }

  public walkToTile(gx: number, gy: number, run = true) {
    this.scene?.walkToTile?.(gx, gy, run);
  }

  public closeNpc() {
    if (!this.activeNpc) return;
    this.activeNpc = null;
    this.scene?.suppressPointerInput?.(180);
    this.emit(true);
  }

  public clearTarget() {
    this.target = null;
    this.scene?.clearSelectionTarget?.();
    this.emit(true);
  }

  public suppressCanvasInput(ms = 180) {
    this.scene?.suppressPointerInput?.(ms);
  }

  public reviveAtTown() {
    if (!this.isDead) return;
    this.scene?.revivePlayer(false);
  }

  public updateSettings(patch: Partial<GameSettings>) {
    this.player.settings = {
      ...this.player.settings,
      ...patch,
      keyBindings: {
        ...this.player.settings.keyBindings,
        ...(patch.keyBindings || {}),
      },
    };
    this.siege.targetAiCount = this.player.settings.siegeAiTarget;
    audio.setVolumes(this.player.settings.bgmVolume, this.player.settings.sfxVolume, this.player.settings.muted);
    this.scene?.updateDensity();
    this.saveNow();
    this.emit(true);
  }

  // ==================== World Economy, Market, Stall & BOSS Timers ====================
  public recordGoldMinted(amount: number) {
    if (amount > 0) this.economy.metrics.totalGoldMinted += amount;
  }

  public recordGoldSunk(amount: number) {
    if (amount > 0) this.economy.metrics.totalGoldSunk += amount;
  }

  public getItemFairPrice(item: ItemInstance | null, configId?: string): number {
    const cid = item?.configId || configId;
    if (!cid) return 0;
    const cfg = ITEMS[cid];
    if (!cfg) return 0;
    const mult = getPriceMultiplier(this.economy.priceIndex, cid);
    return computeFairMarketPrice(cfg, item, mult);
  }

  public getItemValuationInfo(item: ItemInstance | null, configId?: string): ItemValuationInfo | null {
    return getItemValuationInfo(this.economy, item, configId);
  }

  public getBossRecord(monsterId: string, mapId: string): WorldBossRecord | undefined {
    return this.economy.bossTimers.find((b) => b.monsterId === monsterId && b.mapId === mapId);
  }

  /** Called by MarfaScene whenever a real monster in the active map is killed */
  public syncBossKilledInScene(
    monsterId: string,
    mapId: string,
    killerName: string,
    killerGuild: string,
    killerIsPlayer: boolean,
    notableDropNames: string[] = []
  ): number {
    const rec = this.getBossRecord(monsterId, mapId);
    const mon = MONSTERS[monsterId];
    if (!rec) {
      const baseMs = mon?.respawnMs ?? 15000;
      return Math.max(4000, Math.round(baseMs / Math.max(1, this.gmRates.bossRespawnMult || 1)));
    }
    const sch = BOSS_SCHEDULES.find((s) => s.id === rec.scheduleId);
    const baseSec = sch?.respawnSec ?? 600;
    const respawnMs = Math.max(8000, Math.round((baseSec * 1000) / Math.max(1, this.gmRates.bossRespawnMult || 1)));
    const now = Date.now();
    rec.status = 'dead';
    rec.lastKilledAt = now;
    rec.respawnAt = now + respawnMs;
    rec.respawnDurationMs = respawnMs;
    rec.lastKillerName = killerName;
    rec.lastKillerGuild = killerGuild || '散人';
    rec.lastKillerIsPlayer = killerIsPlayer;
    rec.preAnnounced = false;

    const minStr = respawnMs >= 60000 ? `${Math.round(respawnMs / 60000)}分钟` : `${Math.round(respawnMs / 1000)}秒`;
    const dropStr = notableDropNames.length > 0 ? `，爆出【${notableDropNames.slice(0, 2).join('、')}】` : '';
    const msg = `BOSS击杀！[${rec.lastKillerGuild}]【${killerName}】在【${rec.displayLocation}】斩杀【${rec.monsterName}】${dropStr}！（下次刷新约 ${minStr} 后）`;
    this.addChat('system', `⚔ ${msg}`, killerIsPlayer ? '#ffd43b' : '#ffae52');
    if (rec.tierLabel !== '精英' || killerIsPlayer) {
      this.triggerBanner(msg, killerIsPlayer ? 'gold' : 'crimson', 4800);
    }
    pushEcoLog(this.economy, 'boss', msg, killerIsPlayer ? '#ffd43b' : '#ff9f43', now);
    this.emit(true);
    return respawnMs;
  }

  public getAiActorsForMap(mapId: string, limit = 5): AiEcoActor[] {
    const exact = this.economy.aiActors.filter((a) => a.mapId === mapId);
    if (exact.length >= limit) return exact.slice(0, limit);
    // For BOSS maps, also pull high-level guild hunters matching the stage
    const boss = this.economy.bossTimers.find((b) => b.mapId === mapId);
    const minLv = boss ? Math.max(12, boss.level - 8) : 1;
    const pool = this.economy.aiActors
      .filter((a) => a.mapId !== mapId && a.level >= minLv)
      .sort((a, b) => b.level - a.level);
    return [...exact, ...pool].slice(0, limit);
  }

  public recordSceneAiLootToMarket(actorName: string, item: ItemInstance) {
    const actor = this.economy.aiActors.find((a) => a.name === actorName);
    if (!actor) return;
    listAiItemOnMarket(this.economy, actor, item, Date.now());
  }

  private stepWorldEconomy(now = Date.now()) {
    runAiEcosystemTick(
      this.economy,
      {
        currentPlayerMapId: this.player.mapId,
        playerName: this.player.name,
        siegeActive: this.siege.active,
        stallOpen: this.stallOpen,
        guilds: this.player.guilds,
        bossRespawnMult: this.gmRates.bossRespawnMult,
        onAddSabukTax: (gold) => {
          this.siege.taxPool += gold;
        },
        onPlayerStallSold: (listing, buyer, netGold, taxPaid) => {
          this.player.gold += netGold;
          audio.playGoldPickup();
          this.addChat(
            'system',
            `★ 摆摊成交！【${buyer.name}】以 ${listing.totalPrice.toLocaleString()} 金币买走【${getDisplayItemName(listing.item)}】（实收 ${netGold.toLocaleString()} 金，扣税 ${taxPaid.toLocaleString()} 金）！`,
            '#66f0a8'
          );
          this.scene?.showFloatingText(`售出 +${netGold.toLocaleString()}金`, '#ffd43b');
          if (this.economy.playerStall.length === 0 && this.stallOpen) {
            this.stallOpen = false;
            this.scene?.onStallStateChanged?.(false, this.economy.stallTitle);
            this.addChat('system', '你的摊位商品已全部售罄，已自动收摊。', '#ffd43b');
          }
          this.saveNow();
          this.emit(true);
        },
        onWorldAnnounce: (channel, text, color, bannerTone) => {
          this.addChat(channel, text, color);
          if (bannerTone) this.triggerBanner(text.replace(/^[★✦⚔⚠]\s*/, ''), bannerTone, 4200);
        },
      },
      now
    );
  }

  public setStallTitle(title: string) {
    const clean = title.trim().slice(0, 16) || `${this.player.name}的摊位`;
    this.economy.stallTitle = clean;
    if (this.stallOpen) {
      this.scene?.onStallStateChanged?.(true, clean);
    }
    this.emit(true);
  }

  public togglePlayerStall(forceState?: boolean) {
    const next = typeof forceState === 'boolean' ? forceState : !this.stallOpen;
    if (next) {
      if (this.economy.playerStall.length === 0) {
        this.addChat('system', '请先在【我的摆摊】上架至少一件物品再开摊营业！', '#f28b82');
        return;
      }
      if (!this.inSafeZone) {
        this.addChat('system', '提示：当前不在安全区，已开启寄售摊位（返回城镇安全区可显示实体摊牌）。', '#f2c14e');
      } else {
        this.addChat('system', `★ 摊位【${this.economy.stallTitle}】已开张！过往 AI 冒险者将根据市价自主选购。`, '#66f0a8');
      }
    } else if (this.stallOpen) {
      this.addChat('system', '已收摊暂停营业（已上架物品仍在货架中，可随时重新开摊或下架）。', '#d9c598');
    }
    this.stallOpen = next;
    this.scene?.onStallStateChanged?.(next, this.economy.stallTitle);
    this.emit(true);
  }

  public listPlayerStallItem(bagIdx: number, askTotalPrice: number): boolean {
    if (this.economy.playerStall.length >= ECONOMY_CONFIG.maxPlayerStallSlots) {
      this.addChat('system', `摊位货位已满（最多 ${ECONOMY_CONFIG.maxPlayerStallSlots} 件）！`, '#f28b82');
      return false;
    }
    const inst = this.player.inventory[bagIdx];
    if (!inst) return false;
    if (inst.locked) {
      this.addChat('system', `【${getDisplayItemName(inst)}】已锁定（🔒），无法上架摆摊！请先在背包中解锁。`, '#f28b82');
      return false;
    }
    const cfg = ITEMS[inst.configId];
    if (!cfg) return false;
    const price = Math.max(10, Math.min(99_999_999, Math.floor(askTotalPrice)));
    const fairPrice = this.getItemFairPrice(inst);
    const now = Date.now();
    const myGuild = this.getGuild(this.player.guildId);

    const listing: MarketListing = {
      id: genUid('st'),
      sellerId: this.player.id,
      sellerName: this.player.name,
      sellerGuild: myGuild?.name,
      isPlayerSeller: true,
      item: inst,
      totalPrice: price,
      unitPrice: Math.max(1, Math.round(price / inst.count)),
      fairPrice,
      listedAt: now,
      expiresAt: now + ECONOMY_CONFIG.listingTtlMs * 4,
      mapName: this.getMapConfig().name,
      views: 0,
    };

    this.player.inventory[bagIdx] = null;
    this.economy.playerStall.unshift(listing);
    recountSupply(this.economy.marketListings, this.economy.playerStall, this.economy.priceIndex);
    if (!this.stallOpen) {
      this.stallOpen = true;
      this.scene?.onStallStateChanged?.(true, this.economy.stallTitle);
    }
    const taxEst = Math.max(1, Math.floor(price * ECONOMY_CONFIG.marketTaxRate));
    const netEst = Math.max(0, price - taxEst);
    this.addChat(
      'system',
      `已上架【${getDisplayItemName(inst)}】${inst.count > 1 ? `×${inst.count}` : ''}，标价 ${price.toLocaleString()} 金币（5%税 ${taxEst.toLocaleString()} 金，预计实收 ${netEst.toLocaleString()} 金）。`,
      '#ffd43b'
    );
    this.saveNow();
    this.emit(true);
    return true;
  }

  public cancelPlayerStallItem(listingId: string): boolean {
    const idx = this.economy.playerStall.findIndex((l) => l.id === listingId);
    if (idx < 0) return false;
    const listing = this.economy.playerStall[idx];
    if (!this.addItem(listing.item)) return false;
    this.economy.playerStall.splice(idx, 1);
    recountSupply(this.economy.marketListings, this.economy.playerStall, this.economy.priceIndex);
    if (this.economy.playerStall.length === 0 && this.stallOpen) {
      this.stallOpen = false;
      this.scene?.onStallStateChanged?.(false, this.economy.stallTitle);
    }
    this.addChat('system', `已下架【${getDisplayItemName(listing.item)}】并取回背包。`, '#d9c598');
    this.saveNow();
    this.emit(true);
    return true;
  }

  public buyMarketListing(listingId: string): { ok: boolean; reason?: string } {
    if (this.purchaseBusy) {
      return { ok: false, reason: '交易处理中，请勿重复点击！' };
    }
    if (this.recentlyPurchasedListingIds.has(listingId)) {
      const reason = '该商品刚刚已成交，请勿重复购买！';
      this.addChat('system', reason, '#f28b82');
      this.emit(true);
      return { ok: false, reason };
    }

    this.purchaseBusy = true;
    try {
      const now = Date.now();
      const idx = this.economy.marketListings.findIndex((l) => l.id === listingId);
      if (idx < 0) {
        const reason = '购买失败：该商品已被其他冒险者买走或已下架！';
        this.addChat('system', reason, '#f28b82');
        this.emit(true);
        return { ok: false, reason };
      }

      const listing = this.economy.marketListings[idx];
      if (now >= listing.expiresAt) {
        this.economy.marketListings.splice(idx, 1);
        recountSupply(this.economy.marketListings, this.economy.playerStall, this.economy.priceIndex);
        const reason = '购买失败：该挂单已过期下架，市场列表已刷新！';
        this.addChat('system', reason, '#f28b82');
        this.emit(true);
        return { ok: false, reason };
      }

      const cfg = ITEMS[listing.item.configId];
      if (!cfg) {
        const reason = '购买失败：商品配置异常，已中止交易！';
        this.addChat('system', reason, '#f28b82');
        return { ok: false, reason };
      }

      if (this.player.gold < listing.totalPrice) {
        const diff = listing.totalPrice - this.player.gold;
        const reason = `金币不足！购买【${getDisplayItemName(listing.item)}】需要 ${listing.totalPrice.toLocaleString()} 金币，还差 ${diff.toLocaleString()} 金。`;
        this.addChat('system', reason, '#f28b82');
        return { ok: false, reason };
      }

      const spaceCheck = this.canAddItem(listing.item);
      if (!spaceCheck.ok) {
        const reason = spaceCheck.reason || '背包空间不足，无法购买！';
        this.addChat('system', reason, '#f28b82');
        return { ok: false, reason };
      }

      // Clone item instance for inventory and atomically settle
      const itemCopy: ItemInstance = structuredClone(listing.item);
      if (!this.addItem(itemCopy)) {
        const reason = '背包空间校验未通过，交易已取消（未扣除金币）。';
        this.addChat('system', reason, '#f28b82');
        return { ok: false, reason };
      }

      this.player.gold -= listing.totalPrice;
      this.economy.marketListings.splice(idx, 1);
      this.recentlyPurchasedListingIds.add(listingId);
      if (this.recentlyPurchasedListingIds.size > 40) {
        const first = this.recentlyPurchasedListingIds.values().next().value;
        if (first) this.recentlyPurchasedListingIds.delete(first);
      }

      const taxPaid = Math.max(1, Math.floor(listing.totalPrice * ECONOMY_CONFIG.marketTaxRate));
      const sabukShare = Math.floor(taxPaid * ECONOMY_CONFIG.marketTaxSabukShare);
      const goldSunk = taxPaid - sabukShare;

      const seller = this.economy.aiActors.find((a) => a.id === listing.sellerId);
      if (seller) {
        seller.gold += listing.totalPrice - taxPaid;
        seller.tradesCount += 1;
        seller.lastAction = `向【${this.player.name}】售出【${getDisplayItemName(listing.item)}】`;
        seller.lastActionAt = now;
      }

      const pe = this.economy.priceIndex[listing.item.configId];
      if (pe) {
        pe.tradedVolume += listing.item.count;
        pe.supplyCount = Math.max(0, pe.supplyCount - listing.item.count);
      }
      recountSupply(this.economy.marketListings, this.economy.playerStall, this.economy.priceIndex);

      this.siege.taxPool += sabukShare;
      this.economy.metrics.totalTaxCollected += taxPaid;
      this.economy.metrics.totalGoldSunk += goldSunk;
      this.economy.metrics.playerTradeSpent += listing.totalPrice;
      this.economy.metrics.totalMarketTrades += 1;
      this.economy.metrics.aiTotalGold = this.economy.aiActors.reduce((s, a) => s + a.gold, 0);

      pushTradeRecord(this.economy, {
        timestamp: now,
        kind: 'market_buy',
        buyerName: this.player.name,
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
        involvesPlayer: true,
      });

      pushEcoLog(
        this.economy,
        'trade',
        `【${this.player.name}】从【${listing.sellerName}】处购得【${getDisplayItemName(listing.item)}】(${listing.totalPrice.toLocaleString()}金)。`,
        '#ffd43b',
        now
      );

      audio.playGoldPickup();
      this.addChat(
        'loot',
        `★ 交易成功！从【${listing.sellerName}】购入【${getDisplayItemName(listing.item)}】${
          listing.item.count > 1 ? `×${listing.item.count}` : ''
        }，花费 ${listing.totalPrice.toLocaleString()} 金币（含税 ${taxPaid.toLocaleString()} 金）。`,
        listing.item.isExtreme ? '#66f0a8' : '#ffd43b'
      );
      this.saveNow();
      this.emit(true);
      return { ok: true };
    } finally {
      this.purchaseBusy = false;
    }
  }

  public getPartySynergy(): PartySynergyInfo {
    if (!this.partySynergyDirty && this.cachedPartySynergy) {
      return this.cachedPartySynergy;
    }
    const hasWarrior = this.party.some((m) => m.playerClass === 'warrior');
    const hasMage = this.party.some((m) => m.playerClass === 'mage');
    const hasTaoist = this.party.some((m) => m.playerClass === 'taoist');
    const uniqueClasses = (hasWarrior ? 1 : 0) + (hasMage ? 1 : 0) + (hasTaoist ? 1 : 0);
    const isTrinity = hasWarrior && hasMage && hasTaoist;
    const extraMembers = Math.max(0, this.party.length - 1);

    const expBonus =
      extraMembers * PARTY_SYNERGY_CONFIG.expPerExtraMember +
      (isTrinity
        ? PARTY_SYNERGY_CONFIG.trinityExpBonus
        : uniqueClasses >= 2
        ? PARTY_SYNERGY_CONFIG.duoClassComboBonus
        : 0);
    const dropBonus = isTrinity ? PARTY_SYNERGY_CONFIG.trinityDropBonus : 0;
    const dmgBonus = isTrinity ? PARTY_SYNERGY_CONFIG.trinityDamageBonus : 0;
    const defBonus = isTrinity ? PARTY_SYNERGY_CONFIG.trinityDefenseBonus : 0;

    const info: PartySynergyInfo = {
      memberCount: this.party.length,
      uniqueClasses,
      hasWarrior,
      hasMage,
      hasTaoist,
      isTrinity,
      expBonusPct: Math.round(expBonus * 100),
      dropBonusPct: Math.round(dropBonus * 100),
      dmgBonusPct: Math.round(dmgBonus * 100),
      defBonusPct: Math.round(defBonus * 100),
      label: isTrinity
        ? '战法道铁三角齐聚'
        : uniqueClasses >= 2
        ? '双职业协同'
        : this.party.length > 1
        ? '同职业结伴'
        : '单人独行',
    };
    this.cachedPartySynergy = info;
    this.partySynergyDirty = false;
    return info;
  }

  // ==================== GM Dev Tools (严格隔离，默认全部1×原版复古数值) ====================
  public setGmRates(patch: Partial<GmDebugRates>) {
    this.gmRates = {
      ...this.gmRates,
      ...patch,
    };
    this.addChat(
      'system',
      `[GM] 调试倍率更新：经验 ${this.gmRates.expMult}× · 爆率 ${this.gmRates.dropMult}× · 金币 ${this.gmRates.goldMult}× · BOSS刷新 ${this.gmRates.bossRespawnMult}× · 生态 ${this.gmRates.ecoSpeedMult}×`,
      '#ff9f43'
    );
    this.emit(true);
  }

  public gmResetRatesToAuthentic() {
    this.gmRates = { ...DEFAULT_GM_RATES };
    this.addChat('system', '[GM] 已恢复 1× 原版 1.76 复古数值标准。', '#7ce8a8');
    this.emit(true);
  }

  public gmRespawnAllBosses() {
    let woken = 0;
    for (const br of this.economy.bossTimers) {
      if (br.status === 'dead') {
        br.status = 'alive';
        br.respawnAt = 0;
        br.preAnnounced = false;
        woken++;
        this.scene?.onBossRespawned?.(br.monsterId, br.mapId);
      }
    }
    this.addChat('system', `[GM] 全服 BOSS 刷新倒计时已重置（唤醒 ${woken} 只已倒下 BOSS）。`, '#ff9f43');
    this.emit(true);
  }

  public gmSimulateEconomyBurst(rounds = 3) {
    const now = Date.now();
    for (let i = 0; i < rounds; i++) {
      this.stepWorldEconomy(now + i * 100);
    }
    tickMarketPrices(this.economy, this.siege.active, now);
    this.addChat('system', `[GM] 已立即推进 ${rounds} 轮 AI 生态模拟并更新全服市场行情。`, '#8fd3ff');
    this.emit(true);
  }

  public gmRollDropSample(monsterId: string, trials = 500): {
    monsterName: string;
    trials: number;
    totalEquip: number;
    extreme1to3: number;
    extreme4plus: number;
    rareCount: number;
    topCount: number;
    sampleHighlights: string[];
  } | null {
    const cfg = MONSTERS[monsterId];
    if (!cfg) return null;
    let totalEquip = 0;
    let extreme1to3 = 0;
    let extreme4plus = 0;
    let rareCount = 0;
    let topCount = 0;
    const highlights: string[] = [];
    for (let i = 0; i < trials; i++) {
      const drops = rollMonsterDrops(cfg, { dropMult: this.gmRates.dropMult, allowExtreme: true });
      for (const d of drops) {
        const ic = ITEMS[d.configId];
        if (!ic) continue;
        if (isEquipmentCategory(ic.category)) {
          totalEquip++;
          const pts = getExtremePoints(d);
          if (pts >= 4) {
            extreme4plus++;
            if (highlights.length < 6) highlights.push(`${getDisplayItemName(d)}(+${pts})`);
          } else if (pts >= 1) {
            extreme1to3++;
          }
        }
        if (ic.rarity === 'woma' || ic.rarity === 'zuma') rareCount++;
        if (ic.rarity === 'chiyue' || ic.rarity === 'legendary') {
          topCount++;
          if (highlights.length < 6) highlights.push(getDisplayItemName(d));
        }
      }
    }
    return { monsterName: cfg.name, trials, totalEquip, extreme1to3, extreme4plus, rareCount, topCount, sampleHighlights: highlights };
  }

  public gmSetLevel(lv: number) {
    const clamped = Math.max(1, Math.min(MAX_LEVEL, Math.round(lv)));
    this.player.level = clamped;
    this.player.exp = 0;
    this.invalidateStats();
    const st = this.computeStats();
    this.player.hp = st.maxHp;
    this.player.mp = st.maxMp;
    this.syncPlayerInGuildAndParty();
    audio.playLevelUp();
    this.addChat('system', `[GM] 等级已调整为 ${clamped} 级。`, '#ffd43b');
    this.saveNow();
    this.emit(true);
  }

  public gmAddGold(amount: number) {
    this.player.gold = Math.max(0, this.player.gold + amount);
    audio.playGoldPickup();
    this.addChat('system', `[GM] 金币 +${amount.toLocaleString()}。`, '#ffd43b');
    this.emit(true);
  }

  public gmGiveItem(configId: string, count = 1, forceExtreme = false, forcePoints?: number) {
    const inst = createItemInstance(configId, count, {
      forceExtreme,
      forcePoints,
      sourceTier: 'boss',
    });
    if (!inst) return;
    if (this.addItem(inst)) {
      const pts = getExtremePoints(inst);
      this.addChat('loot', `[GM] 获得物品：【${getDisplayItemName(inst)}】${pts > 0 ? `(+${pts}点)` : ''}×${inst.count}`, pts >= 4 ? '#ff6bd6' : '#ffd43b');
      audio.playRareDrop();
    }
  }

  public gmLearnAllSkills() {
    const list = getSkillsByClass(this.player.playerClass);
    for (const sk of list) {
      const existing = this.player.skills.find((s) => s.skillId === sk.id);
      if (existing) {
        existing.level = sk.maxLevel;
        existing.proficiency = 0;
      } else {
        this.player.skills.push({ skillId: sk.id, level: sk.maxLevel, proficiency: 0 });
      }
    }
    const active = list.filter((s) => s.type !== 'passive').slice(0, 8);
    this.player.quickSkills = new Array(8).fill(null);
    active.forEach((s, i) => {
      this.player.quickSkills[i] = s.id;
    });
    this.invalidateStats();
    audio.playLevelUp();
    this.addChat('system', `[GM] 已习得本职业全部技能并满级 (Lv.3)，已自动绑定至 F1-F8！`, '#ffd43b');
    this.saveNow();
    this.emit(true);
  }

  public gmSpawnMonster(monsterId: string, count = 1) {
    const cfg = MONSTERS[monsterId];
    if (!cfg) return;
    this.scene?.spawnMonsterGm(monsterId, count);
    this.addChat('system', `[GM] 在角色附近刷新了【${cfg.name}】×${count}。`, '#ff9f43');
  }

  public gmFullRestore() {
    const st = this.computeStats();
    this.player.hp = st.maxHp;
    this.player.mp = st.maxMp;
    this.player.pkPoints = 0;
    this.isDead = false;
    this.scene?.revivePlayer(true);
    audio.playHeal();
    this.addChat('system', `[GM] 生命、魔法已回满，PK值已清零。`, '#66e0c2');
    this.emit(true);
  }

  public gmResetAllSaves() {
    clearAllSaves();
    window.location.reload();
  }

  public getSnapshot(): HudSnapshot {
    const now = Date.now();
    const skillCooldowns: Record<string, number> = {};
    for (const [sid, until] of Object.entries(this.skillCooldownUntil)) {
      if (until > now) skillCooldowns[sid] = until - now;
    }
    const nextPriceTickSec = Math.max(
      0,
      Math.ceil((ECONOMY_CONFIG.priceTickIntervalSec - this.priceTickAccumSec) / Math.max(1, this.gmRates.ecoSpeedMult || 1))
    );
    if (this.cachedChatVersion !== this.chatVersion) {
      this.cachedChatVersion = this.chatVersion;
      this.cachedChatTail = this.chat.slice(-80);
    }
    return {
      player: this.player,
      stats: this.computeStats(),
      expNeeded: getExpForLevel(this.player.level),
      buffs: { ...this.buffs },
      skillCooldowns,
      target: this.target ? { ...this.target } : null,
      inSafeZone: this.inSafeZone,
      isDead: this.isDead,
      mapConfig: this.getMapConfig(),
      siege: { ...this.siege, palaceCounts: { ...this.siege.palaceCounts } },
      party: this.party.map((m) => ({ ...m })),
      chat: this.cachedChatTail,
      minimapEntities: this.minimapEntities,
      activeNpc: this.activeNpc,
      perf: { ...this.perf },
      bannerAlert: this.bannerAlert,
      summonInfo: this.summonInfo ? { ...this.summonInfo } : null,
      economy: {
        ...this.economy,
        stallOpen: this.stallOpen,
        nextPriceTickSec,
      },
      partySynergy: this.getPartySynergy(),
      gmRates: { ...this.gmRates },
      onboarding: {
        ...reconcileOnboardingState(this.player),
        dismissedEquipUids: [...(this.player.onboarding?.dismissedEquipUids || [])],
      },
      equipPrompt: findBestEquipPrompt(this.player, this.preferredEquipUid),
      questCompletionFeedback: this.questCompletionFeedback ? { ...this.questCompletionFeedback } : null,
      questHint: resolveQuestHint(this.player, this.getMapConfig(), this.liveQuestMonsterPos),
    };
  }
}
