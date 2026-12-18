import { PlayerClass, QuestConfig } from '../types';
import { getBalanceExpForLevel, MAX_LEVEL as BALANCE_MAX_LEVEL } from './balance';

export const MAX_LEVEL = BALANCE_MAX_LEVEL;

/**
 * 1-46级经验曲线统一读取 balance.ts 独立配置表
 */
export function getExpForLevel(level: number): number {
  return getBalanceExpForLevel(level);
}

export function getBaseStatsForLevel(playerClass: PlayerClass, level: number) {
  const lv = Math.max(1, Math.min(MAX_LEVEL, level));
  if (playerClass === 'warrior') {
    return {
      hp: Math.floor(58 + lv * 14 + lv * lv * 0.34),
      mp: Math.floor(22 + lv * 3.5),
      dcMin: Math.floor(3 + lv * 0.45),
      dcMax: Math.floor(6 + lv * 0.82),
      mcMin: 0,
      mcMax: 1,
      scMin: 0,
      scMax: 1,
      acMin: Math.floor(lv * 0.22),
      acMax: Math.floor(2 + lv * 0.42),
      macMin: Math.floor(lv * 0.12),
      macMax: Math.floor(1 + lv * 0.24),
      maxWeight: 60 + lv * 8,
    };
  }
  if (playerClass === 'mage') {
    return {
      hp: Math.floor(38 + lv * 6.2 + lv * lv * 0.12),
      mp: Math.floor(46 + lv * 16 + lv * lv * 0.28),
      dcMin: Math.floor(1 + lv * 0.16),
      dcMax: Math.floor(3 + lv * 0.32),
      mcMin: Math.floor(2 + lv * 0.45),
      mcMax: Math.floor(5 + lv * 0.88),
      scMin: 0,
      scMax: 1,
      acMin: Math.floor(lv * 0.1),
      acMax: Math.floor(1 + lv * 0.22),
      macMin: Math.floor(lv * 0.22),
      macMax: Math.floor(2 + lv * 0.42),
      maxWeight: 42 + lv * 4,
    };
  }
  // taoist
  return {
    hp: Math.floor(48 + lv * 9.8 + lv * lv * 0.21),
    mp: Math.floor(38 + lv * 11 + lv * lv * 0.18),
    dcMin: Math.floor(2 + lv * 0.28),
    dcMax: Math.floor(5 + lv * 0.52),
    mcMin: 0,
    mcMax: 2,
    scMin: Math.floor(2 + lv * 0.42),
    scMax: Math.floor(5 + lv * 0.8),
    acMin: Math.floor(lv * 0.16),
    acMax: Math.floor(1 + lv * 0.32),
    macMin: Math.floor(lv * 0.2),
    macMax: Math.floor(2 + lv * 0.38),
    maxWeight: 50 + lv * 6,
  };
}

export const CLASS_NAMES: Record<PlayerClass, string> = {
  warrior: '战士',
  mage: '法师',
  taoist: '道士',
};

export const QUESTS: QuestConfig[] = [
  {
    id: 'q_01_village',
    title: '初入玛法：清剿稻草人',
    description: '银杏山谷外围稻草人作乱，击杀5只稻草人向村中老兵复命。',
    reqLevel: 1,
    targetType: 'kill',
    targetId: 'm_scarecrow',
    targetName: '稻草人',
    targetCount: 5,
    rewardExp: 320,
    rewardGold: 1200,
    rewardItems: [
      { itemId: 'wp_bronze_sword', count: 1 },
      { itemId: 'pt_hp_s', count: 8 },
      { itemId: 'pt_mp_s', count: 5 },
    ],
    nextQuestId: 'q_02_cats',
  },
  {
    id: 'q_02_cats',
    title: '兽害渐起：驱逐钉耙猫',
    description: '森林边缘的钉耙猫偷袭商队，击杀6只钉耙猫并收集战利品。',
    reqLevel: 3,
    targetType: 'kill',
    targetId: 'm_rakecat',
    targetName: '钉耙猫',
    targetCount: 6,
    rewardExp: 780,
    rewardGold: 3000,
    rewardItems: [
      { itemId: 'ar_light', count: 1 },
      { itemId: 'sc_random', count: 3 },
      { itemId: 'sc_home', count: 2 },
    ],
    nextQuestId: 'q_03_biqi',
  },
  {
    id: 'q_03_biqi',
    title: '前往王城：拜访比奇城',
    description: '沿着传送门或通过老兵前往玛法王都【比奇城】，熟悉各大商铺与国王大殿。',
    reqLevel: 5,
    targetType: 'visit',
    targetId: 'biqi_city',
    targetName: '比奇城',
    targetCount: 1,
    rewardExp: 1100,
    rewardGold: 5000,
    rewardItems: [
      { itemId: 'pt_hp_m', count: 10 },
      { itemId: 'pt_mp_m', count: 10 },
    ],
    nextQuestId: 'q_04_mine',
  },
  {
    id: 'q_04_mine',
    title: '矿区异动：清扫僵尸',
    description: '比奇矿区深处涌出大量僵尸，击杀8只僵尸探查尸王下落。',
    reqLevel: 12,
    targetType: 'kill',
    targetId: 'm_zombie',
    targetName: '僵尸',
    targetCount: 8,
    rewardExp: 4500,
    rewardGold: 15000,
    rewardItems: [
      { itemId: 'hm_daoshi', count: 1 },
      { itemId: 'pt_sun_s', count: 5 },
    ],
    nextQuestId: 'q_05_mengzhong',
  },
  {
    id: 'q_05_mengzhong',
    title: '远征大漠：抵达盟重土城',
    description: '穿越毒蛇山谷或经老兵传送抵达【盟重土城】，开启中高级狩猎之旅。',
    reqLevel: 18,
    targetType: 'visit',
    targetId: 'mengzhong_town',
    targetName: '盟重土城',
    targetCount: 1,
    rewardExp: 8000,
    rewardGold: 28000,
    rewardItems: [
      { itemId: 'pt_hp_l', count: 12 },
      { itemId: 'pt_mp_l', count: 12 },
    ],
    nextQuestId: 'q_06_woma',
  },
  {
    id: 'q_06_woma',
    title: '教主之威：讨伐沃玛教主',
    description: '深入沃玛寺庙击败【沃玛教主】，夺取创建行会所需的沃玛号角！',
    reqLevel: 24,
    targetType: 'kill',
    targetId: 'b_womaleader',
    targetName: '沃玛教主',
    targetCount: 1,
    rewardExp: 25000,
    rewardGold: 88000,
    rewardItems: [
      { itemId: 'sp_bless_oil', count: 2 },
      { itemId: 'pt_sun_l', count: 8 },
    ],
    nextQuestId: 'q_07_guild',
  },
  {
    id: 'q_07_guild',
    title: '兄弟同心：加入或创建行会',
    description: '打开行会面板(G)加入铁血盟、王者归来或战神殿，或凭沃玛号角自立门户。',
    reqLevel: 20,
    targetType: 'guild',
    targetId: 'any',
    targetName: '加入行会',
    targetCount: 1,
    rewardExp: 18000,
    rewardGold: 50000,
    rewardItems: [{ itemId: 'sp_repair_oil', count: 2 }],
    nextQuestId: 'q_08_sabuk',
  },
  {
    id: 'q_08_sabuk',
    title: '沙城争霸：决战沙巴克',
    description: '踏入【沙巴克城】参与行会攻城战，争夺皇宫归属与玛法至尊荣耀！',
    reqLevel: 25,
    targetType: 'visit',
    targetId: 'sabuk_city',
    targetName: '沙巴克城',
    targetCount: 1,
    rewardExp: 45000,
    rewardGold: 150000,
    rewardItems: [
      { itemId: 'sp_bless_oil', count: 3 },
      { itemId: 'pt_sun_l', count: 15 },
    ],
  },
];
