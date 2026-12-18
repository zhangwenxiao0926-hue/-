export type PlayerClass = 'warrior' | 'mage' | 'taoist';
export type Gender = 'male' | 'female';

export type EquipSlot =
  | 'weapon'
  | 'armor'
  | 'helmet'
  | 'necklace'
  | 'braceletL'
  | 'braceletR'
  | 'ringL'
  | 'ringR';

export type ItemCategory =
  | 'weapon'
  | 'armor'
  | 'helmet'
  | 'necklace'
  | 'bracelet'
  | 'ring'
  | 'potion'
  | 'scroll'
  | 'book'
  | 'special'
  | 'gold';

export type ItemRarity = 'normal' | 'fine' | 'woma' | 'zuma' | 'chiyue' | 'legendary';

export type WeaponVisual =
  | 'none'
  | 'wood'
  | 'iron'
  | 'blade'
  | 'heavy'
  | 'judge'
  | 'dragon'
  | 'wand'
  | 'staff'
  | 'bone'
  | 'blood'
  | 'soul'
  | 'tao_sword'
  | 'silver_snake'
  | 'wuji'
  | 'dragon_sword'
  | 'fan';

export type ArmorVisual = 'cloth' | 'light' | 'medium' | 'heavy' | 'epic' | 'god';

export interface ItemStats {
  dcMin?: number; // 攻击下限
  dcMax?: number; // 攻击上限
  mcMin?: number; // 魔法下限
  mcMax?: number; // 魔法上限
  scMin?: number; // 道术下限
  scMax?: number; // 道术上限
  acMin?: number; // 防御下限
  acMax?: number; // 防御上限
  macMin?: number; // 魔御下限
  macMax?: number; // 魔御上限
  hpBonus?: number;
  mpBonus?: number;
  accuracy?: number; // 准确
  agility?: number; // 敏捷
  luck?: number; // 幸运
  attackSpeed?: number;
}

export type SpecialEffect =
  | 'paralyze' // 麻痹戒指
  | 'revive' // 复活戒指
  | 'magic_shield_ring' // 护身戒指
  | 'teleport' // 传送戒指
  | 'stealth' // 隐身戒指
  | 'memory_set'; // 记忆套装

export interface ItemConfig {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: ItemRarity;
  reqLevel: number;
  reqClass?: PlayerClass;
  reqGender?: Gender;
  weight: number;
  maxDura: number;
  price: number; // 金币购买价
  stackable?: boolean;
  maxStack?: number;
  stats?: ItemStats;
  setName?: string;
  specialEffect?: SpecialEffect;
  weaponVisual?: WeaponVisual;
  armorVisual?: ArmorVisual;
  iconKey: string;
  iconColor: string;
  v2Icon?: string;
  description: string;
  // Consumable effects
  healHp?: number;
  healMp?: number;
  instantHeal?: boolean;
  scrollType?: 'random' | 'home' | 'dungeon';
  skillId?: string;
  isBlessOil?: boolean;
  isWomaHorn?: boolean;
  isRepairOil?: boolean;
}

export interface ItemInstance {
  uid: string;
  configId: string;
  count: number;
  dura: number;
  maxDura: number;
  luck: number;
  bonus?: ItemStats; // 随机极品属性
  isExtreme?: boolean;
  extremePoints?: number; // 极品附加总点数 (1-3常见, 4-6罕见逆天)
  locked?: boolean; // 装备/物品锁定状态，锁定后不可出售、丢弃或上架
}

export type SkillType = 'passive' | 'melee' | 'projectile' | 'target_aoe' | 'self_aoe' | 'buff' | 'heal' | 'summon' | 'teleport' | 'ground_dot' | 'beam' | 'dash';

export interface SkillConfig {
  id: string;
  name: string;
  playerClass: PlayerClass;
  type: SkillType;
  reqLevel: number;
  mpCost: number;
  cooldownMs: number;
  range: number; // in isometric grid tiles
  aoeRadius?: number;
  basePower: number;
  scaling: number; // multiplier on DC/MC/SC
  durationMs?: number;
  maxLevel: number;
  trainNeeds: [number, number, number]; // proficiency needed for Lv1->2, 2->3, 3 max
  iconColor: string;
  iconSymbol: string;
  vfx:
    | 'slash'
    | 'power_slash'
    | 'pierce'
    | 'halfmoon'
    | 'charge'
    | 'fire_slash'
    | 'fireball'
    | 'fire_ring'
    | 'lightning'
    | 'blink'
    | 'firewall'
    | 'beam'
    | 'magic_shield'
    | 'hell_thunder'
    | 'ice_roar'
    | 'heal'
    | 'spirit'
    | 'poison'
    | 'talisman'
    | 'stealth'
    | 'ghost_shield'
    | 'holy_armor'
    | 'summon_skeleton'
    | 'summon_beast';
  description: string;
}

export interface LearnedSkill {
  skillId: string;
  level: number; // 0..3
  proficiency: number;
}

export type MonsterArchetype =
  | 'chicken'
  | 'deer'
  | 'scarecrow'
  | 'cat'
  | 'orc'
  | 'orc_elite'
  | 'snake'
  | 'skeleton'
  | 'zombie'
  | 'centipede'
  | 'maggot'
  | 'bug'
  | 'bee'
  | 'boar'
  | 'woma'
  | 'zuma_statue'
  | 'zuma_guard'
  | 'zuma_archer'
  | 'spider'
  | 'demon'
  | 'worm_boss'
  | 'bull_boss'
  | 'altar_boss'
  | 'corpse_king'
  | 'summon_skel'
  | 'summon_beast';

export interface DropEntry {
  itemId: string;
  chance: number; // 0..1
  minCount?: number;
  maxCount?: number;
  announce?: boolean;
}

export interface MonsterConfig {
  id: string;
  name: string;
  tier: 'starter' | 'normal' | 'elite' | 'boss';
  archetype: MonsterArchetype;
  primaryColor: string;
  secondaryColor: string;
  scale: number;
  level: number;
  maxHp: number;
  dcMin: number;
  dcMax: number;
  ac: number;
  mac: number;
  attackRange: number;
  attackCooldownMs: number;
  moveSpeed: number; // tiles per second
  aggroRange: number;
  aggressive: boolean;
  exp: number;
  goldMin: number;
  goldMax: number;
  respawnMs: number;
  bossSkill?: 'aoe_slam' | 'lightning_nova' | 'poison_mist' | 'fire_wave' | 'paralyze_bite' | 'summon_minions';
  drops: DropEntry[];
}

export type MapTheme =
  | 'village'
  | 'forest'
  | 'town'
  | 'canyon'
  | 'mine'
  | 'temple'
  | 'desert'
  | 'desert_town'
  | 'cave'
  | 'tomb'
  | 'zuma'
  | 'redmoon'
  | 'island'
  | 'bull'
  | 'bone'
  | 'sabuk'
  | 'palace'
  | 'secret'
  | 'shop';

export type MapRegion = 'starter' | 'mid' | 'high' | 'siege';

export interface MapPortal {
  id: string;
  x: number;
  y: number;
  radius?: number;
  targetMapId: string;
  targetX: number;
  targetY: number;
  label: string;
}

export type NpcRole =
  | 'weapon'
  | 'armor'
  | 'potion'
  | 'grocer'
  | 'warehouse'
  | 'veteran'
  | 'book'
  | 'king'
  | 'guard'
  | 'sabuk_lord';

export interface MapNpcDef {
  id: string;
  name: string;
  title: string;
  role: NpcRole;
  x: number;
  y: number;
  color: string;
  greeting: string;
  shopItems?: string[];
}

export interface MonsterSpawnZone {
  monsterId: string;
  count: number;
  x: number;
  y: number;
  radius: number;
}

export interface SafeZone {
  x: number;
  y: number;
  radius: number;
}

export interface MapBuildingDef {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  style: 'house' | 'shop' | 'palace' | 'temple' | 'tower';
  doorX?: number;
  doorY?: number;
}

export interface MapConfig {
  id: string;
  name: string;
  region: MapRegion;
  theme: MapTheme;
  width: number;
  height: number;
  recommendedLevel: string;
  isDark?: boolean;
  isTown?: boolean;
  isSiegeMap?: boolean;
  isPalaceMap?: boolean;
  allowRandomScroll?: boolean;
  homeMapId: string;
  homeX: number;
  homeY: number;
  seed: number;
  worldPos: { x: number; y: number }; // percentage 0..100 for World Map UI
  bgm: 'town' | 'field' | 'cave' | 'siege';
  safeZones: SafeZone[];
  portals: MapPortal[];
  npcs: MapNpcDef[];
  buildings: MapBuildingDef[];
  spawns: MonsterSpawnZone[];
  description: string;
}

export type PkMode = 'peace' | 'all' | 'guild' | 'group' | 'karma';
export type NameColor = 'white' | 'gray' | 'red';

export type GuildRole = 'leader' | 'vice' | 'member';

export interface GuildMember {
  id: string;
  name: string;
  playerClass: PlayerClass;
  level: number;
  role: GuildRole;
  isPlayer?: boolean;
  online: boolean;
  contribution: number;
}

export type GuildStrategy = 'fortress_defense' | 'frontal_assault' | 'flank_ambush' | 'balanced';

export type SiegeOrder =
  | 'rally_camp'      // 营地集结整备
  | 'defend_gate'     // 死守沙城城门
  | 'guard_tunnel'    // 封锁秘密通道
  | 'defend_palace'   // 固守皇宫核心
  | 'assault_gate'    // 全军强攻城门
  | 'flank_secret'    // 密道奇袭包抄
  | 'contest_plaza'   // 争夺城内广场
  | 'storm_palace'    // 总攻沙巴克皇宫
  | 'regroup_heal';   // 暂避锋芒回血

export type SiegeDurationMode = 5 | 15 | 30;

export interface GuildData {
  id: string;
  name: string;
  color: string;
  bannerText: string;
  notice: string;
  leaderName: string;
  level: number;
  funds: number;
  members: GuildMember[];
  allies: string[]; // guild IDs
  enemies: string[]; // guild IDs
  siegeRegistered: boolean;
  kills: number;
  strategy?: GuildStrategy;
  rosterSize?: number; // target 20-30 AI combatants
  createdAt: number;
}

export type SiegePhase =
  | 'idle'
  | 'prepare' // 第一阶段：准备阶段
  | 'rally'   // 第二阶段：城外集结
  | 'gate'    // 第三阶段：城门攻防
  | 'streets' // 第四阶段：城内巷战
  | 'palace'  // 第五阶段：皇宫争夺
  | 'ended';  // 第六阶段：攻城结算

export interface SiegeGuildStats {
  guildId: string;
  guildName: string;
  color: string;
  leaderName: string;
  strategy: GuildStrategy;
  strategyLabel: string;
  order: SiegeOrder;
  orderLabel: string;
  totalCount: number;
  aliveCount: number;
  deadCount: number;
  retreatingCount: number;
  warriors: number;
  mages: number;
  taoists: number;
  summonsAlive: number;
  palaceCount: number;
  siegeKills: number;
  siegeDeaths: number;
  gateDamage: number;
  holdSeconds: number;
  isDefender: boolean;
  isManualOrder?: boolean;
}

export interface SiegeLeaderboardEntry {
  id: string;
  name: string;
  playerClass: PlayerClass;
  guildId: string;
  guildName: string;
  guildColor: string;
  kills: number;
  deaths: number;
  streak: number;
  gateDamage: number;
  isPlayer?: boolean;
  isLeader?: boolean;
}

export interface SiegeBattleLogEntry {
  id: string;
  time: string;
  elapsedSec: number;
  kind: 'phase' | 'order' | 'gate' | 'palace' | 'kill' | 'streak' | 'flank' | 'result';
  text: string;
  color: string;
}

export interface SiegeHistoryRecord {
  id: string;
  endedAt: number;
  dateLabel: string;
  durationMin: SiegeDurationMode;
  actualSec: number;
  winnerGuildId: string;
  winnerGuildName: string;
  winnerLeaderName: string;
  winnerColor: string;
  prevOwnerName: string;
  gateBroken: boolean;
  gateBrokenAtSec?: number;
  totalKills: number;
  mvpName: string;
  mvpGuildName: string;
  mvpKills: number;
  playerGuildName: string;
  playerKills: number;
  playerGateDamage: number;
  playerWon: boolean;
  guildSummary: { name: string; color: string; kills: number; holdSeconds: number }[];
}

export interface SiegeState {
  active: boolean;
  phase: SiegePhase;
  phaseLabel: string;
  durationMode: SiegeDurationMode;
  remainingSec: number;
  totalSec: number;
  elapsedSec: number;
  gateHp: number;
  gateMaxHp: number;
  gateBroken: boolean;
  gateBrokenAtSec?: number;
  gateMilestonesHit: number[];
  ownerGuildId: string; // 当前沙巴克归属行会
  ownerLeaderName: string; // 当前城主名
  occupyingGuildId: string; // 当前皇宫占领行会
  palaceContestStatus: 'secure' | 'contested' | 'capturing';
  capturingGuildId: string | null;
  captureProgress: number; // 0..100
  palaceCounts: Record<string, number>;
  participatingGuildIds: string[];
  guildOrders: Record<string, SiegeOrder>;
  manualOrders: Record<string, boolean>;
  guildStats: SiegeGuildStats[];
  leaderboard: SiegeLeaderboardEntry[];
  battleLog: SiegeBattleLogEntry[];
  activeAiCount: number;
  activeSummonCount: number;
  targetAiCount: number;
  winnerGuildName?: string;
  winnerLeaderName?: string;
  winnerColor?: string;
  showSettlementModal?: boolean;
  lastResult?: SiegeHistoryRecord;
  history: SiegeHistoryRecord[];
  playerSiegeKills: number;
  playerSiegeDeaths: number;
  playerGateDamage: number;
  playerPalaceSec: number;
  taxPool: number;
  lastClaimTime: number;
  scheduledHour: number; // 默认20点
}

export interface QuestConfig {
  id: string;
  title: string;
  description: string;
  reqLevel: number;
  targetType: 'kill' | 'visit' | 'equip' | 'guild' | 'siege';
  targetId: string;
  targetName: string;
  targetCount: number;
  rewardExp: number;
  rewardGold: number;
  rewardItems?: { itemId: string; count: number }[];
  nextQuestId?: string;
}

export interface QuestProgress {
  questId: string;
  count: number;
  completed: boolean;
  claimed: boolean;
}

export type ChatChannel = 'all' | 'system' | 'guild' | 'loot' | 'whisper' | 'siege';

export interface ChatMessage {
  id: string;
  channel: ChatChannel;
  sender?: string;
  text: string;
  timestamp: string;
  color?: string;
}

export interface FriendEntry {
  id: string;
  name: string;
  playerClass: PlayerClass;
  level: number;
  guildName?: string;
  mapName: string;
  online: boolean;
}

export interface PartyMember {
  id: string;
  name: string;
  playerClass: PlayerClass;
  level: number;
  hp: number;
  maxHp: number;
  isLeader?: boolean;
  isPlayer?: boolean;
}

export interface KeyBindings {
  skills: string[]; // F1..F8
  potions: string[]; // 1..6
  bag: string;
  character: string;
  skillPanel: string;
  guild: string;
  worldMap: string;
  pickup: string;
}

export interface GameSettings {
  bgmVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  showAllLootNames: boolean;
  autoPickupGold: boolean;
  autoPickupPotions: boolean;
  siegeAiTarget: number; // 30..90, default 64
  monsterDensity: number; // 0.5..2.0
  autoScalePerformance: boolean;
  uiScale: 'compact' | 'standard' | 'large';
  fontSize: 'standard' | 'large' | 'xlarge';
  devMode: boolean;
  keyBindings: KeyBindings;
}

export interface ComputedStats {
  maxHp: number;
  maxMp: number;
  dcMin: number;
  dcMax: number;
  mcMin: number;
  mcMax: number;
  scMin: number;
  scMax: number;
  acMin: number;
  acMax: number;
  macMin: number;
  macMax: number;
  luck: number;
  accuracy: number;
  agility: number;
  maxWeight: number;
  currentWeight: number;
  equippedWeight: number;
  maxEquipWeight: number;
  attackSpeedMs: number;
  activeEffects: SpecialEffect[];
  activeSetBonuses: string[];
}

export interface BuffState {
  magicShieldUntil: number;
  ghostShieldUntil: number;
  holyArmorUntil: number;
  stealthUntil: number;
  poisonUntil: number;
  poisonType?: 'green' | 'red';
  poisonDamage?: number;
  paralyzedUntil: number;
  fireSlashReadyUntil: number;
}

export interface GroundLoot {
  id: string;
  mapId: string;
  x: number;
  y: number;
  item?: ItemInstance;
  gold?: number;
  droppedAt: number;
  rare?: boolean;
  ownerId?: string;
  ownerName?: string;
  ownerGuildId?: string | null;
  protectedUntil?: number;
}

// ==================== BOSS刷新 / AI生态 / 摆摊与交易市场 ====================
export interface WorldBossRecord {
  scheduleId: string;
  monsterId: string;
  monsterName: string;
  mapId: string;
  mapName: string;
  displayLocation: string;
  tierLabel: '精英' | '教主' | '终极BOSS';
  level: number;
  status: 'alive' | 'dead';
  respawnAt: number; // epoch ms when dead
  respawnDurationMs: number;
  lastKilledAt?: number;
  lastKillerName?: string;
  lastKillerGuild?: string;
  lastKillerIsPlayer?: boolean;
  preAnnounced?: boolean;
  signatureDrops: string[];
}

export type AiEcoActivity =
  | 'grinding'
  | 'boss_hunt'
  | 'shopping'
  | 'trading'
  | 'siege'
  | 'upgrading';

export interface AiEcoActor {
  id: string;
  name: string;
  playerClass: PlayerClass;
  level: number;
  exp: number;
  gold: number;
  potions: number;
  guildId: string | null;
  guildName: string;
  guildColor: string;
  mapId: string;
  mapName: string;
  activity: AiEcoActivity;
  weaponId: string;
  armorId: string;
  helmetId: string | null;
  weaponExtreme: number;
  gearScore: number;
  kills: number;
  bossKills: number;
  tradesCount: number;
  lastAction: string;
  lastActionAt: number;
  isLeader?: boolean;
}

export interface AiEcoLogEntry {
  id: string;
  time: string;
  kind: 'level' | 'upgrade' | 'drop' | 'boss' | 'guild' | 'shop' | 'trade';
  text: string;
  color: string;
}

export interface MarketListing {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerGuild?: string;
  isPlayerSeller: boolean;
  item: ItemInstance;
  totalPrice: number;
  unitPrice: number;
  fairPrice: number;
  listedAt: number;
  expiresAt: number;
  mapName: string;
  views: number;
}

export interface MarketPriceEntry {
  itemId: string;
  basePrice: number;
  currentPrice: number;
  multiplier: number;
  prevMultiplier: number;
  supplyCount: number;
  tradedVolume: number;
  demandScore: number;
  history: number[]; // multiplier samples over real ticks
}

export interface TradeRecord {
  id: string;
  timestamp: number;
  timeLabel: string;
  kind: 'market_buy' | 'stall_sell' | 'ai_trade' | 'npc_buy' | 'npc_sell';
  buyerName: string;
  sellerName: string;
  itemName: string;
  itemConfigId: string;
  rarity: ItemRarity;
  isExtreme?: boolean;
  extremePoints?: number;
  count: number;
  totalPrice: number;
  taxPaid: number;
  sabukTaxShare: number;
  goldSunk: number;
  involvesPlayer: boolean;
}

export interface EconomyMetrics {
  totalGoldMinted: number;
  totalGoldSunk: number;
  totalTaxCollected: number;
  playerTradeEarned: number;
  playerTradeSpent: number;
  totalMarketTrades: number;
  aiTotalGold: number;
  lastPriceTickAt: number;
}

export interface PartySynergyInfo {
  memberCount: number;
  uniqueClasses: number;
  hasWarrior: boolean;
  hasMage: boolean;
  hasTaoist: boolean;
  isTrinity: boolean;
  expBonusPct: number;
  dropBonusPct: number;
  dmgBonusPct: number;
  defBonusPct: number;
  label: string;
}

export interface WorldEconomySaveData {
  bossTimers: WorldBossRecord[];
  aiActors: AiEcoActor[];
  aiLogs: AiEcoLogEntry[];
  marketListings: MarketListing[];
  playerStall: MarketListing[];
  stallTitle: string;
  priceIndex: Record<string, MarketPriceEntry>;
  tradeHistory: TradeRecord[];
  metrics: EconomyMetrics;
}

export interface WorldEconomySnapshot extends WorldEconomySaveData {
  stallOpen: boolean;
  nextPriceTickSec: number;
}

export type OnboardingStep = 'move' | 'attack' | 'claim' | 'equip' | 'rakecat' | 'done';

export interface OnboardingState {
  step: OnboardingStep;
  completed: boolean;
  skipped: boolean;
  trackerCollapsed: boolean;
  dismissedEquipUids: string[];
}

export interface EquipStatDelta {
  label: string;
  deltaMin: number;
  deltaMax?: number;
  valueText: string;
}

export interface EquipPromptCandidate {
  item: ItemInstance;
  slot: EquipSlot;
  currentItem: ItemInstance | null;
  deltas: EquipStatDelta[];
  scoreGain: number;
}

export interface QuestCompletionFeedback {
  questId: string;
  title: string;
  rewardExp: number;
  rewardGold: number;
  rewardItems: { itemId: string; count: number }[];
  turnInNpcName?: string;
  turnInMapId?: string;
  completedAt: number;
}

export interface QuestHintInfo {
  questId: string;
  mapId: string;
  targetKind: 'monster' | 'npc' | 'portal';
  targetId: string;
  label: string;
  x: number;
  y: number;
  readyToClaim: boolean;
}

export interface PlayerSaveData {
  id: string;
  name: string;
  playerClass: PlayerClass;
  gender: Gender;
  level: number;
  exp: number;
  hp: number;
  mp: number;
  gold: number;
  mapId: string;
  x: number;
  y: number;
  pkMode: PkMode;
  pkPoints: number;
  grayUntil: number;
  guildId: string | null;
  guildRole: GuildRole;
  title: string;
  equipment: Partial<Record<EquipSlot, ItemInstance>>;
  inventory: (ItemInstance | null)[]; // 40 slots
  warehouse: (ItemInstance | null)[]; // 40 slots
  quickPotions: (string | null)[]; // 6 configIds bound to 1-6
  quickSkills: (string | null)[]; // 8 skillIds bound to F1-F8
  skills: LearnedSkill[];
  quests: QuestProgress[];
  friends: FriendEntry[];
  kills: number;
  bossKills: number;
  createdAt: number;
  updatedAt: number;
  // Saved world state
  guilds: GuildData[];
  sabukOwnerGuildId: string;
  sabukTaxPool: number;
  siegeHistory?: SiegeHistoryRecord[];
  worldEconomy?: WorldEconomySaveData;
  onboarding?: OnboardingState;
  settings: GameSettings;
}

export interface TargetSnapshot {
  id: string;
  name: string;
  kind: 'monster' | 'ai' | 'gate' | 'npc';
  level?: number;
  hp: number;
  maxHp: number;
  tier?: 'starter' | 'normal' | 'elite' | 'boss';
  guildName?: string;
  guildColor?: string;
  nameColor?: NameColor;
}

export interface MinimapEntity {
  x: number;
  y: number;
  kind: 'monster' | 'boss' | 'npc' | 'portal' | 'ai_ally' | 'ai_enemy' | 'ai_neutral' | 'summon' | 'gate';
  isQuestTarget?: boolean;
}

export interface PerformanceSnapshot {
  fps: number;
  monsterCount: number;
  aiCount: number;
  lootCount: number;
  vfxCount: number;
}

export interface HudSnapshot {
  player: PlayerSaveData;
  stats: ComputedStats;
  expNeeded: number;
  buffs: BuffState;
  skillCooldowns: Record<string, number>; // remaining ms
  target: TargetSnapshot | null;
  inSafeZone: boolean;
  isDead: boolean;
  mapConfig: MapConfig;
  siege: SiegeState;
  party: PartyMember[];
  chat: ChatMessage[];
  minimapEntities: MinimapEntity[];
  activeNpc: MapNpcDef | null;
  perf: PerformanceSnapshot;
  bannerAlert: { id: string; text: string; tone: 'gold' | 'crimson' | 'cyan' } | null;
  summonInfo: { name: string; hp: number; maxHp: number; level: number } | null;
  economy: WorldEconomySnapshot;
  partySynergy: PartySynergyInfo;
  onboarding: OnboardingState;
  equipPrompt: EquipPromptCandidate | null;
  questCompletionFeedback: QuestCompletionFeedback | null;
  questHint: QuestHintInfo | null;
  gmRates: {
    expMult: number;
    dropMult: number;
    goldMult: number;
    bossRespawnMult: number;
    ecoSpeedMult: number;
  };
}

// Reserved multiplayer extension interfaces (Node.js / WebSocket / Firebase)
export interface NetworkPacket {
  type: 'move' | 'attack' | 'skill' | 'chat' | 'loot' | 'sync_state' | 'siege_event';
  senderId: string;
  payload: Record<string, unknown>;
  timestamp: number;
}

export interface IMultiplayerAdapter {
  readonly mode: 'local' | 'websocket' | 'firebase';
  readonly connected: boolean;
  connect(endpoint: string, token?: string): Promise<void>;
  disconnect(): void;
  send(packet: NetworkPacket): void;
  onMessage(handler: (packet: NetworkPacket) => void): () => void;
  saveCharacterRemote?(data: PlayerSaveData): Promise<void>;
  loadCharacterRemote?(characterId: string): Promise<PlayerSaveData | null>;
}
