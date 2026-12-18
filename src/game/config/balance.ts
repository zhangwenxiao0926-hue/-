import { ItemConfig, ItemInstance, ItemRarity, ItemStats, PlayerClass } from '../types';

/**
 * 玛法·沙城争霸 — 独立全局数值与经济平衡配置表 (1.76复古版)
 * 所有成长曲线、打怪路线、极品属性概率、BOSS刷新周期、掉落保护、
 * 交易税率、金币回收与行情波动参数集中管理，禁止硬编码进核心逻辑。
 */

export const MAX_LEVEL = 46;

/**
 * 1-46级 复古传奇递进式经验表 (index = 当前等级, value = 升到下一级所需经验)
 * 1-7级: 轻快上手 (10-15分钟)
 * 8-21级: 矿区/骷髅/毒蛇稳步积累
 * 22-34级: 蜈蚣/石墓/沃玛中坚成长期 (技能与第一套沃玛装备成型)
 * 35-40级: 祖玛/赤月外围核心打宝期 (狗书/烈火/冰咆哮质变)
 * 41-46级: 重装与赤月巅峰冲级 (保留经典1.76长期荣誉感与稀缺价值)
 */
export const LEVEL_EXP_TABLE: Record<number, number> = {
  1: 120,
  2: 240,
  3: 420,
  4: 680,
  5: 1050,
  6: 1550,
  7: 2200,
  8: 3100,
  9: 4200,
  10: 5600,
  11: 7400,
  12: 9600,
  13: 12400,
  14: 15800,
  15: 20000,
  16: 25200,
  17: 31500,
  18: 39000,
  19: 48000,
  20: 58500,
  21: 71000,
  22: 86000,
  23: 104000,
  24: 125000,
  25: 150000,
  26: 180000,
  27: 216000,
  28: 260000,
  29: 312000,
  30: 375000,
  31: 450000,
  32: 540000,
  33: 650000,
  34: 780000,
  35: 960000,
  36: 1200000,
  37: 1520000,
  38: 1920000,
  39: 2450000,
  40: 3200000,
  41: 4200000,
  42: 5500000,
  43: 7200000,
  44: 9400000,
  45: 12500000,
  46: 99999999,
};

export function getBalanceExpForLevel(level: number): number {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return LEVEL_EXP_TABLE[lv] ?? 99999999;
}

/**
 * 1-46级 分段成长地图与经济消耗指南
 */
export interface GrowthStageConfig {
  id: string;
  minLevel: number;
  maxLevel: number;
  title: string;
  phaseNote: string;
  mapIds: string[];
  primaryMapId: string;
  coreMonsters: string[];
  recommendedPotions: string;
  potionCostPerMin: string;
  goldYieldPerMin: string;
  expYieldRating: string;
  targetGear: string[];
  classSynergyTip: string;
  teleportFee: number;
}

export const GROWTH_STAGES: GrowthStageConfig[] = [
  {
    id: 'stage_1_7',
    minLevel: 1,
    maxLevel: 7,
    title: '初入玛法 · 新手起步',
    phaseNote: '熟悉走位、普攻与捡物，完成新手村清剿任务凑齐基础青铜装备。',
    mapIds: ['ginkgo_valley', 'border_village', 'biqi_forest'],
    primaryMapId: 'ginkgo_valley',
    coreMonsters: ['鸡', '鹿', '稻草人', '钉耙猫', '多钩猫'],
    recommendedPotions: '金创药(小) / 魔法药(小)',
    potionCostPerMin: '80 - 200 金币',
    goldYieldPerMin: '350 - 750 金币',
    expYieldRating: '约 450 / 分',
    targetGear: ['乌木剑', '青铜剑', '轻型盔甲', '初级技能书'],
    classSynergyTip: '1级即自带入门技（基础剑术/火球术/治愈术），12–19级可回书店研习抗拒火环/施毒术/攻杀剑术。',
    teleportFee: 0,
  },
  {
    id: 'stage_8_14',
    minLevel: 8,
    maxLevel: 14,
    title: '比奇历练 · 森林与比奇矿区',
    phaseNote: '转战比奇城周边森林与矿区，开始出现主动攻击怪物，留意小极品首饰与中量药水。',
    mapIds: ['biqi_forest', 'snake_valley', 'biqi_mine'],
    primaryMapId: 'biqi_forest',
    coreMonsters: ['半兽人', '骷髅', '红蛇', '僵尸'],
    recommendedPotions: '金创药(中) / 魔法药(中)',
    potionCostPerMin: '450 - 900 金币',
    goldYieldPerMin: '900 - 1,800 金币',
    expYieldRating: '约 1,400 / 分',
    targetGear: ['青铜头盔', '道士头盔', '铁手镯', '11-19级技能书'],
    classSynergyTip: '法师配道士加血最省药；战士需备足小红药与随机传送卷。',
    teleportFee: 500,
  },
  {
    id: 'stage_15_21',
    minLevel: 15,
    maxLevel: 21,
    title: '远赴大漠 · 尸王矿区与毒蛇山谷',
    phaseNote: '进入中级过渡期，蹲守尸王争夺中高级技能书，或穿越毒蛇山谷进驻盟重土城。',
    mapIds: ['biqi_mine', 'snake_valley', 'woma_forest', 'mengzhong_province'],
    primaryMapId: 'biqi_mine',
    coreMonsters: ['僵尸', '红蛇', '虎蛇', '尸王(精英)'],
    recommendedPotions: '金创药(中/大) / 魔法药(中)',
    potionCostPerMin: '1,100 - 2,200 金币',
    goldYieldPerMin: '1,800 - 3,600 金币',
    expYieldRating: '约 3,200 / 分',
    targetGear: ['八荒', '海魂', '半月', '雷电术/召唤骷髅/刺杀剑术'],
    classSynergyTip: '比奇矿区空间紧凑，建议战士卡位、道士施毒治疗、法师雷电点杀。',
    teleportFee: 1000,
  },
  {
    id: 'stage_22_28',
    minLevel: 22,
    maxLevel: 28,
    title: '中坚崛起 · 封魔谷与沃玛寺庙',
    phaseNote: '22级换职业重甲！石墓前层与封魔谷练级赚金稳定，沃玛寺庙出产沃玛首饰与建会号角。',
    mapIds: ['woma_forest', 'woma_temple', 'fengmo_valley', 'stone_tomb_1', 'stone_tomb_2'],
    primaryMapId: 'woma_temple',
    coreMonsters: ['沃玛卫士', '红野猪', '黑野猪', '沃玛教主(BOSS)'],
    recommendedPotions: '强效金创药 / 强效魔法药 / 太阳水(小)',
    potionCostPerMin: '2,400 - 4,800 金币',
    goldYieldPerMin: '3,800 - 7,500 金币',
    expYieldRating: '约 7,500 / 分',
    targetGear: ['重盔甲/魔法长袍/灵魂战衣', '炼狱/魔杖/银蛇', '沃玛首饰', '沃玛号角'],
    classSynergyTip: '法师铺火墙拉怪效率翻倍；沃玛教主必须配道士红绿毒压回血。',
    teleportFee: 2000,
  },
  {
    id: 'stage_29_34',
    minLevel: 29,
    maxLevel: 34,
    title: '黄金打宝 · 石墓猪洞与死亡山谷',
    phaseNote: '石墓七层“烧猪”是1.76最经典回忆！白野猪与邪恶毒蛇可爆35级终极书与裁决级武器。',
    mapIds: ['stone_tomb_4', 'stone_tomb_6', 'stone_tomb_7', 'death_valley'],
    primaryMapId: 'stone_tomb_7',
    coreMonsters: ['红野猪', '黑野猪', '白野猪(精英)', '邪恶毒蛇(精英)', '触龙神(BOSS)'],
    recommendedPotions: '强效金创药 / 强效魔法药 / 强效太阳水',
    potionCostPerMin: '4,500 - 8,500 金币',
    goldYieldPerMin: '6,000 - 12,500 金币',
    expYieldRating: '约 14,000 / 分',
    targetGear: ['井中月/无极棍', '裁决/骨玉/龙纹(极稀)', '烈火/冰咆哮/召唤神兽(书)'],
    classSynergyTip: '触龙神高魔御免疫魔法，需战士刺杀主力输出、道士施毒加血、法师清周围小虫。',
    teleportFee: 3000,
  },
  {
    id: 'stage_35_40',
    minLevel: 35,
    maxLevel: 40,
    title: '行会争锋 · 祖玛寺庙与苍月禁地',
    phaseNote: '35级迎来职业质变！行会之间围绕祖玛教主、黄泉教主、牛魔王展开激烈争夺。',
    mapIds: ['zuma_temple_1', 'zuma_temple_5', 'zuma_temple_7', 'zuma_throne', 'cangyue_island', 'bone_cave'],
    primaryMapId: 'zuma_throne',
    coreMonsters: ['祖玛雕像', '祖玛卫士', '祖玛弓箭手', '祖玛教主(BOSS)', '黄泉教主(BOSS)'],
    recommendedPotions: '强效金创药 / 强效魔法药 / 强效太阳水 / 随机卷',
    potionCostPerMin: '8,000 - 15,000 金币',
    goldYieldPerMin: '9,500 - 18,000 金币',
    expYieldRating: '约 24,000 / 分',
    targetGear: ['裁决之杖', '骨玉权杖', '龙纹剑', '祖玛套装', '记忆套装'],
    classSynergyTip: '战法道铁三角齐聚可触发 +12% 经验与 +8% 爆率协同，开荒教主大厅收益最高。',
    teleportFee: 5000,
  },
  {
    id: 'stage_41_46',
    minLevel: 41,
    maxLevel: 46,
    title: '玛法巅峰 · 赤月魔窟与沙城争霸',
    phaseNote: '全服顶级猎场！赤月恶魔与牛魔王产出赤月三职业套装、重装神甲、三大神器与特戒。',
    mapIds: ['bairimen', 'redmoon_canyon', 'demon_altar', 'redmoon_lair', 'bull_temple', 'sabuk_city'],
    primaryMapId: 'redmoon_lair',
    coreMonsters: ['月魔蜘蛛', '双头金刚(BOSS)', '双头血魔(BOSS)', '牛魔王(BOSS)', '赤月恶魔(BOSS)'],
    recommendedPotions: '强效太阳水(大量) / 疗伤药 / 祝福油',
    potionCostPerMin: '14,000 - 28,000 金币',
    goldYieldPerMin: '13,000 - 26,000 金币(靠极品与BOSS暴富)',
    expYieldRating: '约 36,000 / 分',
    targetGear: ['圣战/法神/天尊套装', '天魔神甲/法神披风/天尊道袍', '屠龙/嗜魂法杖/逍遥扇', '麻痹/复活/护身戒指'],
    classSynergyTip: '顶级打宝靠行会清场与铁三角配合：道士双毒隐身抗魔，战士隔位刺杀，法师冰咆哮清蜘蛛。',
    teleportFee: 8000,
  },
];

export function getGrowthStageForLevel(level: number): GrowthStageConfig {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return (
    GROWTH_STAGES.find((s) => lv >= s.minLevel && lv <= s.maxLevel) ||
    GROWTH_STAGES[GROWTH_STAGES.length - 1]
  );
}

/**
 * 组队与战法道职业配合协同系数
 */
export const PARTY_SYNERGY_CONFIG = {
  expPerExtraMember: 0.06,        // 每多1名队友 +6% 经验
  trinityExpBonus: 0.12,          // 战+法+道齐聚额外 +12% 经验
  trinityDropBonus: 0.08,         // 战+法+道齐聚额外 +8% 装备掉率
  trinityDamageBonus: 0.06,       // 战+法+道齐聚额外 +6% 输出
  trinityDefenseBonus: 0.05,      // 战+法+道齐聚额外 +5% 减伤
  duoClassComboBonus: 0.04,       // 2种不同职业 +4% 经验
} as const;

/**
 * 装备稀缺度与爆率平衡缩放 (基于 monsters.ts 原始掉落表做真实1.76稀缺度校正)
 * 普通游戏下严格保持稀缺感，绝不为测试调高；测试倍率统一由 GM 面板控制。
 */
export const DROP_BALANCE = {
  /** 按稀有度缩放怪物基础掉率，确保普通/沃玛/祖玛/赤月/神器梯度清晰 */
  rarityChanceScale: {
    normal: 1.0,
    fine: 0.88,
    woma: 0.62,
    zuma: 0.42,
    chiyue: 0.30,
    legendary: 0.18,
  } as Record<ItemRarity, number>,
  /** 技能书额外稀缺度缩放 */
  rareBookChanceScale: 0.58,
  /** 药水/卷轴保持充足补给 */
  consumableChanceScale: 1.0,
  /** 金币产出全局平衡系数 */
  goldDropScale: 0.92,
  /** 怪物经验全局平衡系数 (1.0 为 1.76 标准) */
  expGainScale: 1.0,
  /** 单只普通怪最多同时掉落的装备件数（避免满地垃圾） */
  maxEquipDropsNormal: 2,
  maxEquipDropsElite: 4,
  maxEquipDropsBoss: 7,
  /** 跨级惩罚/奖励：高于怪物12级以上略微降低掉率与经验，防止无脑虐低级刷金 */
  overLevelThreshold: 12,
  overLevelMinFactor: 0.45,
} as const;

/**
 * 极品装备随机属性生成配置 (1-3点为主，极少数4-6点逆天大极品)
 */
export type DropSourceTier = 'starter' | 'normal' | 'elite' | 'boss' | 'shop';

export const EXTREME_ROLL_CONFIG = {
  /** 触发极品的基础概率（按怪物阶层） */
  triggerChanceBySource: {
    starter: 0.075,
    normal: 0.115,
    elite: 0.165,
    boss: 0.24,
    shop: 0.025, // 商店偶发买到小极品的经典惊喜！
  } as Record<DropSourceTier, number>,
  /** 高阶装备出极品更稀缺、更有价值 */
  rarityTriggerMult: {
    normal: 1.15,
    fine: 1.05,
    woma: 0.92,
    zuma: 0.78,
    chiyue: 0.68,
    legendary: 0.55,
  } as Record<ItemRarity, number>,
  /**
   * 极品附加总点数权重分布 (普通触发)
   * +1: 58%, +2: 26%, +3: 11.5%, +4: 3.4%, +5: 0.9%, +6: 0.2%
   */
  pointDistribution: [
    { pts: 1, weight: 580 },
    { pts: 2, weight: 260 },
    { pts: 3, weight: 115 },
    { pts: 4, weight: 34 },
    { pts: 5, weight: 9 },
    { pts: 6, weight: 2 },
  ],
  /** BOSS 掉落触发极品时略微提升高点数权重 */
  bossPointDistribution: [
    { pts: 1, weight: 460 },
    { pts: 2, weight: 290 },
    { pts: 3, weight: 165 },
    { pts: 4, weight: 60 },
    { pts: 5, weight: 20 },
    { pts: 6, weight: 5 },
  ],
  /** 触发全服世界公告的极品点数阈值 */
  worldAnnounceMinPoints: 4,
  /** 极品点数对应市价溢价倍率 (指数级稀缺溢价) */
  valueMultiplierByPoints: {
    0: 1.0,
    1: 1.75,
    2: 3.2,
    3: 6.4,
    4: 13.5,
    5: 28.0,
    6: 56.0,
  } as Record<number, number>,
  /** 武器/项链幸运值市价溢价 (每+1幸运) */
  luckPremiumPerPoint: 0.55,
  /** 极品本职业主属性偏向概率 */
  classBiasChance: 0.68,
  /** 极少数概率额外附带幸运+1或攻速+1（仅限+3以上极品） */
  rareLuckChance: 0.08,
  rareAtkSpeedChance: 0.06,
} as const;

export function getExtremePoints(item?: ItemInstance | null): number {
  if (!item) return 0;
  if (typeof item.extremePoints === 'number' && item.extremePoints > 0) {
    return item.extremePoints;
  }
  if (!item.bonus) return 0;
  let total = 0;
  const b = item.bonus;
  total += (b.dcMin ?? 0) + (b.dcMax ?? 0);
  total += (b.mcMin ?? 0) + (b.mcMax ?? 0);
  total += (b.scMin ?? 0) + (b.scMax ?? 0);
  total += (b.acMin ?? 0) + (b.acMax ?? 0);
  total += (b.macMin ?? 0) + (b.macMax ?? 0);
  total += (b.accuracy ?? 0) + (b.agility ?? 0) + (b.luck ?? 0) + (b.attackSpeed ?? 0);
  total += Math.round(((b.hpBonus ?? 0) + (b.mpBonus ?? 0)) / 15);
  return total;
}

export function getExtremeTierMeta(pts: number): {
  label: string;
  prefix: string;
  color: string;
  tier: 'none' | 'minor' | 'great' | 'rare' | 'mythic';
} {
  if (pts >= 5) return { label: `传世神品 +${pts}`, prefix: '神品·', color: '#ffae42', tier: 'mythic' };
  if (pts === 4) return { label: `罕见大极品 +4`, prefix: '罕世·', color: '#ff6bd6', tier: 'rare' };
  if (pts === 3) return { label: `大极品 +3`, prefix: '大极品·', color: '#42f5c8', tier: 'great' };
  if (pts >= 1) return { label: `小极品 +${pts}`, prefix: '极品·', color: '#66f0a8', tier: 'minor' };
  return { label: '', prefix: '', color: '#dcd4c4', tier: 'none' };
}

/**
 * 真实的地面装备掉落保护时间与消失时间 (毫秒)
 */
export const LOOT_PROTECTION_CONFIG = {
  normalProtectMs: 20_000,     // 普通物品/金币归属保护 20 秒
  rareProtectMs: 35_000,       // 沃玛/祖玛/极品装备归属保护 35 秒
  bossProtectMs: 45_000,       // BOSS/赤月/神器/大极品归属保护 45 秒
  despawnNormalMs: 120_000,    // 普通物品 2 分钟未拾取消失
  despawnRareMs: 240_000,      // 稀有/极品物品 4 分钟未拾取消失
  maxGroundLootsPerMap: 96,
} as const;

/**
 * 全服核心 BOSS / 重点精英真实刷新周期表 (单位: 秒)
 * 跨地图持久化倒计时，绝不会因切图重置；GM面板可独立加速测试。
 */
export interface BossScheduleConfig {
  id: string;
  monsterId: string;
  mapId: string;
  displayLocation: string;
  respawnSec: number;         // 真实刷新间隔（秒）
  preAnnounceSec: number;     // 刷新前多少秒全服预警
  minContestLevel: number;    // AI行会参与争夺的最低等级
  aiHuntChancePerMin: number; // 玩家不在该图时，每分钟AI行会发起讨伐的概率
  signatureDrops: string[];
  tierLabel: '精英' | '教主' | '终极BOSS';
}

export const BOSS_SCHEDULES: BossScheduleConfig[] = [
  {
    id: 'boss_corpseking',
    monsterId: 'b_corpseking',
    mapId: 'biqi_mine',
    displayLocation: '比奇矿区 · 尸王矿洞',
    respawnSec: 420, // 7 分钟
    preAnnounceSec: 45,
    minContestLevel: 20,
    aiHuntChancePerMin: 0.08,
    signatureDrops: ['召唤骷髅(书)', '半月弯刀(书)', '魔法盾(书)', '召唤神兽(书)'],
    tierLabel: '精英',
  },
  {
    id: 'boss_whiteboar',
    monsterId: 'b_whiteboar',
    mapId: 'stone_tomb_7',
    displayLocation: '石墓七层 · 猪洞大厅',
    respawnSec: 480, // 8 分钟
    preAnnounceSec: 45,
    minContestLevel: 28,
    aiHuntChancePerMin: 0.09,
    signatureDrops: ['炼狱/井中月', '烈火剑法(书)', '冰咆哮(书)', '召唤神兽(书)', '裁决(极稀)'],
    tierLabel: '精英',
  },
  {
    id: 'boss_evilsnake',
    monsterId: 'b_evilsnake',
    mapId: 'stone_tomb_7',
    displayLocation: '石墓七层 · 蛇王密室',
    respawnSec: 540, // 9 分钟
    preAnnounceSec: 45,
    minContestLevel: 30,
    aiHuntChancePerMin: 0.07,
    signatureDrops: ['无极棍', '裁决/骨玉/龙纹', '记忆项链', '祝福油'],
    tierLabel: '精英',
  },
  {
    id: 'boss_womaleader',
    monsterId: 'b_womaleader',
    mapId: 'woma_temple',
    displayLocation: '沃玛寺庙 · 教主大厅',
    respawnSec: 900, // 15 分钟
    preAnnounceSec: 60,
    minContestLevel: 28,
    aiHuntChancePerMin: 0.06,
    signatureDrops: ['沃玛号角', '沃玛套装', '记忆头盔/手镯', '传送戒指'],
    tierLabel: '教主',
  },
  {
    id: 'boss_chulong',
    monsterId: 'b_chulong',
    mapId: 'death_valley',
    displayLocation: '死亡山谷 · 死亡棺材',
    respawnSec: 960, // 16 分钟
    preAnnounceSec: 60,
    minContestLevel: 32,
    aiHuntChancePerMin: 0.055,
    signatureDrops: ['井中月', '黑铁头盔', '裁决/龙纹', '麻痹戒指', '屠龙(极稀)'],
    tierLabel: '教主',
  },
  {
    id: 'boss_zumaleader',
    monsterId: 'b_zumaleader',
    mapId: 'zuma_throne',
    displayLocation: '祖玛寺庙 · 教主之家',
    respawnSec: 1200, // 20 分钟
    preAnnounceSec: 60,
    minContestLevel: 35,
    aiHuntChancePerMin: 0.05,
    signatureDrops: ['裁决/骨玉/龙纹', '祖玛首饰套', '复活/护身/隐身戒指', '屠龙/嗜魂'],
    tierLabel: '教主',
  },
  {
    id: 'boss_diamond',
    monsterId: 'b_diamond',
    mapId: 'demon_altar',
    displayLocation: '赤月峡谷 · 恶魔祭坛',
    respawnSec: 1500, // 25 分钟
    preAnnounceSec: 60,
    minContestLevel: 38,
    aiHuntChancePerMin: 0.04,
    signatureDrops: ['法神套装', '法神披风', '血饮', '祝福油'],
    tierLabel: '教主',
  },
  {
    id: 'boss_blooddemon',
    monsterId: 'b_blooddemon',
    mapId: 'demon_altar',
    displayLocation: '赤月峡谷 · 恶魔祭坛',
    respawnSec: 1500, // 25 分钟
    preAnnounceSec: 60,
    minContestLevel: 38,
    aiHuntChancePerMin: 0.04,
    signatureDrops: ['圣战套装', '天魔神甲', '裁决之杖', '祝福油'],
    tierLabel: '教主',
  },
  {
    id: 'boss_yellowspring',
    monsterId: 'b_yellowspring',
    mapId: 'bone_cave',
    displayLocation: '苍月岛 · 骨魔洞五层',
    respawnSec: 1620, // 27 分钟
    preAnnounceSec: 60,
    minContestLevel: 39,
    aiHuntChancePerMin: 0.04,
    signatureDrops: ['逍遥扇', '龙纹/骨玉', '法神/天尊重装', '记忆/隐身戒指'],
    tierLabel: '教主',
  },
  {
    id: 'boss_bullking',
    monsterId: 'b_bullking',
    mapId: 'bull_temple',
    displayLocation: '苍月岛 · 牛魔寺庙大厅',
    respawnSec: 1800, // 30 分钟
    preAnnounceSec: 90,
    minContestLevel: 40,
    aiHuntChancePerMin: 0.035,
    signatureDrops: ['屠龙', '逍遥扇', '嗜魂法杖', '天魔神甲', '麻痹戒指'],
    tierLabel: '终极BOSS',
  },
  {
    id: 'boss_redmoon',
    monsterId: 'b_redmoon',
    mapId: 'redmoon_lair',
    displayLocation: '赤月峡谷 · 赤月魔穴',
    respawnSec: 2100, // 35 分钟
    preAnnounceSec: 90,
    minContestLevel: 41,
    aiHuntChancePerMin: 0.03,
    signatureDrops: ['天尊套装', '天尊道袍', '复活/护身戒指', '三大神器'],
    tierLabel: '终极BOSS',
  },
];

/**
 * 经济流通、摆摊、AI交易市场与价格波动参数
 */
export const ECONOMY_CONFIG = {
  /** NPC回收售价比例 (低于市价，鼓励玩家通过摆摊/市场交易流通) */
  npcSellRatio: 0.38,
  /** NPC商店买药/装备进入沙巴克国库的税率 */
  npcShopSabukTaxRate: 0.05,
  /** 普修 / 特修费用占装备基础价比例 */
  normalRepairRatio: 0.14,
  specialRepairMultiplier: 3.0,
  /** 沙巴克占领行会全城商铺折扣 */
  sabukOwnerDiscount: 0.80,
  /** 玩家摆摊 / AI市场交易总税率 5% = 3% 沙巴克国库 + 2% 系统回收(防通胀) */
  marketTaxRate: 0.05,
  marketTaxSabukShare: 0.60, // 3% 进国库，剩余 2% 销毁
  /** 摆摊最大货位 */
  maxPlayerStallSlots: 12,
  /** AI 交易市场最大活跃挂单数 */
  maxMarketListings: 42,
  /** 挂单有效期 (毫秒, 60 分钟) */
  listingTtlMs: 3600_000,
  /** 市场价格指数刷新间隔 (秒) */
  priceTickIntervalSec: 30,
  /** AI 生态后台模拟周期 (秒) */
  aiEcoTickIntervalSec: 5,
  /** 价格波动上下限倍率 */
  minPriceMult: 0.62,
  maxPriceMult: 1.88,
  /** 每次波动的均值回归力度 */
  meanReversionRate: 0.08,
  /** 攻城战期间补给品/祝福油需求溢价 */
  siegeSupplyDemandBoost: 0.14,
  /** 价格历史记录最大点数 (用于折线图) */
  maxPriceHistoryPoints: 18,
  /** 交易记录最大保留条数 */
  maxTradeRecords: 120,
  /** AI 江湖动态日志最大保留条数 */
  maxAiEcoLogs: 60,
  /** 稀有度对应的市场基准溢价（相对 NPC 标价，体现非商店产出装备的真实稀缺价值） */
  rarityMarketBaseMult: {
    normal: 1.0,
    fine: 1.25,
    woma: 1.85,
    zuma: 2.8,
    chiyue: 4.2,
    legendary: 6.5,
  } as Record<ItemRarity, number>,
} as const;

/**
 * 重点行情追踪商品清单 (在“行情波动”标签展示实时走势)
 */
export const TRACKED_MARKET_ITEM_IDS: string[] = [
  'sp_bless_oil',
  'sp_woma_horn',
  'sp_repair_oil',
  'pt_sun_l',
  'bk_war_fire',
  'bk_mage_iceroar',
  'bk_tao_beast',
  'bk_mage_shield',
  'wp_lianyu',
  'wp_jingzhongyue',
  'wp_caijue',
  'wp_guyu',
  'wp_longwen',
  'wp_tulong',
  'wp_shihun',
  'wp_xiaoyao',
  'rg_liliang',
  'rg_zibiluo',
  'rg_taitan',
  'rg_shengzhan',
  'rg_fashen',
  'rg_tianzun',
  'ar_tianmo',
  'rg_paralyze',
  'rg_revive',
];

/**
 * 物品真实公允市价估算 (融合稀有度稀缺系数 + 极品点数指数溢价 + 幸运溢价 + 耐久折损 + 实时行情倍率)
 */
export function computeFairMarketPrice(
  cfg: ItemConfig,
  item?: ItemInstance | null,
  marketMultiplier = 1.0
): number {
  const count = item?.count ?? 1;
  const rarityMult =
    cfg.category === 'potion' || cfg.category === 'scroll'
      ? 1.0
      : ECONOMY_CONFIG.rarityMarketBaseMult[cfg.rarity] ?? 1.0;

  const baseUnit = Math.max(20, cfg.price * rarityMult);
  const pts = getExtremePoints(item);
  const clampedPts = Math.min(6, Math.max(0, pts));
  const extremeMult = EXTREME_ROLL_CONFIG.valueMultiplierByPoints[clampedPts] ?? 1.0;

  const extraLuck = Math.max(0, (item?.luck ?? 0) - (cfg.stats?.luck ?? 0));
  const luckMult = 1 + extraLuck * EXTREME_ROLL_CONFIG.luckPremiumPerPoint;

  const duraRatio =
    item && cfg.maxDura > 100
      ? Math.max(0.55, 0.72 + 0.28 * (item.dura / Math.max(1, item.maxDura)))
      : 1.0;

  const unit = Math.max(
    10,
    Math.round((baseUnit * extremeMult * luckMult * duraRatio * marketMultiplier) / 10) * 10
  );
  return unit * count;
}

/**
 * 根据挂牌价与公允市价的比值，评估 AI 购买意愿
 */
export function evaluateStallPriceAppeal(
  askPrice: number,
  fairPrice: number
): { label: string; color: string; buyChancePerTick: number; ratio: number } {
  const ratio = fairPrice > 0 ? askPrice / fairPrice : 1;
  if (ratio <= 0.78) return { label: '抄底价 · 极易秒出', color: '#4ade80', buyChancePerTick: 0.42, ratio };
  if (ratio <= 0.96) return { label: '实惠价 · 成交较快', color: '#66f0a8', buyChancePerTick: 0.22, ratio };
  if (ratio <= 1.12) return { label: '公允市价 · 稳步出售', color: '#ffd43b', buyChancePerTick: 0.11, ratio };
  if (ratio <= 1.32) return { label: '小幅溢价 · 等待有缘人', color: '#fb923c', buyChancePerTick: 0.04, ratio };
  return { label: '定价偏高 · AI 难以接受', color: '#f87171', buyChancePerTick: 0.005, ratio };
}

/**
 * 计算单件装备的综合战力评分（供 AI 自主判断是否更换更强装备）
 */
export function scoreEquipmentForClass(
  cfg: ItemConfig,
  item: ItemInstance | null | undefined,
  cls: PlayerClass
): number {
  const s: ItemStats = cfg.stats || {};
  const b: ItemStats = item?.bonus || {};
  const dc = (s.dcMin ?? 0) + (s.dcMax ?? 0) * 1.45 + (b.dcMin ?? 0) + (b.dcMax ?? 0) * 1.55;
  const mc = (s.mcMin ?? 0) + (s.mcMax ?? 0) * 1.45 + (b.mcMin ?? 0) + (b.mcMax ?? 0) * 1.55;
  const sc = (s.scMin ?? 0) + (s.scMax ?? 0) * 1.45 + (b.scMin ?? 0) + (b.scMax ?? 0) * 1.55;
  const def =
    ((s.acMin ?? 0) + (s.acMax ?? 0) + (b.acMin ?? 0) + (b.acMax ?? 0)) * 0.9 +
    ((s.macMin ?? 0) + (s.macMax ?? 0) + (b.macMin ?? 0) + (b.macMax ?? 0)) * 0.85;
  const util =
    ((s.accuracy ?? 0) + (b.accuracy ?? 0)) * 2.2 +
    ((s.agility ?? 0) + (b.agility ?? 0)) * 2.0 +
    ((item?.luck ?? s.luck ?? 0) + (b.luck ?? 0)) * 6.0 +
    ((s.attackSpeed ?? 0) + (b.attackSpeed ?? 0)) * 4.5 +
    ((s.hpBonus ?? 0) + (b.hpBonus ?? 0)) * 0.2 +
    ((s.mpBonus ?? 0) + (b.mpBonus ?? 0)) * 0.1;

  const main = cls === 'warrior' ? dc : cls === 'mage' ? mc : sc;
  return Math.round(main * 2.4 + def + util + cfg.reqLevel * 0.4);
}

/**
 * GM 调试倍率默认配置（正常游戏永远为 1.0 原版复古数值）
 */
export interface GmDebugRates {
  expMult: number;
  dropMult: number;
  goldMult: number;
  bossRespawnMult: number;
  ecoSpeedMult: number;
}

export const DEFAULT_GM_RATES: GmDebugRates = {
  expMult: 1,
  dropMult: 1,
  goldMult: 1,
  bossRespawnMult: 1,
  ecoSpeedMult: 1,
};

export const AI_ECOSYSTEM_CONFIG = {
  /** 持久活跃的 AI 江湖玩家总数（分布于三大行会与散人阵营） */
  totalPersistentActors: 36,
  /** 散人 AI 达到该等级后开始自主申请加入行会 */
  minGuildJoinLevel: 18,
  /** AI 低于该药水数量时回城买药 */
  lowPotionThreshold: 6,
  /** AI 单次补给购买药水数量 */
  restockPotionCount: 16,
  /** 单瓶药水平均成本（按等级档位） */
  potionCostByLevel: (lv: number) => (lv >= 35 ? 1100 : lv >= 22 ? 480 : 140),
  /** AI 挂牌价相对公允市价的浮动区间 */
  listingPriceMinFactor: 0.82,
  listingPriceMaxFactor: 1.24,
} as const;
