import { MapConfig, MapNpcDef, MapRegion } from '../types';

export const REGION_LABELS: Record<MapRegion, string> = {
  starter: '新手区域',
  mid: '中级区域',
  high: '高级区域',
  siege: '沙巴克攻城区域',
};

const BASIC_POTION_SHOP = ['pt_hp_s', 'pt_hp_m', 'pt_hp_l', 'pt_mp_s', 'pt_mp_m', 'pt_mp_l', 'pt_sun_s', 'pt_sun_l'];
const BASIC_GROCER_SHOP = ['sc_random', 'sc_home', 'sp_repair_oil', 'sp_bless_oil'];
const STARTER_WEAPON_SHOP = ['wp_wood_sword', 'wp_ebony_sword', 'wp_bronze_sword', 'wp_iron_sword', 'wp_haihun', 'wp_banyue'];
const MID_WEAPON_SHOP = ['wp_bronze_sword', 'wp_iron_sword', 'wp_zhanma', 'wp_ningshuang', 'wp_haihun', 'wp_yanyue', 'wp_banyue', 'wp_jiangmo'];
const STARTER_ARMOR_SHOP = ['ar_cloth', 'ar_light', 'ar_medium', 'hm_bronze', 'nk_trad', 'br_iron', 'rg_copper'];
const MID_ARMOR_SHOP = ['ar_light', 'ar_medium', 'ar_heavy_war', 'ar_robe_mage', 'ar_robe_tao', 'hm_bronze', 'hm_skull', 'hm_daoshi', 'nk_tiger'];
const BOOK_SHOP = [
  'bk_war_basic', 'bk_war_gongsha', 'bk_war_cisha',
  'bk_mage_fireball', 'bk_mage_firering', 'bk_mage_lightning', 'bk_mage_blink',
  'bk_tao_heal', 'bk_tao_spirit', 'bk_tao_poison', 'bk_tao_talisman', 'bk_tao_stealth', 'bk_tao_skeleton',
];

function makeVeteran(id: string, x: number, y: number, name = '老兵'): MapNpcDef {
  return {
    id,
    name,
    title: '玛法驿使',
    role: 'veteran',
    x,
    y,
    color: '#c9a66b',
    greeting: '年轻的勇士，玛法大陆广袤凶险。支付些许路费，老夫可将你送往各大城镇与险地入口。',
  };
}

function makeGuard(id: string, x: number, y: number): MapNpcDef {
  return {
    id,
    name: '大刀卫士',
    title: '安全区守卫',
    role: 'guard',
    x,
    y,
    color: '#a3b4c4',
    greeting: '止步！城内安全区严禁私斗，任何红名恶徒胆敢靠近，必斩不饶！',
  };
}

// Helper to build Stone Tomb 1..7 (石墓一至七层 / 猪洞)
const STONE_TOMB_MAPS: MapConfig[] = Array.from({ length: 7 }, (_, idx) => {
  const fl = idx + 1;
  const cn = ['一', '二', '三', '四', '五', '六', '七'][idx];
  const isLast = fl === 7;
  const portals = [
    fl === 1
      ? { id: 'p_out', x: 6, y: 24, targetMapId: 'mengzhong_town', targetX: 46, targetY: 22, label: '返回盟重土城' }
      : { id: 'p_prev', x: 6, y: 24, targetMapId: `stone_tomb_${fl - 1}`, targetX: 40, targetY: 24, label: `石墓${['一', '二', '三', '四', '五', '六'][fl - 2]}层` },
  ];
  if (!isLast) {
    portals.push({
      id: 'p_next',
      x: 42,
      y: 24,
      targetMapId: `stone_tomb_${fl + 1}`,
      targetX: 8,
      targetY: 24,
      label: `石墓${['二', '三', '四', '五', '六', '七'][fl - 1]}层`,
    });
  }
  const spawns = [
    { monsterId: 'm_redboar', count: 8 + fl, x: 22, y: 18, radius: 14 },
    { monsterId: 'm_blackboar', count: 6 + fl, x: 28, y: 30, radius: 14 },
    { monsterId: 'm_maggot', count: 5, x: 18, y: 28, radius: 10 },
  ];
  if (fl >= 4) {
    spawns.push({ monsterId: 'b_whiteboar', count: fl === 7 ? 3 : 1, x: 32, y: 22, radius: 10 });
  }
  if (fl === 7) {
    spawns.push({ monsterId: 'b_evilsnake', count: 1, x: 36, y: 15, radius: 6 });
  }
  return {
    id: `stone_tomb_${fl}`,
    name: isLast ? '石墓七层(猪七)' : `石墓${cn}层`,
    region: 'high',
    theme: 'tomb',
    width: 48,
    height: 48,
    recommendedLevel: `${24 + fl}-${29 + fl}级`,
    isDark: true,
    allowRandomScroll: !isLast,
    homeMapId: 'mengzhong_town',
    homeX: 28,
    homeY: 26,
    seed: 5100 + fl * 37,
    worldPos: { x: 62 + fl * 2.2, y: 61 + (fl % 2) * 3 },
    bgm: 'cave',
    safeZones: [],
    portals,
    npcs: fl === 6 ? [{
      id: 'npc_tomb_pot',
      name: '石墓药商',
      title: '秘境行商',
      role: 'potion',
      x: 10,
      y: 22,
      color: '#d96b43',
      greeting: '猪洞深处野猪成群，备足强效药水再下石墓七层吧！',
      shopItems: BASIC_POTION_SHOP,
    }] : [],
    buildings: [],
    spawns,
    description: isLast
      ? '传说中的猪洞七层，白野猪与邪恶毒蛇盘踞于此，常爆裁决、骨玉、龙纹与高级技能书！'
      : `昏暗炙热的地下石墓第${cn}层，火墙烧猪的经典练级圣地。`,
  };
});

// Helper to build Zuma Temple 1..7 (祖玛寺庙一至七层)
const ZUMA_TEMPLE_MAPS: MapConfig[] = Array.from({ length: 7 }, (_, idx) => {
  const fl = idx + 1;
  const cn = ['一', '二', '三', '四', '五', '六', '七'][idx];
  const portals = [
    fl === 1
      ? { id: 'p_out', x: 6, y: 24, targetMapId: 'mengzhong_province', targetX: 44, targetY: 14, label: '返回盟重省' }
      : { id: 'p_prev', x: 6, y: 24, targetMapId: `zuma_temple_${fl - 1}`, targetX: 40, targetY: 24, label: `祖玛${['一', '二', '三', '四', '五', '六'][fl - 2]}层` },
    fl === 7
      ? { id: 'p_boss', x: 42, y: 24, targetMapId: 'zuma_throne', targetX: 10, targetY: 22, label: '进入祖玛教主之家' }
      : { id: 'p_next', x: 42, y: 24, targetMapId: `zuma_temple_${fl + 1}`, targetX: 8, targetY: 24, label: `祖玛${['二', '三', '四', '五', '六', '七'][fl - 1]}层` },
  ];
  return {
    id: `zuma_temple_${fl}`,
    name: `祖玛寺庙${cn}层`,
    region: 'high',
    theme: 'zuma',
    width: 48,
    height: 48,
    recommendedLevel: `${29 + fl}-${34 + fl}级`,
    isDark: true,
    allowRandomScroll: fl < 6,
    homeMapId: 'mengzhong_town',
    homeX: 28,
    homeY: 26,
    seed: 6200 + fl * 41,
    worldPos: { x: 74 + fl * 2.1, y: 27 + (fl % 2) * 3 },
    bgm: 'cave',
    safeZones: [],
    portals,
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_zumastatue', count: 7 + fl, x: 22, y: 18, radius: 14 },
      { monsterId: 'm_zumaarcher', count: 5 + Math.floor(fl / 2), x: 30, y: 28, radius: 13 },
      { monsterId: 'm_zumaguard', count: 4 + fl, x: 28, y: 20, radius: 12 },
    ],
    description: `肃穆阴森的古老祖玛神殿第${cn}层，极品祖玛卫士潜伏在石柱阴影之中。`,
  };
});

const RAW_MAPS: MapConfig[] = [
  // ==================== 新手区域 ====================
  {
    id: 'ginkgo_valley',
    name: '银杏山谷',
    region: 'starter',
    theme: 'village',
    width: 56,
    height: 56,
    recommendedLevel: '1-7级',
    isTown: true,
    allowRandomScroll: true,
    homeMapId: 'ginkgo_valley',
    homeX: 26,
    homeY: 26,
    seed: 1001,
    worldPos: { x: 16, y: 74 },
    bgm: 'town',
    safeZones: [{ x: 26, y: 26, radius: 8 }],
    portals: [
      { id: 'p_biqi_forest', x: 50, y: 26, targetMapId: 'biqi_forest', targetX: 6, targetY: 28, label: '前往比奇森林' },
      { id: 'p_border', x: 26, y: 50, targetMapId: 'border_village', targetX: 26, targetY: 8, label: '前往边界村' },
      { id: 'p_biqi_direct', x: 26, y: 6, targetMapId: 'biqi_city', targetX: 28, targetY: 50, label: '前往比奇城' },
    ],
    npcs: [
      makeVeteran('npc_gk_vet', 24, 24, '银杏老兵'),
      { id: 'npc_gk_pot', name: '许家店老板', title: '药店老板', role: 'potion', x: 29, y: 23, color: '#d96b43', greeting: '刚踏入玛法大陆？多带几瓶金创药和魔法药准没错。', shopItems: BASIC_POTION_SHOP },
      { id: 'npc_gk_wp', name: '铁匠铺老板', title: '武器店老板', role: 'weapon', x: 21, y: 29, color: '#a8a29e', greeting: '木剑、乌木剑、青铜剑都在这儿，兵器磨损了也可以找我修理。', shopItems: STARTER_WEAPON_SHOP },
      { id: 'npc_gk_ar', name: '布衣店老板', title: '服装店老板', role: 'armor', x: 31, y: 29, color: '#7898b0', greeting: '换件结实的轻型盔甲，再去对付村外的稻草人和钉耙猫吧。', shopItems: STARTER_ARMOR_SHOP },
      { id: 'npc_gk_bk', name: '书店先生', title: '技能书商人', role: 'book', x: 23, y: 20, color: '#a890d3', greeting: '初出茅庐的侠士1级即已自带入门技能；9至19级后，可来本店购置本职业的进阶秘籍！', shopItems: BOOK_SHOP },
      makeGuard('npc_gk_g1', 19, 25),
      makeGuard('npc_gk_g2', 33, 26),
    ],
    buildings: [
      { x: 18, y: 26, w: 4, h: 3, label: '武器店', style: 'shop' },
      { x: 29, y: 20, w: 4, h: 3, label: '药店', style: 'shop' },
      { x: 32, y: 26, w: 4, h: 3, label: '服装店', style: 'shop' },
      { x: 20, y: 17, w: 4, h: 3, label: '书店', style: 'house' },
    ],
    spawns: [
      { monsterId: 'm_chicken', count: 10, x: 14, y: 14, radius: 9 },
      { monsterId: 'm_deer', count: 9, x: 40, y: 14, radius: 9 },
      { monsterId: 'm_scarecrow', count: 10, x: 40, y: 38, radius: 10 },
      { monsterId: 'm_rakecat', count: 8, x: 14, y: 40, radius: 10 },
      { monsterId: 'm_hookcat', count: 6, x: 43, y: 26, radius: 8 },
      { monsterId: 'm_orc_elite', count: 2, x: 42, y: 19, radius: 5 },
    ],
    description: '参天古银杏树庇佑的新手村落，无数玛法传奇皆从这里挥出第一剑。',
  },
  {
    id: 'border_village',
    name: '边界村',
    region: 'starter',
    theme: 'village',
    width: 52,
    height: 52,
    recommendedLevel: '3-10级',
    isTown: true,
    allowRandomScroll: true,
    homeMapId: 'border_village',
    homeX: 25,
    homeY: 25,
    seed: 1002,
    worldPos: { x: 12, y: 88 },
    bgm: 'town',
    safeZones: [{ x: 25, y: 25, radius: 7 }],
    portals: [
      { id: 'p_ginkgo', x: 26, y: 5, targetMapId: 'ginkgo_valley', targetX: 26, targetY: 46, label: '前往银杏山谷' },
      { id: 'p_biqi_forest', x: 47, y: 25, targetMapId: 'biqi_forest', targetX: 12, targetY: 46, label: '前往比奇森林' },
    ],
    npcs: [
      makeVeteran('npc_bv_vet', 23, 24, '边界老兵'),
      { id: 'npc_bv_pot', name: '陈家药铺', title: '药店老板', role: 'potion', x: 28, y: 23, color: '#d96b43', greeting: '边界村外半兽人出没频繁，买些药水傍身吧。', shopItems: BASIC_POTION_SHOP },
      { id: 'npc_bv_gro', name: '杂货郎', title: '杂货商', role: 'grocer', x: 27, y: 28, color: '#c4b078', greeting: '随机传送卷、回城卷应有尽有！', shopItems: BASIC_GROCER_SHOP },
      makeGuard('npc_bv_g1', 19, 25),
    ],
    buildings: [
      { x: 28, y: 20, w: 4, h: 3, label: '药店', style: 'shop' },
      { x: 20, y: 27, w: 4, h: 3, label: '杂货店', style: 'house' },
    ],
    spawns: [
      { monsterId: 'm_scarecrow', count: 8, x: 14, y: 15, radius: 9 },
      { monsterId: 'm_rakecat', count: 10, x: 38, y: 15, radius: 9 },
      { monsterId: 'm_hookcat', count: 9, x: 38, y: 38, radius: 10 },
      { monsterId: 'm_orc', count: 7, x: 14, y: 39, radius: 10 },
    ],
    description: '比奇南疆的宁静小村，海风拂面，村外林地徘徊着猫妖与半兽人。',
  },
  {
    id: 'biqi_city',
    name: '比奇城',
    region: 'starter',
    theme: 'town',
    width: 60,
    height: 60,
    recommendedLevel: '主城安全区',
    isTown: true,
    allowRandomScroll: true,
    homeMapId: 'biqi_city',
    homeX: 28,
    homeY: 28,
    seed: 1003,
    worldPos: { x: 22, y: 54 },
    bgm: 'town',
    safeZones: [{ x: 28, y: 28, radius: 14 }],
    portals: [
      { id: 'p_ginkgo', x: 28, y: 54, targetMapId: 'ginkgo_valley', targetX: 26, targetY: 10, label: '前往银杏山谷' },
      { id: 'p_forest', x: 54, y: 28, targetMapId: 'biqi_forest', targetX: 8, targetY: 20, label: '前往比奇森林' },
      { id: 'p_mine', x: 48, y: 8, targetMapId: 'biqi_mine', targetX: 8, targetY: 24, label: '进入比奇矿区' },
      { id: 'p_woma_f', x: 6, y: 24, targetMapId: 'woma_forest', targetX: 46, targetY: 26, label: '前往沃玛森林' },
      { id: 'p_snake', x: 28, y: 6, targetMapId: 'snake_valley', targetX: 26, targetY: 46, label: '前往毒蛇山谷' },
    ],
    npcs: [
      makeVeteran('npc_bq_vet', 26, 26, '比奇老兵'),
      { id: 'npc_bq_king', name: '比奇国王', title: '玛法帝国君主', role: 'king', x: 28, y: 18, color: '#f2c14e', greeting: '勇士，持有沃玛号角与10万金币即可在朕这里册立行会，并申请沙巴克攻城战！' },
      { id: 'npc_bq_wp', name: '卫家店铁匠', title: '武器店老板', role: 'weapon', x: 20, y: 24, color: '#b5b0a8', greeting: '比奇城最负盛名的兵器铺，欢迎选购与特修武器。', shopItems: MID_WEAPON_SHOP },
      { id: 'npc_bq_ar', name: '安家布衣店', title: '服装店老板', role: 'armor', x: 36, y: 24, color: '#6994b8', greeting: '重盔甲、魔法长袍、灵魂战衣一应俱全。', shopItems: MID_ARMOR_SHOP },
      { id: 'npc_bq_pot', name: '赖家药店', title: '药店老板', role: 'potion', x: 20, y: 33, color: '#d9534f', greeting: '出门在外，药水就是性命！', shopItems: BASIC_POTION_SHOP },
      { id: 'npc_bq_gro', name: '杂货店老板', title: '杂货商', role: 'grocer', x: 36, y: 33, color: '#c4b078', greeting: '传送卷轴、修复神水、祝福油都在此处出售。', shopItems: BASIC_GROCER_SHOP },
      { id: 'npc_bq_wh', name: '仓库保管员', title: '仓库管理员', role: 'warehouse', x: 28, y: 36, color: '#8ab096', greeting: '珍贵装备与多余药水可免费寄存于帝国仓库。' },
      { id: 'npc_bq_bk', name: '比奇书店老板', title: '技能书商人', role: 'book', x: 32, y: 21, color: '#a890d3', greeting: '三职业基础秘籍皆藏于此，高阶神技需前往尸王殿或猪七寻觅。', shopItems: BOOK_SHOP },
      makeGuard('npc_bq_g1', 16, 28),
      makeGuard('npc_bq_g2', 40, 28),
      makeGuard('npc_bq_g3', 28, 41),
    ],
    buildings: [
      { x: 24, y: 12, w: 8, h: 5, label: '比奇皇宫', style: 'palace' },
      { x: 16, y: 21, w: 4, h: 3, label: '武器店', style: 'shop' },
      { x: 37, y: 21, w: 4, h: 3, label: '服装店', style: 'shop' },
      { x: 16, y: 31, w: 4, h: 3, label: '药店', style: 'shop' },
      { x: 37, y: 31, w: 4, h: 3, label: '杂货店', style: 'shop' },
      { x: 32, y: 16, w: 4, h: 3, label: '比奇书店', style: 'house' },
      { x: 25, y: 38, w: 6, h: 3, label: '帝国仓库', style: 'house' },
      { x: 11, y: 9, w: 3, h: 3, label: '西北箭塔', style: 'tower' },
      { x: 45, y: 9, w: 3, h: 3, label: '东北箭塔', style: 'tower' },
      { x: 11, y: 45, w: 3, h: 3, label: '西南箭塔', style: 'tower' },
      { x: 45, y: 45, w: 3, h: 3, label: '东南箭塔', style: 'tower' },
    ],
    spawns: [
      { monsterId: 'm_chicken', count: 5, x: 10, y: 48, radius: 6 },
      { monsterId: 'm_deer', count: 5, x: 48, y: 48, radius: 6 },
    ],
    description: '人类在玛法大陆最宏伟的王都，城墙巍峨，商贾云集，大刀卫士日夜巡守。',
  },
  {
    id: 'biqi_forest',
    name: '比奇森林',
    region: 'starter',
    theme: 'forest',
    width: 54,
    height: 54,
    recommendedLevel: '7-14级',
    allowRandomScroll: true,
    homeMapId: 'biqi_city',
    homeX: 28,
    homeY: 28,
    seed: 1004,
    worldPos: { x: 32, y: 68 },
    bgm: 'field',
    safeZones: [],
    portals: [
      { id: 'p_ginkgo', x: 5, y: 28, targetMapId: 'ginkgo_valley', targetX: 46, targetY: 26, label: '返回银杏山谷' },
      { id: 'p_biqi', x: 6, y: 18, targetMapId: 'biqi_city', targetX: 50, targetY: 28, label: '前往比奇城' },
      { id: 'p_border', x: 12, y: 49, targetMapId: 'border_village', targetX: 43, targetY: 25, label: '前往边界村' },
      { id: 'p_mine', x: 46, y: 10, targetMapId: 'biqi_mine', targetX: 8, targetY: 24, label: '进入比奇矿区' },
    ],
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_rakecat', count: 8, x: 16, y: 26, radius: 10 },
      { monsterId: 'm_hookcat', count: 8, x: 26, y: 36, radius: 10 },
      { monsterId: 'm_orc', count: 12, x: 36, y: 22, radius: 12 },
      { monsterId: 'm_skeleton', count: 9, x: 40, y: 38, radius: 10 },
      { monsterId: 'b_skelelf', count: 1, x: 42, y: 42, radius: 4 },
    ],
    description: '古木遮天蔽日的广袤森林，深处兽人古墓附近常有骷髅精灵出没。',
  },

  // ==================== 中级区域 ====================
  {
    id: 'snake_valley',
    name: '毒蛇山谷',
    region: 'mid',
    theme: 'canyon',
    width: 52,
    height: 52,
    recommendedLevel: '12-18级',
    allowRandomScroll: true,
    homeMapId: 'biqi_city',
    homeX: 28,
    homeY: 28,
    seed: 2001,
    worldPos: { x: 35, y: 44 },
    bgm: 'field',
    safeZones: [{ x: 26, y: 26, radius: 5 }],
    portals: [
      { id: 'p_biqi', x: 26, y: 48, targetMapId: 'biqi_city', targetX: 28, targetY: 10, label: '返回比奇城' },
      { id: 'p_mengzhong', x: 46, y: 24, targetMapId: 'mengzhong_province', targetX: 6, targetY: 28, label: '前往盟重省' },
      { id: 'p_mine', x: 8, y: 16, targetMapId: 'biqi_mine', targetX: 40, targetY: 24, label: '进入矿区暗道' },
    ],
    npcs: [
      { id: 'npc_sv_pot', name: '山谷药商', title: '药店老板', role: 'potion', x: 26, y: 25, color: '#d96b43', greeting: '此地红蛇虎蛇遍布，带足解毒与金创药再赶路吧。', shopItems: BASIC_POTION_SHOP },
      { id: 'npc_sv_wh', name: '山谷仓库', title: '仓库管理员', role: 'warehouse', x: 24, y: 27, color: '#8ab096', greeting: '前往盟重的旅人可以在此寄存货物。' },
    ],
    buildings: [{ x: 23, y: 21, w: 5, h: 3, label: '山谷驿站', style: 'house' }],
    spawns: [
      { monsterId: 'm_snake', count: 14, x: 18, y: 34, radius: 13 },
      { monsterId: 'm_tiger_snake', count: 12, x: 36, y: 16, radius: 13 },
      { monsterId: 'b_evilsnake', count: 1, x: 40, y: 38, radius: 6 },
    ],
    description: '连接比奇与盟重省的必经险道，山谷中红蛇、虎蛇密布，偶有邪恶毒蛇现身。',
  },
  {
    id: 'biqi_mine',
    name: '比奇矿区',
    region: 'mid',
    theme: 'mine',
    width: 50,
    height: 50,
    recommendedLevel: '15-24级',
    isDark: true,
    allowRandomScroll: true,
    homeMapId: 'biqi_city',
    homeX: 28,
    homeY: 28,
    seed: 2002,
    worldPos: { x: 31, y: 56 },
    bgm: 'cave',
    safeZones: [],
    portals: [
      { id: 'p_biqi', x: 6, y: 24, targetMapId: 'biqi_city', targetX: 46, targetY: 12, label: '返回比奇城' },
      { id: 'p_snake', x: 44, y: 24, targetMapId: 'snake_valley', targetX: 12, targetY: 18, label: '前往毒蛇山谷' },
    ],
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_zombie', count: 18, x: 24, y: 24, radius: 16 },
      { monsterId: 'm_skeleton', count: 10, x: 18, y: 14, radius: 10 },
      { monsterId: 'b_corpseking', count: 2, x: 38, y: 36, radius: 7 },
    ],
    description: '废弃已久的深邃矿洞，僵尸横行。东南尸王殿角落刷新尸王，盛产三职业高级技能书！',
  },
  {
    id: 'woma_forest',
    name: '沃玛森林',
    region: 'mid',
    theme: 'forest',
    width: 52,
    height: 52,
    recommendedLevel: '16-24级',
    allowRandomScroll: true,
    homeMapId: 'biqi_city',
    homeX: 28,
    homeY: 28,
    seed: 2003,
    worldPos: { x: 14, y: 36 },
    bgm: 'field',
    safeZones: [],
    portals: [
      { id: 'p_biqi', x: 48, y: 26, targetMapId: 'biqi_city', targetX: 10, targetY: 24, label: '返回比奇城' },
      { id: 'p_temple', x: 10, y: 10, targetMapId: 'woma_temple', targetX: 8, targetY: 24, label: '进入沃玛寺庙' },
      { id: 'p_bairimen', x: 6, y: 38, targetMapId: 'bairimen', targetX: 44, targetY: 24, label: '前往白日门' },
      { id: 'p_fengmo', x: 26, y: 6, targetMapId: 'fengmo_valley', targetX: 26, targetY: 44, label: '前往封魔谷' },
    ],
    npcs: [],
    buildings: [{ x: 24, y: 26, w: 4, h: 3, label: '林间铁匠', style: 'house' }],
    spawns: [
      { monsterId: 'm_orc', count: 10, x: 34, y: 32, radius: 12 },
      { monsterId: 'm_skeleton', count: 9, x: 22, y: 18, radius: 10 },
      { monsterId: 'm_womawar', count: 8, x: 15, y: 15, radius: 9 },
      { monsterId: 'b_skelelf', count: 1, x: 18, y: 40, radius: 5 },
    ],
    description: '阴翳潮湿的古老林海，北通沃玛寺庙与封魔谷，西接神秘的白日门。',
  },
  {
    id: 'woma_temple',
    name: '沃玛寺庙',
    region: 'mid',
    theme: 'temple',
    width: 50,
    height: 50,
    recommendedLevel: '22-32级',
    isDark: true,
    allowRandomScroll: true,
    homeMapId: 'biqi_city',
    homeX: 28,
    homeY: 28,
    seed: 2004,
    worldPos: { x: 18, y: 22 },
    bgm: 'cave',
    safeZones: [],
    portals: [
      { id: 'p_out', x: 6, y: 24, targetMapId: 'woma_forest', targetX: 13, targetY: 13, label: '返回沃玛森林' },
    ],
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_womawar', count: 18, x: 26, y: 24, radius: 16 },
      { monsterId: 'm_zombie', count: 8, x: 16, y: 36, radius: 9 },
      { monsterId: 'b_womaleader', count: 1, x: 40, y: 24, radius: 5 },
    ],
    description: '供奉沃玛邪神的幽暗地下大厅，击败深处【沃玛教主】必有高概率掉落建会信物沃玛号角！',
  },
  {
    id: 'fengmo_valley',
    name: '封魔谷',
    region: 'mid',
    theme: 'canyon',
    width: 52,
    height: 52,
    recommendedLevel: '24-33级',
    isTown: true,
    allowRandomScroll: true,
    homeMapId: 'fengmo_valley',
    homeX: 24,
    homeY: 26,
    seed: 2005,
    worldPos: { x: 30, y: 18 },
    bgm: 'town',
    safeZones: [{ x: 24, y: 26, radius: 7 }],
    portals: [
      { id: 'p_woma_f', x: 26, y: 47, targetMapId: 'woma_forest', targetX: 26, targetY: 10, label: '返回沃玛森林' },
      { id: 'p_mengzhong', x: 47, y: 26, targetMapId: 'mengzhong_province', targetX: 12, targetY: 12, label: '前往盟重省' },
    ],
    npcs: [
      makeVeteran('npc_fm_vet', 23, 25, '封魔老兵'),
      { id: 'npc_fm_pot', name: '封魔药店', title: '药店老板', role: 'potion', x: 27, y: 24, color: '#d96b43', greeting: '此地妖魔已被大法封印多年，切勿轻敌。', shopItems: BASIC_POTION_SHOP },
      { id: 'npc_fm_wh', name: '恶魔仓库', title: '仓库管理员', role: 'warehouse', x: 25, y: 29, color: '#8ab096', greeting: '需要寄存战利品吗？' },
    ],
    buildings: [{ x: 21, y: 20, w: 6, h: 4, label: '封魔堡', style: 'temple' }],
    spawns: [
      { monsterId: 'm_redboar', count: 9, x: 12, y: 14, radius: 8 },
      { monsterId: 'm_blackboar', count: 9, x: 38, y: 14, radius: 8 },
      { monsterId: 'm_womawar', count: 7, x: 12, y: 38, radius: 8 },
      { monsterId: 'b_whiteboar', count: 1, x: 40, y: 38, radius: 6 },
    ],
    description: '传闻曾为恶魔占据的古老山谷，野猪与半兽部落游荡于城垣之外。',
  },
  {
    id: 'mengzhong_province',
    name: '盟重省',
    region: 'mid',
    theme: 'desert',
    width: 56,
    height: 56,
    recommendedLevel: '20-30级',
    allowRandomScroll: true,
    homeMapId: 'mengzhong_town',
    homeX: 28,
    homeY: 26,
    seed: 2006,
    worldPos: { x: 52, y: 40 },
    bgm: 'field',
    safeZones: [],
    portals: [
      { id: 'p_snake', x: 5, y: 28, targetMapId: 'snake_valley', targetX: 42, targetY: 24, label: '返回毒蛇山谷' },
      { id: 'p_town', x: 28, y: 28, targetMapId: 'mengzhong_town', targetX: 28, targetY: 48, label: '进入盟重土城' },
      { id: 'p_death', x: 14, y: 10, targetMapId: 'death_valley', targetX: 8, targetY: 24, label: '进入死亡山谷(蜈蚣洞)' },
      { id: 'p_zuma', x: 46, y: 12, targetMapId: 'zuma_temple_1', targetX: 8, targetY: 24, label: '进入祖玛寺庙' },
      { id: 'p_sabuk', x: 49, y: 34, targetMapId: 'sabuk_city', targetX: 12, targetY: 56, label: '前往沙巴克城' },
      { id: 'p_fengmo', x: 10, y: 10, targetMapId: 'fengmo_valley', targetX: 43, targetY: 26, label: '前往封魔谷' },
    ],
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_snake', count: 8, x: 15, y: 38, radius: 10 },
      { monsterId: 'm_maggot', count: 8, x: 18, y: 18, radius: 10 },
      { monsterId: 'm_bee', count: 7, x: 38, y: 42, radius: 10 },
      { monsterId: 'm_pincer', count: 6, x: 36, y: 18, radius: 10 },
    ],
    description: '黄沙漫卷的无垠大漠，连通蜈蚣洞、祖玛寺庙与天下第一雄城沙巴克。',
  },
  {
    id: 'mengzhong_town',
    name: '盟重土城',
    region: 'mid',
    theme: 'desert_town',
    width: 58,
    height: 58,
    recommendedLevel: '沙城前线主城',
    isTown: true,
    allowRandomScroll: true,
    homeMapId: 'mengzhong_town',
    homeX: 28,
    homeY: 26,
    seed: 2007,
    worldPos: { x: 56, y: 50 },
    bgm: 'town',
    safeZones: [{ x: 28, y: 26, radius: 13 }],
    portals: [
      { id: 'p_prov', x: 28, y: 52, targetMapId: 'mengzhong_province', targetX: 28, targetY: 32, label: '前往盟重省' },
      { id: 'p_tomb1', x: 49, y: 22, targetMapId: 'stone_tomb_1', targetX: 8, targetY: 24, label: '进入石墓一层(猪洞)' },
      { id: 'p_sabuk', x: 51, y: 36, targetMapId: 'sabuk_city', targetX: 12, targetY: 56, label: '直赴沙巴克城' },
      { id: 'p_death', x: 7, y: 18, targetMapId: 'death_valley', targetX: 8, targetY: 24, label: '进入蜈蚣洞' },
      { id: 'p_cangyue', x: 48, y: 48, targetMapId: 'cangyue_island', targetX: 12, targetY: 28, label: '乘船前往苍月岛' },
    ],
    npcs: [
      makeVeteran('npc_mz_vet', 26, 24, '土城老兵'),
      { id: 'npc_mz_wp', name: '土城武器店', title: '武器店老板', role: 'weapon', x: 20, y: 22, color: '#b5b0a8', greeting: '攻沙之前务必把武器特修至满耐久！', shopItems: MID_WEAPON_SHOP },
      { id: 'npc_mz_ar', name: '土城服装店', title: '服装店老板', role: 'armor', x: 35, y: 22, color: '#6994b8', greeting: '大漠风沙凌厉，挑件合身的战甲吧。', shopItems: MID_ARMOR_SHOP },
      { id: 'npc_mz_pot', name: '土城药店', title: '药店老板', role: 'potion', x: 20, y: 31, color: '#d9534f', greeting: '强效金创药、强效太阳水敞开供应！', shopItems: BASIC_POTION_SHOP },
      { id: 'npc_mz_gro', name: '流浪汉', title: '杂货商', role: 'grocer', x: 35, y: 31, color: '#c4b078', greeting: '回城卷、随机卷、祝福油，攻沙必备！', shopItems: BASIC_GROCER_SHOP },
      { id: 'npc_mz_wh', name: '悦来客栈掌柜', title: '仓库管理员', role: 'warehouse', x: 28, y: 34, color: '#8ab096', greeting: '客官，珍稀装备请放进仓库妥善保管。' },
      { id: 'npc_mz_bk', name: '土城书商', title: '技能书商人', role: 'book', x: 31, y: 20, color: '#a890d3', greeting: '三职业基础秘籍都在这儿。', shopItems: BOOK_SHOP },
      { id: 'npc_mz_king', name: '沙城使者', title: '攻城登记官', role: 'king', x: 28, y: 18, color: '#f2c14e', greeting: '各路豪杰可在此创建行会或报名沙巴克攻城战！' },
      makeGuard('npc_mz_g1', 16, 26),
      makeGuard('npc_mz_g2', 39, 26),
    ],
    buildings: [
      { x: 16, y: 18, w: 4, h: 3, label: '武器店', style: 'shop' },
      { x: 36, y: 18, w: 4, h: 3, label: '服装店', style: 'shop' },
      { x: 16, y: 29, w: 4, h: 3, label: '药店', style: 'shop' },
      { x: 36, y: 29, w: 4, h: 3, label: '杂货店', style: 'shop' },
      { x: 31, y: 14, w: 4, h: 3, label: '土城书店', style: 'house' },
      { x: 25, y: 36, w: 6, h: 3, label: '悦来客栈', style: 'house' },
      { x: 11, y: 9, w: 3, h: 3, label: '土城哨塔', style: 'tower' },
      { x: 43, y: 9, w: 3, h: 3, label: '土城哨塔', style: 'tower' },
      { x: 11, y: 43, w: 3, h: 3, label: '土城哨塔', style: 'tower' },
      { x: 43, y: 43, w: 3, h: 3, label: '土城哨塔', style: 'tower' },
    ],
    spawns: [
      { monsterId: 'm_orc', count: 5, x: 10, y: 46, radius: 6 },
    ],
    description: '玛法大陆最繁华的江湖重镇，各大行会攻沙集结、交易补给与恩怨决斗的中心！',
  },

  // ==================== 高级区域 ====================
  {
    id: 'death_valley',
    name: '死亡山谷(蜈蚣洞)',
    region: 'high',
    theme: 'cave',
    width: 54,
    height: 54,
    recommendedLevel: '22-32级',
    isDark: true,
    allowRandomScroll: true,
    homeMapId: 'mengzhong_town',
    homeX: 28,
    homeY: 26,
    seed: 3001,
    worldPos: { x: 46, y: 26 },
    bgm: 'cave',
    safeZones: [],
    portals: [
      { id: 'p_mz', x: 6, y: 24, targetMapId: 'mengzhong_province', targetX: 16, targetY: 14, label: '返回盟重省' },
      { id: 'p_town', x: 6, y: 30, targetMapId: 'mengzhong_town', targetX: 11, targetY: 18, label: '返回盟重土城' },
    ],
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_centipede', count: 12, x: 20, y: 18, radius: 12 },
      { monsterId: 'm_maggot', count: 10, x: 18, y: 36, radius: 10 },
      { monsterId: 'm_pincer', count: 10, x: 34, y: 22, radius: 12 },
      { monsterId: 'm_bee', count: 9, x: 34, y: 38, radius: 11 },
      { monsterId: 'b_evilpincer', count: 1, x: 42, y: 14, radius: 5 },
      { monsterId: 'b_chulong', count: 1, x: 44, y: 40, radius: 4 },
    ],
    description: '错综复杂的地下虫穴，经验丰厚。最深处死亡棺材蛰伏着魔免巨兽【触龙神】与邪恶钳虫！',
  },
  ...STONE_TOMB_MAPS,
  ...ZUMA_TEMPLE_MAPS,
  {
    id: 'zuma_throne',
    name: '祖玛教主之家',
    region: 'high',
    theme: 'zuma',
    width: 40,
    height: 40,
    recommendedLevel: '35-42级',
    isDark: true,
    allowRandomScroll: false,
    homeMapId: 'mengzhong_town',
    homeX: 28,
    homeY: 26,
    seed: 6999,
    worldPos: { x: 92, y: 24 },
    bgm: 'cave',
    safeZones: [],
    portals: [
      { id: 'p_back', x: 8, y: 22, targetMapId: 'zuma_temple_7', targetX: 38, targetY: 24, label: '返回祖玛七层' },
    ],
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_zumaguard', count: 6, x: 22, y: 20, radius: 10 },
      { monsterId: 'm_zumaarcher', count: 5, x: 20, y: 14, radius: 9 },
      { monsterId: 'm_zumastatue', count: 4, x: 20, y: 28, radius: 9 },
      { monsterId: 'b_zumaleader', count: 1, x: 30, y: 20, radius: 3 },
    ],
    description: '祖玛教派的核心禁地，【祖玛教主】镇守于此，掉落全套祖玛装备、特戒与屠龙！',
  },
  {
    id: 'bairimen',
    name: '白日门',
    region: 'high',
    theme: 'forest',
    width: 50,
    height: 50,
    recommendedLevel: '32-40级',
    isTown: true,
    allowRandomScroll: true,
    homeMapId: 'bairimen',
    homeX: 24,
    homeY: 25,
    seed: 7001,
    worldPos: { x: 10, y: 48 },
    bgm: 'town',
    safeZones: [{ x: 24, y: 25, radius: 8 }],
    portals: [
      { id: 'p_woma', x: 46, y: 24, targetMapId: 'woma_forest', targetX: 10, targetY: 38, label: '返回沃玛森林' },
      { id: 'p_redmoon', x: 8, y: 12, targetMapId: 'redmoon_canyon', targetX: 8, targetY: 24, label: '进入赤月峡谷' },
    ],
    npcs: [
      makeVeteran('npc_br_vet', 22, 24, '白日门天尊'),
      { id: 'npc_br_pot', name: '白日门药商', title: '药店老板', role: 'potion', x: 27, y: 24, color: '#d96b43', greeting: '赤月峡谷蜘蛛剧毒无比，切记带足太阳水！', shopItems: BASIC_POTION_SHOP },
      { id: 'npc_br_wh', name: '白日门仓库', title: '仓库管理员', role: 'warehouse', x: 25, y: 28, color: '#8ab096', greeting: '赤月珍宝可安全存于此处。' },
      makeGuard('npc_br_g1', 18, 25),
    ],
    buildings: [{ x: 21, y: 19, w: 6, h: 4, label: '天尊馆', style: 'temple' }],
    spawns: [
      { monsterId: 'm_orc', count: 6, x: 38, y: 38, radius: 7 },
      { monsterId: 'm_moonspider', count: 4, x: 14, y: 18, radius: 7 },
    ],
    description: '隐匿于丛林深处的武道圣地，通往赤月峡谷的最后补给前哨。',
  },
  {
    id: 'redmoon_canyon',
    name: '赤月峡谷',
    region: 'high',
    theme: 'redmoon',
    width: 52,
    height: 52,
    recommendedLevel: '36-43级',
    isDark: true,
    allowRandomScroll: true,
    homeMapId: 'bairimen',
    homeX: 24,
    homeY: 25,
    seed: 7002,
    worldPos: { x: 8, y: 28 },
    bgm: 'cave',
    safeZones: [],
    portals: [
      { id: 'p_out', x: 6, y: 24, targetMapId: 'bairimen', targetX: 12, targetY: 14, label: '返回白日门' },
      { id: 'p_altar', x: 44, y: 12, targetMapId: 'demon_altar', targetX: 8, targetY: 20, label: '进入恶魔祭坛' },
      { id: 'p_lair', x: 44, y: 38, targetMapId: 'redmoon_lair', targetX: 8, targetY: 20, label: '进入赤月魔穴' },
    ],
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_moonspider', count: 16, x: 26, y: 26, radius: 16 },
      { monsterId: 'm_zumaguard', count: 6, x: 36, y: 24, radius: 10 },
    ],
    description: '赤红岩壁渗出诡异魔气，月魔蜘蛛可识破隐身并令人麻痹，步步杀机！',
  },
  {
    id: 'demon_altar',
    name: '恶魔祭坛',
    region: 'high',
    theme: 'redmoon',
    width: 40,
    height: 40,
    recommendedLevel: '40-46级',
    isDark: true,
    allowRandomScroll: false,
    homeMapId: 'bairimen',
    homeX: 24,
    homeY: 25,
    seed: 7003,
    worldPos: { x: 6, y: 14 },
    bgm: 'cave',
    safeZones: [],
    portals: [
      { id: 'p_back', x: 6, y: 20, targetMapId: 'redmoon_canyon', targetX: 40, targetY: 14, label: '返回赤月峡谷' },
    ],
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_moonspider', count: 7, x: 20, y: 20, radius: 10 },
      { monsterId: 'b_diamond', count: 1, x: 28, y: 14, radius: 3 },
      { monsterId: 'b_blooddemon', count: 1, x: 28, y: 26, radius: 3 },
    ],
    description: '【双头金刚】与【双头血魔】镇守的血色祭坛，产出圣战套装与法神套装！',
  },
  {
    id: 'redmoon_lair',
    name: '赤月魔穴',
    region: 'high',
    theme: 'redmoon',
    width: 40,
    height: 40,
    recommendedLevel: '42-46级',
    isDark: true,
    allowRandomScroll: false,
    homeMapId: 'bairimen',
    homeX: 24,
    homeY: 25,
    seed: 7004,
    worldPos: { x: 14, y: 10 },
    bgm: 'cave',
    safeZones: [],
    portals: [
      { id: 'p_back', x: 6, y: 20, targetMapId: 'redmoon_canyon', targetX: 40, targetY: 36, label: '返回赤月峡谷' },
    ],
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_moonspider', count: 8, x: 20, y: 20, radius: 11 },
      { monsterId: 'b_redmoon', count: 1, x: 30, y: 20, radius: 2 },
    ],
    description: '玛法大陆最恐怖的巢穴，【赤月恶魔】可发动全屏地刺雷击，掉落天尊套装与终极神器！',
  },
  {
    id: 'cangyue_island',
    name: '苍月岛',
    region: 'high',
    theme: 'island',
    width: 52,
    height: 52,
    recommendedLevel: '34-44级',
    isTown: true,
    allowRandomScroll: true,
    homeMapId: 'cangyue_island',
    homeX: 24,
    homeY: 28,
    seed: 8001,
    worldPos: { x: 82, y: 78 },
    bgm: 'town',
    safeZones: [{ x: 24, y: 28, radius: 8 }],
    portals: [
      { id: 'p_mz', x: 8, y: 28, targetMapId: 'mengzhong_town', targetX: 44, targetY: 46, label: '乘船返回盟重土城' },
      { id: 'p_bull', x: 44, y: 14, targetMapId: 'bull_temple', targetX: 8, targetY: 22, label: '进入牛魔寺庙' },
      { id: 'p_bone', x: 44, y: 40, targetMapId: 'bone_cave', targetX: 8, targetY: 22, label: '进入骨魔洞' },
    ],
    npcs: [
      makeVeteran('npc_cy_vet', 22, 27, '苍月老兵'),
      { id: 'npc_cy_pot', name: '海岛药店', title: '药店老板', role: 'potion', x: 27, y: 26, color: '#d96b43', greeting: '牛魔王与黄泉教主都极其凶悍，多备点强效太阳水。', shopItems: BASIC_POTION_SHOP },
      { id: 'npc_cy_wh', name: '苍月仓库', title: '仓库管理员', role: 'warehouse', x: 24, y: 31, color: '#8ab096', greeting: '欢迎光临苍月岛仓库。' },
      makeGuard('npc_cy_g1', 18, 28),
    ],
    buildings: [{ x: 21, y: 22, w: 6, h: 3, label: '苍月驿馆', style: 'house' }],
    spawns: [
      { monsterId: 'm_skeleton', count: 8, x: 36, y: 38, radius: 8 },
      { monsterId: 'm_zumastatue', count: 5, x: 36, y: 16, radius: 7 },
    ],
    description: '碧海环绕的神秘海外孤岛，岛上隐藏着牛魔寺庙与骨魔洞两大宝地。',
  },
  {
    id: 'bull_temple',
    name: '牛魔寺庙',
    region: 'high',
    theme: 'bull',
    width: 48,
    height: 48,
    recommendedLevel: '38-46级',
    isDark: true,
    allowRandomScroll: true,
    homeMapId: 'cangyue_island',
    homeX: 24,
    homeY: 28,
    seed: 8002,
    worldPos: { x: 92, y: 68 },
    bgm: 'cave',
    safeZones: [],
    portals: [
      { id: 'p_back', x: 6, y: 22, targetMapId: 'cangyue_island', targetX: 40, targetY: 16, label: '返回苍月岛' },
    ],
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_zumaguard', count: 10, x: 22, y: 22, radius: 13 },
      { monsterId: 'm_womawar', count: 8, x: 20, y: 34, radius: 10 },
      { monsterId: 'b_bullking', count: 1, x: 38, y: 24, radius: 4 },
    ],
    description: '金碧辉煌却杀机四伏的牛魔大厅，【牛魔王】高概率掉落逍遥扇、屠龙与怒斩级神兵！',
  },
  {
    id: 'bone_cave',
    name: '骨魔洞',
    region: 'high',
    theme: 'bone',
    width: 48,
    height: 48,
    recommendedLevel: '36-45级',
    isDark: true,
    allowRandomScroll: true,
    homeMapId: 'cangyue_island',
    homeX: 24,
    homeY: 28,
    seed: 8003,
    worldPos: { x: 92, y: 86 },
    bgm: 'cave',
    safeZones: [],
    portals: [
      { id: 'p_back', x: 6, y: 22, targetMapId: 'cangyue_island', targetX: 40, targetY: 38, label: '返回苍月岛' },
    ],
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_skeleton', count: 12, x: 20, y: 20, radius: 12 },
      { monsterId: 'm_zumaarcher', count: 8, x: 28, y: 34, radius: 11 },
      { monsterId: 'b_skelelf', count: 2, x: 26, y: 14, radius: 7 },
      { monsterId: 'b_yellowspring', count: 1, x: 38, y: 24, radius: 4 },
    ],
    description: '白骨累累的幽冥地穴，【黄泉教主】统领亡灵大军，掉落记忆戒指、龙纹与祝福油！',
  },

  // ==================== 沙巴克攻城区域 ====================
  {
    id: 'sabuk_city',
    name: '沙巴克城',
    region: 'siege',
    theme: 'sabuk',
    width: 72,
    height: 72,
    recommendedLevel: '攻城争霸主战场',
    isSiegeMap: true,
    allowRandomScroll: false,
    homeMapId: 'mengzhong_town',
    homeX: 28,
    homeY: 26,
    seed: 9001,
    worldPos: { x: 68, y: 42 },
    bgm: 'siege',
    safeZones: [], // Full war zone!
    portals: [
      { id: 'p_mz_out', x: 8, y: 63, targetMapId: 'mengzhong_town', targetX: 47, targetY: 36, label: '撤往盟重土城' },
      { id: 'p_prov_out', x: 13, y: 66, targetMapId: 'mengzhong_province', targetX: 45, targetY: 34, label: '前往盟重省' },
      { id: 'p_secret_in', x: 59, y: 60, targetMapId: 'sabuk_secret', targetX: 6, targetY: 24, label: '秘密通道(城外入口)' },
      { id: 'p_secret_plaza', x: 26, y: 31, targetMapId: 'sabuk_secret', targetX: 22, targetY: 12, label: '秘道井口(通往密道)' },
      { id: 'p_palace_1', x: 34, y: 18, targetMapId: 'sabuk_palace', targetX: 18, targetY: 29, label: '进入沙巴克皇宫' },
      { id: 'p_palace_2', x: 38, y: 18, targetMapId: 'sabuk_palace', targetX: 22, targetY: 29, label: '进入沙巴克皇宫' },
      { id: 'p_shop_wp', x: 20, y: 28, targetMapId: 'sabuk_weapon_shop', targetX: 12, targetY: 19, label: '进入沙巴克武器店' },
    ],
    npcs: [
      { id: 'npc_sb_lord', name: '沙巴克管理员', title: '沙城政务官', role: 'sabuk_lord', x: 36, y: 23, color: '#f2c14e', greeting: '沙巴克乃玛法荣耀之巅！占领皇宫的行会将享有全城8折补给与税收分红！' },
      { id: 'npc_sb_pot', name: '沙城药店老板', title: '药店老板(沙城8折)', role: 'potion', x: 50, y: 29, color: '#d9534f', greeting: '沙巴克成员购药享八折优惠！战况激烈，快补满太阳水！', shopItems: BASIC_POTION_SHOP },
      { id: 'npc_sb_ar', name: '沙城服装店', title: '服装店老板(沙城8折)', role: 'armor', x: 50, y: 22, color: '#6994b8', greeting: '随时修理受损战甲，沙城成员享八折优惠！', shopItems: MID_ARMOR_SHOP },
      { id: 'npc_sb_gro', name: '沙城杂货商', title: '军需补给(沙城8折)', role: 'grocer', x: 46, y: 35, color: '#d6a45c', greeting: '攻城战备卷轴、修复油、祝福油一应俱全！', shopItems: BASIC_GROCER_SHOP },
      { id: 'npc_sb_wh', name: '沙城仓库', title: '仓库管理员', role: 'warehouse', x: 21, y: 22, color: '#8ab096', greeting: '攻城补给物资随时存取。' },
      { id: 'npc_sb_camp_pot', name: '前线军需官', title: '城外随军药商', role: 'potion', x: 31, y: 61, color: '#e06b5c', greeting: '攻城在即，太阳水与红蓝药水备足再冲桥！', shopItems: BASIC_POTION_SHOP },
      makeVeteran('npc_sb_vet', 10, 59, '前线驿使'),
    ],
    buildings: [
      { x: 28, y: 9, w: 16, h: 8, label: '沙巴克皇宫', style: 'palace' },
      { x: 15, y: 25, w: 5, h: 4, label: '沙城武器店', style: 'shop' },
      { x: 52, y: 26, w: 5, h: 4, label: '沙城药店', style: 'shop' },
      { x: 52, y: 19, w: 5, h: 3, label: '沙城服装店', style: 'shop' },
      { x: 48, y: 33, w: 5, h: 3, label: '沙城杂货铺', style: 'shop' },
      { x: 16, y: 18, w: 5, h: 3, label: '沙城仓库', style: 'house' },
      { x: 27, y: 39, w: 4, h: 3, label: '西箭塔', style: 'tower' },
      { x: 41, y: 39, w: 4, h: 3, label: '东箭塔', style: 'tower' },
      { x: 12, y: 7, w: 3, h: 3, label: '西北角楼', style: 'tower' },
      { x: 56, y: 7, w: 3, h: 3, label: '东北角楼', style: 'tower' },
      { x: 13, y: 38, w: 3, h: 3, label: '西南角楼', style: 'tower' },
      { x: 55, y: 38, w: 3, h: 3, label: '东南角楼', style: 'tower' },
    ],
    spawns: [], // Populated dynamically by AI siege guilds & patrolling defenders!
    description: '完整涵盖城外沙漠营地、护城河与三座石桥、城墙马道、可摧毁城门、城内街道商铺、中央广场、复活点、秘密通道与皇宫的大型攻城主战场！',
  },
  {
    id: 'sabuk_palace',
    name: '沙巴克皇宫',
    region: 'siege',
    theme: 'palace',
    width: 40,
    height: 36,
    recommendedLevel: '皇宫决胜点',
    isSiegeMap: true,
    isPalaceMap: true,
    allowRandomScroll: false,
    homeMapId: 'mengzhong_town',
    homeX: 28,
    homeY: 26,
    seed: 9002,
    worldPos: { x: 68, y: 34 },
    bgm: 'siege',
    safeZones: [],
    portals: [
      { id: 'p_out_1', x: 18, y: 31, targetMapId: 'sabuk_city', targetX: 34, targetY: 20, label: '离开皇宫(广场)' },
      { id: 'p_out_2', x: 22, y: 31, targetMapId: 'sabuk_city', targetX: 38, targetY: 20, label: '离开皇宫(广场)' },
      { id: 'p_secret', x: 34, y: 10, targetMapId: 'sabuk_secret', targetX: 38, targetY: 24, label: '皇宫暗道' },
    ],
    npcs: [
      { id: 'npc_sp_lord', name: '沙巴克城主雕像', title: '皇权象征', role: 'sabuk_lord', x: 20, y: 10, color: '#f2c14e', greeting: '攻城战结束时，稳固占领此皇宫的行会将成为新的沙巴克霸主！' },
    ],
    buildings: [],
    spawns: [],
    description: '决定沙巴克归属的最终决战大殿！肃清敌对行会成员即可夺取皇宫占领权！',
  },
  {
    id: 'sabuk_secret',
    name: '沙巴克秘密通道',
    region: 'siege',
    theme: 'secret',
    width: 44,
    height: 44,
    recommendedLevel: '奇袭秘道',
    isDark: true,
    isSiegeMap: true,
    allowRandomScroll: false,
    homeMapId: 'mengzhong_town',
    homeX: 28,
    homeY: 26,
    seed: 9003,
    worldPos: { x: 75, y: 45 },
    bgm: 'cave',
    safeZones: [],
    portals: [
      { id: 'p_city_ext', x: 5, y: 24, targetMapId: 'sabuk_city', targetX: 56, targetY: 58, label: '返回沙城东郊' },
      { id: 'p_palace_sneak', x: 39, y: 24, targetMapId: 'sabuk_palace', targetX: 32, targetY: 12, label: '奇袭潜入沙巴克皇宫' },
      { id: 'p_shop_sneak', x: 22, y: 10, targetMapId: 'sabuk_city', targetX: 26, targetY: 32, label: '潜出至沙城广场' },
    ],
    npcs: [],
    buildings: [],
    spawns: [
      { monsterId: 'm_zombie', count: 5, x: 18, y: 28, radius: 7 },
      { monsterId: 'm_blackboar', count: 4, x: 28, y: 22, radius: 7 },
    ],
    description: '绕开正面坚固城门的地下密道，进攻方精锐小队可由此奇袭沙巴克广场与皇宫后殿！',
  },
  {
    id: 'sabuk_weapon_shop',
    name: '沙巴克武器店',
    region: 'siege',
    theme: 'shop',
    width: 24,
    height: 24,
    recommendedLevel: '沙城商铺',
    isTown: true,
    allowRandomScroll: false,
    homeMapId: 'mengzhong_town',
    homeX: 28,
    homeY: 26,
    seed: 9004,
    worldPos: { x: 64, y: 45 },
    bgm: 'town',
    safeZones: [{ x: 12, y: 12, radius: 10 }],
    portals: [
      { id: 'p_out', x: 12, y: 21, targetMapId: 'sabuk_city', targetX: 20, targetY: 30, label: '返回沙巴克广场' },
    ],
    npcs: [
      { id: 'npc_sb_smith', name: '沙城首席铁匠', title: '武器店老板(沙城8折)', role: 'weapon', x: 12, y: 9, color: '#e8b848', greeting: '沙巴克历代城主皆在此修整神兵！本城行会成员享8折特惠。', shopItems: [...MID_WEAPON_SHOP, 'sp_bless_oil', 'sp_repair_oil'] },
    ],
    buildings: [],
    spawns: [],
    description: '沙巴克城内闻名遐迩的锻造铺，攻城间隙休整与特修武器的安全港湾。',
  },
];

export const MAPS: Record<string, MapConfig> = Object.fromEntries(
  RAW_MAPS.map((m) => [m.id, m])
);

export const ALL_MAPS: MapConfig[] = RAW_MAPS;

// Tile types rendered by MarfaScene
export enum TileKind {
  Grass = 0,
  GrassDark = 1,
  Dirt = 2,
  Stone = 3,
  SafeStone = 4,
  Sand = 5,
  SandStone = 6,
  CaveFloor = 7,
  CaveWall = 8,
  Water = 9,
  TempleFloor = 10,
  RedMoonFloor = 11,
  Carpet = 12,
  WoodFloor = 13,
  CityWall = 14,
  CityGate = 15,
}

export interface MapProp {
  x: number;
  y: number;
  kind:
    | 'tree_pine'
    | 'tree_ginkgo'
    | 'tree_dead'
    | 'rock'
    | 'pillar'
    | 'zuma_pillar'
    | 'tomb_pillar'
    | 'torch'
    | 'banner'
    | 'statue'
    | 'cactus'
    | 'palm'
    | 'brazier'
    | 'crate'
    | 'well'
    | 'anvil'
    | 'stall'
    | 'bones'
    | 'coffin'
    | 'lantern_post';
  bannerColor?: string;
}

export interface ZoneMarker {
  x: number;
  y: number;
  label: string;
}

export interface GeneratedMapData {
  width: number;
  height: number;
  tiles: Uint8Array;
  solid: Uint8Array; // 1 = blocked
  props: MapProp[];
  torches: { x: number; y: number }[];
  gateTiles: { x: number; y: number }[];
  zoneMarkers: ZoneMarker[];
}

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const mapGridCache = new Map<string, GeneratedMapData>();

export function buildMapGrid(cfg: MapConfig): GeneratedMapData {
  const cached = mapGridCache.get(cfg.id);
  if (cached) return cached;

  const { width, height, theme, seed } = cfg;
  const rand = seededRand(seed);
  const tiles = new Uint8Array(width * height);
  const solid = new Uint8Array(width * height);
  const props: MapProp[] = [];
  const torches: { x: number; y: number }[] = [];
  const gateTiles: { x: number; y: number }[] = [];
  const zoneMarkers: ZoneMarker[] = [];

  const idx = (x: number, y: number) => y * width + x;
  const inBounds = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;

  // Base floor fill per theme
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const r = rand();
      let t = TileKind.Grass;
      switch (theme) {
        case 'village':
        case 'forest':
          t = r < 0.58 ? TileKind.Grass : r < 0.86 ? TileKind.GrassDark : TileKind.Dirt;
          break;
        case 'town':
          t = (x >= 13 && x <= 44 && y >= 10 && y <= 44)
            ? (r < 0.78 ? TileKind.Stone : TileKind.Dirt)
            : (r < 0.65 ? TileKind.Grass : TileKind.GrassDark);
          break;
        case 'canyon':
          t = r < 0.55 ? TileKind.Dirt : r < 0.85 ? TileKind.GrassDark : TileKind.Sand;
          break;
        case 'desert':
          t = r < 0.75 ? TileKind.Sand : r < 0.92 ? TileKind.SandStone : TileKind.Dirt;
          break;
        case 'desert_town':
          t = (x >= 13 && x <= 44 && y >= 12 && y <= 43)
            ? (r < 0.65 ? TileKind.SandStone : TileKind.Stone)
            : (r < 0.8 ? TileKind.Sand : TileKind.Dirt);
          break;
        case 'mine':
        case 'cave':
        case 'secret':
        case 'bone':
          t = r < 0.7 ? TileKind.CaveFloor : TileKind.Dirt;
          break;
        case 'temple':
        case 'tomb':
        case 'zuma':
        case 'bull':
          t = r < 0.74 ? TileKind.TempleFloor : TileKind.Stone;
          break;
        case 'redmoon':
          t = r < 0.7 ? TileKind.RedMoonFloor : TileKind.CaveFloor;
          break;
        case 'island':
          t = (x < 4 || y < 4 || x > width - 5 || y > height - 5)
            ? TileKind.Water
            : (r < 0.5 ? TileKind.Sand : r < 0.85 ? TileKind.Grass : TileKind.SandStone);
          break;
        case 'sabuk':
          if (y <= 41 && x >= 11 && x <= 60 && y >= 6) {
            t = r < 0.72 ? TileKind.SandStone : TileKind.Stone;
          } else {
            t = r < 0.78 ? TileKind.Sand : TileKind.Dirt;
          }
          break;
        case 'palace':
          t = (x >= 14 && x <= 26 && y >= 8 && y <= 31)
            ? TileKind.Carpet
            : TileKind.TempleFloor;
          break;
        case 'shop':
          t = TileKind.WoodFloor;
          break;
      }
      tiles[idx(x, y)] = t;
      if (t === TileKind.Water) solid[idx(x, y)] = 1;
    }
  }

  // Border walls
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const edge = x <= 1 || y <= 1 || x >= width - 2 || y >= height - 2;
      if (!edge) continue;
      solid[idx(x, y)] = 1;
      if (cfg.isDark || theme === 'palace' || theme === 'shop') {
        tiles[idx(x, y)] = theme === 'palace' || theme === 'shop' ? TileKind.CityWall : TileKind.CaveWall;
      } else if (theme === 'island') {
        tiles[idx(x, y)] = TileKind.Water;
      }
    }
  }

  // Roads connecting center to portals
  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);
  for (const p of cfg.portals) {
    let rx = cx;
    let ry = cy;
    let guard = 0;
    while ((rx !== p.x || ry !== p.y) && guard < 220) {
      guard++;
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const nx = rx + ox;
          const ny = ry + oy;
          if (nx > 1 && ny > 1 && nx < width - 2 && ny < height - 2) {
            if (theme === 'village' || theme === 'forest' || theme === 'canyon') {
              tiles[idx(nx, ny)] = TileKind.Dirt;
            } else if (theme === 'town' || theme === 'desert_town') {
              tiles[idx(nx, ny)] = TileKind.Stone;
            }
          }
        }
      }
      if (Math.abs(p.x - rx) > Math.abs(p.y - ry)) rx += Math.sign(p.x - rx);
      else ry += Math.sign(p.y - ry);
    }
  }

  // Safe zone carved stone floor + corner torches
  for (const sz of cfg.safeZones) {
    for (let y = Math.floor(sz.y - sz.radius); y <= Math.ceil(sz.y + sz.radius); y++) {
      for (let x = Math.floor(sz.x - sz.radius); x <= Math.ceil(sz.x + sz.radius); x++) {
        if (!inBounds(x, y)) continue;
        const d = Math.hypot(x - sz.x, y - sz.y);
        if (d <= sz.radius) {
          tiles[idx(x, y)] = TileKind.SafeStone;
          solid[idx(x, y)] = 0;
        }
      }
    }
    const r = Math.max(3, sz.radius - 1);
    const corners = [
      [sz.x - r, sz.y - r],
      [sz.x + r, sz.y - r],
      [sz.x - r, sz.y + r],
      [sz.x + r, sz.y + r],
    ];
    for (const [tx, ty] of corners) {
      const rx = Math.round(tx);
      const ry = Math.round(ty);
      if (inBounds(rx, ry)) {
        props.push({ x: rx, y: ry, kind: 'brazier' });
        torches.push({ x: rx, y: ry });
      }
    }
  }

  // Town city walls & classic 2003 streetscapes for Biqi & Mengzhong
  if (theme === 'town' || theme === 'desert_town') {
    const minX = 12, maxX = width - 13, minY = 10, maxY = height - 13;
    // Wide carved stone cross-avenues inside the city
    for (let x = minX + 1; x < maxX; x++) {
      for (let oy = -2; oy <= 2; oy++) {
        tiles[idx(x, cy + oy)] = theme === 'town' ? TileKind.Stone : TileKind.SandStone;
      }
    }
    for (let y = minY + 1; y < maxY; y++) {
      for (let ox = -2; ox <= 2; ox++) {
        tiles[idx(cx + ox, y)] = theme === 'town' ? TileKind.Stone : TileKind.SandStone;
      }
    }
    // Biqi imperial moat corners & royal crimson carpet up to 比奇皇宫
    if (theme === 'town') {
      for (let y = 17; y <= 24; y++) {
        for (let x = 27; x <= 29; x++) tiles[idx(x, y)] = TileKind.Carpet;
      }
      for (let x = minX - 3; x <= maxX + 3; x++) {
        if (Math.abs(x - cx) > 4) {
          if (inBounds(x, maxY + 3)) { tiles[idx(x, maxY + 3)] = TileKind.Water; solid[idx(x, maxY + 3)] = 1; }
          if (inBounds(x, maxY + 4)) { tiles[idx(x, maxY + 4)] = TileKind.Water; solid[idx(x, maxY + 4)] = 1; }
        } else {
          // Stone moat bridge planks
          if (inBounds(x, maxY + 3)) tiles[idx(x, maxY + 3)] = TileKind.Stone;
          if (inBounds(x, maxY + 4)) tiles[idx(x, maxY + 4)] = TileKind.Stone;
        }
      }
    }
    for (let x = minX; x <= maxX; x++) {
      if (Math.abs(x - cx) > 3) {
        tiles[idx(x, minY)] = TileKind.CityWall; solid[idx(x, minY)] = 1;
        tiles[idx(x, maxY)] = TileKind.CityWall; solid[idx(x, maxY)] = 1;
      }
    }
    for (let y = minY; y <= maxY; y++) {
      if (Math.abs(y - cy) > 3) {
        tiles[idx(minX, y)] = TileKind.CityWall; solid[idx(minX, y)] = 1;
        tiles[idx(maxX, y)] = TileKind.CityWall; solid[idx(maxX, y)] = 1;
      }
    }
    // Banners & gatehouse braziers at all 4 gates
    const bannerSpots: [number, number][] = [
      [cx - 4, maxY + 1], [cx + 4, maxY + 1],
      [cx - 4, minY - 1], [cx + 4, minY - 1],
      [minX - 1, cy - 4], [minX - 1, cy + 4],
      [maxX + 1, cy - 4], [maxX + 1, cy + 4],
    ];
    for (const [bx, by] of bannerSpots) {
      if (inBounds(bx, by)) {
        props.push({ x: bx, y: by, kind: 'banner', bannerColor: theme === 'town' ? '#9c2d1f' : '#b88628' });
      }
    }
    for (const [tx, ty] of [[cx - 3, maxY + 1], [cx + 3, maxY + 1], [cx - 3, minY + 1], [cx + 3, minY + 1]]) {
      if (inBounds(tx, ty)) {
        props.push({ x: tx, y: ty, kind: theme === 'town' ? 'lantern_post' : 'brazier' });
        torches.push({ x: tx, y: ty });
      }
    }
    // Town merchant life props: ancient well, forge anvil, stalls, crates & street lanterns
    if (cfg.id === 'biqi_city') {
      const townProps: [number, number, MapProp['kind'], boolean][] = [
        [24, 28, 'well', true],
        [21, 22, 'anvil', true],
        [15, 25, 'crate', true],
        [36, 35, 'crate', true],
        [22, 35, 'stall', true],
        [34, 35, 'stall', true],
        [15, 16, 'tree_ginkgo', true],
        [42, 16, 'tree_ginkgo', true],
        [15, 42, 'tree_ginkgo', true],
        [42, 42, 'tree_ginkgo', true],
        [25, 20, 'lantern_post', false],
        [31, 20, 'lantern_post', false],
        [23, 31, 'lantern_post', false],
        [33, 31, 'lantern_post', false],
      ];
      for (const [px0, py0, kind, block] of townProps) {
        props.push({ x: px0, y: py0, kind });
        if (block) solid[idx(px0, py0)] = 1;
        if (kind === 'lantern_post') torches.push({ x: px0, y: py0 });
      }
    } else if (cfg.id === 'mengzhong_town') {
      const mzProps: [number, number, MapProp['kind'], boolean][] = [
        [24, 26, 'well', true],
        [21, 20, 'anvil', true],
        [15, 23, 'crate', true],
        [35, 33, 'crate', true],
        [22, 33, 'stall', true],
        [33, 33, 'stall', true],
        [22, 18, 'brazier', false],
        [34, 18, 'brazier', false],
        [18, 41, 'crate', true],
        [38, 41, 'tree_dead', true],
        [15, 14, 'cactus', true],
        [41, 14, 'cactus', true],
      ];
      for (const [px0, py0, kind, block] of mzProps) {
        props.push({ x: px0, y: py0, kind });
        if (block) solid[idx(px0, py0)] = 1;
        if (kind === 'brazier') torches.push({ x: px0, y: py0 });
      }
    }
  }

  // Special grand layout for Sabuk Castle (沙巴克城)
  // Complete tactical zones: 城外沙漠、三方营地、护城河与三座石桥、城墙马道、可破城门、城内街道、中央广场、商铺、复活点、皇宫前坪、密道入口
  if (theme === 'sabuk') {
    const minX = 11, maxX = 60, minY = 6, gateY = 42;

    // 1. Inner courtyard base sandstone paving
    for (let y = minY + 2; y <= gateY - 2; y++) {
      for (let x = minX + 2; x <= maxX - 2; x++) {
        tiles[idx(x, y)] = (x + y) % 5 === 0 ? TileKind.Sand : TileKind.SandStone;
      }
    }

    // 2. Outer defensive moat (护城河) across y = 46..47 with 3 wide stone siege bridges!
    for (let x = 8; x <= 63; x++) {
      const isMainBridge = x >= 32 && x <= 40;
      const isWestBridge = x >= 17 && x <= 20;
      const isEastBridge = x >= 52 && x <= 55;
      for (let y = 46; y <= 47; y++) {
        if (isMainBridge || isWestBridge || isEastBridge) {
          tiles[idx(x, y)] = TileKind.Stone;
          solid[idx(x, y)] = 0;
        } else {
          tiles[idx(x, y)] = TileKind.Water;
          solid[idx(x, y)] = 1;
        }
      }
    }
    // Side moat banks along west/east flanks for fortress perimeter feel
    for (let y = 30; y <= 46; y++) {
      tiles[idx(8, y)] = TileKind.Water; solid[idx(8, y)] = 1;
      tiles[idx(63, y)] = TileKind.Water; solid[idx(63, y)] = 1;
    }
    // Forecourt approach stone apron (护城河与城门间前坪)
    for (let y = 43; y <= 45; y++) {
      for (let x = 14; x <= 57; x++) {
        tiles[idx(x, y)] = x >= 32 && x <= 40 ? TileKind.Stone : TileKind.Dirt;
      }
    }
    // Main desert approach road leading to central bridge & camp roads
    for (let y = 48; y <= 65; y++) {
      for (let x = 34; x <= 38; x++) tiles[idx(x, y)] = TileKind.Dirt;
    }
    for (let x = 18; x <= 55; x++) {
      tiles[idx(x, 53)] = TileKind.Dirt;
      tiles[idx(x, 54)] = TileKind.Dirt;
    }

    // 3. Attacking guilds outer desert rally camps / respawn pads
    // West Camp: 王者归来复活集结点 (x=16..22, y=57..62)
    for (let y = 57; y <= 62; y++) {
      for (let x = 16; x <= 22; x++) tiles[idx(x, y)] = TileKind.SandStone;
    }
    // East Camp: 战神殿复活集结点 (x=50..56, y=57..62)
    for (let y = 57; y <= 62; y++) {
      for (let x = 50; x <= 56; x++) tiles[idx(x, y)] = TileKind.SandStone;
    }
    // South Forward Camp: 先锋/自建行会集结点 (x=33..39, y=61..65)
    for (let y = 61; y <= 65; y++) {
      for (let x = 33; x <= 39; x++) tiles[idx(x, y)] = TileKind.SandStone;
    }

    // 4. Double-thickness Sabuk fortress walls & destructible City Gate (x=33..39, y=42)
    for (let x = minX; x <= maxX; x++) {
      tiles[idx(x, minY)] = TileKind.CityWall; solid[idx(x, minY)] = 1;
      tiles[idx(x, minY + 1)] = TileKind.CityWall; solid[idx(x, minY + 1)] = 1;
      if (x >= 33 && x <= 39) {
        tiles[idx(x, gateY)] = TileKind.CityGate;
        solid[idx(x, gateY)] = 1; // opened dynamically when gateHp <= 0
        gateTiles.push({ x, y: gateY });
        tiles[idx(x, gateY - 1)] = TileKind.Stone;
      } else {
        tiles[idx(x, gateY)] = TileKind.CityWall; solid[idx(x, gateY)] = 1;
        tiles[idx(x, gateY - 1)] = TileKind.CityWall; solid[idx(x, gateY - 1)] = 1;
      }
    }
    for (let y = minY; y <= gateY; y++) {
      tiles[idx(minX, y)] = TileKind.CityWall; solid[idx(minX, y)] = 1;
      tiles[idx(minX + 1, y)] = TileKind.CityWall; solid[idx(minX + 1, y)] = 1;
      tiles[idx(maxX, y)] = TileKind.CityWall; solid[idx(maxX, y)] = 1;
      tiles[idx(maxX - 1, y)] = TileKind.CityWall; solid[idx(maxX - 1, y)] = 1;
    }

    // 5. Inner wall rampart walkway (守城内马道 y=39..40)
    for (let x = 16; x <= 55; x++) {
      tiles[idx(x, 40)] = TileKind.Stone;
      tiles[idx(x, 39)] = TileKind.Stone;
    }

    // 6. Grand central plaza (沙巴克广场) & structured inner street grid
    for (let y = 25; y <= 34; y++) {
      for (let x = 29; x <= 43; x++) {
        tiles[idx(x, y)] = TileKind.Stone;
      }
    }
    // East-West commercial boulevard
    for (let x = 15; x <= 56; x++) {
      tiles[idx(x, 28)] = TileKind.Stone;
      tiles[idx(x, 29)] = TileKind.Stone;
    }
    // North palace esplanade
    for (let y = 18; y <= 22; y++) {
      for (let x = 23; x <= 49; x++) tiles[idx(x, y)] = TileKind.Stone;
    }
    // West & East inner shop alleys (巷战侧道)
    for (let y = 20; y <= 38; y++) {
      tiles[idx(22, y)] = TileKind.Stone;
      tiles[idx(23, y)] = TileKind.Stone;
      tiles[idx(48, y)] = TileKind.Stone;
      tiles[idx(49, y)] = TileKind.Stone;
    }
    // Royal crimson carpet avenue from gate straight to palace doors
    for (let y = 18; y <= 41; y++) {
      for (let x = 34; x <= 38; x++) {
        tiles[idx(x, y)] = TileKind.Carpet;
      }
    }
    // 7. Defender respawn plaza (守城复活点 x=23..29, y=32..37)
    for (let y = 32; y <= 37; y++) {
      for (let x = 23; x <= 29; x++) {
        tiles[idx(x, y)] = TileKind.SafeStone;
      }
    }

    // 8. Banners, braziers, camp standards & street props
    for (const bx of [31, 41]) {
      props.push({ x: bx, y: gateY + 2, kind: 'brazier' });
      torches.push({ x: bx, y: gateY + 2 });
      props.push({ x: bx, y: gateY - 2, kind: 'banner', bannerColor: '#b3281d' });
      // Central bridge entrance braziers
      props.push({ x: bx, y: 48, kind: 'brazier' });
      torches.push({ x: bx, y: 48 });
    }
    for (const ry of [21, 26, 32, 37]) {
      props.push({ x: 32, y: ry, kind: 'brazier' });
      torches.push({ x: 32, y: ry });
      props.push({ x: 40, y: ry, kind: 'brazier' });
      torches.push({ x: 40, y: ry });
    }
    // Side bridge torches & wall braziers
    for (const wx of [16, 21, 51, 56]) {
      props.push({ x: wx, y: 48, kind: 'torch' });
      torches.push({ x: wx, y: 48 });
    }
    for (const wx of [18, 25, 47, 54]) {
      props.push({ x: wx, y: gateY + 1, kind: 'brazier' });
      torches.push({ x: wx, y: gateY + 1 });
    }

    const sabukProps: [number, number, MapProp['kind'], boolean, string?][] = [
      // Inner courtyard & respawn square
      [26, 33, 'well', true],
      [21, 27, 'anvil', true],
      [15, 22, 'crate', true],
      [51, 31, 'crate', true],
      [47, 24, 'stall', true],
      [45, 36, 'stall', true],
      [25, 20, 'lantern_post', false],
      [47, 20, 'lantern_post', false],
      [24, 36, 'banner', false, '#d9534f'],
      [29, 36, 'banner', false, '#d9534f'],
      // West Camp (王者归来 - blue banners)
      [16, 57, 'banner', false, '#52a8ff'],
      [22, 57, 'banner', false, '#52a8ff'],
      [19, 56, 'brazier', false],
      [15, 61, 'crate', true],
      // East Camp (战神殿 - gold banners)
      [50, 57, 'banner', false, '#e8b848'],
      [56, 57, 'banner', false, '#e8b848'],
      [53, 56, 'brazier', false],
      [57, 61, 'crate', true],
      // South forward camp
      [33, 61, 'brazier', false],
      [39, 61, 'brazier', false],
      [30, 62, 'stall', true],
      // Secret tunnel outer marker (east dunes)
      [57, 58, 'rock', true],
      [61, 58, 'torch', false],
      [61, 61, 'bones', false],
    ];
    for (const [px0, py0, kind, block, bCol] of sabukProps) {
      props.push({ x: px0, y: py0, kind, bannerColor: bCol || '#b3281d' });
      if (block) solid[idx(px0, py0)] = 1;
      if (kind === 'brazier' || kind === 'lantern_post' || kind === 'torch') torches.push({ x: px0, y: py0 });
    }
    zoneMarkers.push(
      { x: 36, y: 44, label: '沙巴克城门' },
      { x: 36, y: 47, label: '护城主桥' },
      { x: 18, y: 47, label: '西侧护城桥' },
      { x: 53, y: 47, label: '东侧护城桥' },
      { x: 21, y: 40, label: '城墙内马道' },
      { x: 51, y: 40, label: '城墙内马道' },
      { x: 36, y: 29, label: '沙巴克广场' },
      { x: 26, y: 35, label: '守军复活点' },
      { x: 50, y: 27, label: '沙城商铺区' },
      { x: 36, y: 17, label: '皇宫正门' },
      { x: 59, y: 58, label: '秘密通道入口' },
      { x: 19, y: 59, label: '王者归来营地' },
      { x: 53, y: 59, label: '战神殿营地' },
      { x: 36, y: 63, label: '城外沙漠集结地' }
    );
  }

  // Palace throne hall: grand carpet cross, choke vestibule, pillars, braziers & rear ambush door
  if (theme === 'palace') {
    for (let y = 7; y <= 31; y++) {
      for (let x = 17; x <= 23; x++) tiles[idx(x, y)] = TileKind.Carpet;
    }
    for (let x = 10; x <= 30; x++) {
      tiles[idx(x, 18)] = TileKind.Carpet;
      tiles[idx(x, 19)] = TileKind.Carpet;
    }
    // Raised golden stone dais around lord statue
    for (let y = 8; y <= 13; y++) {
      for (let x = 15; x <= 25; x++) tiles[idx(x, y)] = TileKind.SafeStone;
    }
    // Entrance defensive side walls forming classic 1.76 palace doorway choke
    for (let x = 6; x <= 14; x++) {
      tiles[idx(x, 26)] = TileKind.CaveWall; solid[idx(x, 26)] = 1;
    }
    for (let x = 26; x <= 34; x++) {
      tiles[idx(x, 26)] = TileKind.CaveWall; solid[idx(x, 26)] = 1;
    }
    for (const py of [11, 16, 21, 29]) {
      for (const px of [11, 29]) {
        props.push({ x: px, y: py, kind: 'pillar' });
        solid[idx(px, py)] = 1;
      }
      for (const bx of [14, 26]) {
        props.push({ x: bx, y: py, kind: 'brazier' });
        torches.push({ x: bx, y: py });
      }
    }
    props.push({ x: 15, y: 8, kind: 'banner', bannerColor: '#c92a2a' });
    props.push({ x: 25, y: 8, kind: 'banner', bannerColor: '#c92a2a' });
    props.push({ x: 33, y: 12, kind: 'torch' });
    torches.push({ x: 33, y: 12 });
    zoneMarkers.push(
      { x: 20, y: 19, label: '皇宫占领核心区' },
      { x: 20, y: 28, label: '皇宫正门防线' },
      { x: 34, y: 11, label: '后殿秘道暗门' }
    );
  }

  // Mark building footprints solid
  for (const b of cfg.buildings) {
    for (let y = b.y; y < b.y + b.h; y++) {
      for (let x = b.x; x < b.x + b.w; x++) {
        if (inBounds(x, y)) solid[idx(x, y)] = 1;
      }
    }
  }

  // Protected circles (portals, NPCs, safe zones, Sabuk gate, bridges & rally camps)
  const isProtected = (x: number, y: number): boolean => {
    for (const p of cfg.portals) {
      if (Math.hypot(x - p.x, y - p.y) < 4.5) return true;
    }
    for (const n of cfg.npcs) {
      if (Math.hypot(x - n.x, y - n.y) < 3.5) return true;
    }
    for (const sz of cfg.safeZones) {
      if (Math.hypot(x - sz.x, y - sz.y) <= sz.radius + 1.5) return true;
    }
    for (const b of cfg.buildings) {
      if (x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) return true;
    }
    if (theme === 'sabuk') {
      if (x >= 7 && x <= 64 && y >= 5 && y <= 50) return true; // castle + moat + bridges
      if (x >= 13 && x <= 61 && y >= 50 && y <= 66) return true; // rally camps + main desert approaches
    }
    if (theme === 'palace' || theme === 'shop' || theme === 'secret') return true;
    if (Math.abs(x - cx) <= 2 || Math.abs(y - cy) <= 2) return true;
    return false;
  };

  // Dungeon internal architecture: dedicated structured layouts for 石墓 (tomb) & 祖玛寺庙 (zuma)!
  if (cfg.isDark) {
    if (theme === 'tomb') {
      // Iconic Stone Tomb (猪洞): wide brick corridors, symmetrical tomb pillars, sarcophagi, braziers & bones
      for (let gy = 10; gy < height - 8; gy += 12) {
        for (let gx = 10; gx < width - 8; gx += 12) {
          if (isProtected(gx, gy)) continue;
          // L-shaped / small brick wall divider leaving wide walkable halls (no deadlocks)
          for (let ox = -1; ox <= 1; ox++) {
            const wx = gx + ox;
            if (inBounds(wx, gy) && !isProtected(wx, gy) && rand() < 0.72) {
              tiles[idx(wx, gy)] = TileKind.CaveWall;
              solid[idx(wx, gy)] = 1;
            }
          }
          if (inBounds(gx, gy + 2) && !solid[idx(gx, gy + 2)] && !isProtected(gx, gy + 2)) {
            props.push({ x: gx, y: gy + 2, kind: rand() < 0.55 ? 'tomb_pillar' : 'coffin' });
            solid[idx(gx, gy + 2)] = 1;
          }
          if (inBounds(gx + 3, gy + 1) && !solid[idx(gx + 3, gy + 1)] && rand() < 0.55) {
            props.push({ x: gx + 3, y: gy + 1, kind: rand() < 0.6 ? 'bones' : 'crate' });
          }
        }
      }
      // Stone Tomb 7 iconic central BOSS hall carpet & ring of braziers
      if (cfg.id === 'stone_tomb_7') {
        for (let y = cy - 5; y <= cy + 5; y++) {
          for (let x = cx - 5; x <= cx + 5; x++) {
            if (inBounds(x, y) && !solid[idx(x, y)]) tiles[idx(x, y)] = TileKind.SafeStone;
          }
        }
        for (const [bx, by] of [[cx - 5, cy - 5], [cx + 5, cy - 5], [cx - 5, cy + 5], [cx + 5, cy + 5]]) {
          props.push({ x: bx, y: by, kind: 'brazier' });
          torches.push({ x: bx, y: by });
        }
        zoneMarkers.push({ x: cx, y: cy, label: '石墓七层·白野猪殿' });
      }
      for (let y = 7; y < height - 6; y += 9) {
        for (let x = 7; x < width - 6; x += 9) {
          if (inBounds(x, y) && !solid[idx(x, y)]) {
            const isBr = (x + y) % 18 === 0;
            props.push({ x, y, kind: isBr ? 'brazier' : 'torch' });
            torches.push({ x, y });
          }
        }
      }
    } else if (theme === 'zuma') {
      // Iconic Zuma Temple (祖玛寺庙): grand ancient colonnade, glowing statues, bronze walls & throne runner
      if (cfg.id === 'zuma_throne') {
        for (let y = 8; y < height - 8; y++) {
          for (let x = cx - 2; x <= cx + 2; x++) {
            if (inBounds(x, y)) tiles[idx(x, y)] = TileKind.Carpet;
          }
        }
        for (let y = 10; y < height - 8; y += 6) {
          for (const px0 of [cx - 5, cx + 5]) {
            if (inBounds(px0, y)) {
              props.push({ x: px0, y, kind: y % 12 === 10 ? 'statue' : 'zuma_pillar' });
              solid[idx(px0, y)] = 1;
            }
          }
          for (const bx0 of [cx - 3, cx + 3]) {
            if (inBounds(bx0, y)) {
              props.push({ x: bx0, y, kind: 'brazier' });
              torches.push({ x: bx0, y });
            }
          }
        }
        zoneMarkers.push({ x: cx, y: cy, label: '祖玛教主圣坛' });
      } else {
        for (let gy = 8; gy < height - 7; gy += 10) {
          for (let gx = 8; gx < width - 7; gx += 10) {
            if (isProtected(gx, gy)) continue;
            const roll = rand();
            if (roll < 0.42) {
              props.push({ x: gx, y: gy, kind: 'zuma_pillar' });
              solid[idx(gx, gy)] = 1;
            } else if (roll < 0.72) {
              props.push({ x: gx, y: gy, kind: 'statue' });
              solid[idx(gx, gy)] = 1;
            } else {
              tiles[idx(gx, gy)] = TileKind.CaveWall;
              solid[idx(gx, gy)] = 1;
              if (inBounds(gx + 1, gy) && !isProtected(gx + 1, gy)) {
                tiles[idx(gx + 1, gy)] = TileKind.CaveWall;
                solid[idx(gx + 1, gy)] = 1;
              }
            }
            if (inBounds(gx + 2, gy + 2) && !solid[idx(gx + 2, gy + 2)] && rand() < 0.35) {
              props.push({ x: gx + 2, y: gy + 2, kind: 'bones' });
            }
          }
        }
        for (let y = 7; y < height - 6; y += 9) {
          for (let x = 7; x < width - 6; x += 9) {
            if (inBounds(x, y) && !solid[idx(x, y)]) {
              props.push({ x, y, kind: (x + y) % 18 === 0 ? 'brazier' : 'torch' });
              torches.push({ x, y });
            }
          }
        }
      }
    } else if (theme === 'secret') {
      // Hand-crafted Sabuk Secret Tunnel catacombs (东郊入口 5,24 -> 中央伏击厅 22,24 -> 广场井口 22,10 / 皇宫暗门 39,24)
      for (let y = 2; y < height - 2; y++) {
        for (let x = 2; x < width - 2; x++) {
          tiles[idx(x, y)] = TileKind.CaveWall;
          solid[idx(x, y)] = 1;
        }
      }
      const carveRect = (x0: number, y0: number, x1: number, y1: number, floor: TileKind = TileKind.CaveFloor) => {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (inBounds(x, y)) {
              tiles[idx(x, y)] = floor;
              solid[idx(x, y)] = 0;
            }
          }
        }
      };
      // Entry chamber (west), central ambush hall, palace rear chamber (east), square well chamber (north), side flank bypass (south)
      carveRect(3, 20, 10, 28, TileKind.Stone);
      carveRect(10, 22, 16, 26, TileKind.CaveFloor);
      carveRect(16, 18, 28, 30, TileKind.Stone); // central ambush junction
      carveRect(20, 8, 24, 18, TileKind.CaveFloor); // north tunnel to square well
      carveRect(18, 7, 26, 13, TileKind.Stone);
      carveRect(28, 22, 35, 26, TileKind.CaveFloor); // east tunnel to palace rear
      carveRect(34, 20, 41, 28, TileKind.Stone);
      // Secondary southern flank bypass for cat-and-mouse ambush
      carveRect(11, 28, 14, 36, TileKind.CaveFloor);
      carveRect(11, 33, 33, 36, TileKind.CaveFloor);
      carveRect(30, 28, 33, 36, TileKind.CaveFloor);
      // Torches, pillars, coffins & bones
      for (const [tx, ty] of [
        [7, 21], [7, 27], [13, 22], [18, 20], [26, 20], [18, 28], [26, 28],
        [20, 14], [24, 10], [31, 22], [37, 21], [37, 27], [15, 34], [28, 34],
      ]) {
        props.push({ x: tx, y: ty, kind: (tx + ty) % 3 === 0 ? 'brazier' : 'torch' });
        torches.push({ x: tx, y: ty });
      }
      for (const [px0, py0] of [[19, 22], [25, 22], [19, 26], [25, 26]]) {
        props.push({ x: px0, y: py0, kind: 'tomb_pillar' });
        solid[idx(px0, py0)] = 1;
      }
      props.push({ x: 22, y: 34, kind: 'coffin' }); solid[idx(22, 34)] = 1;
      props.push({ x: 16, y: 24, kind: 'bones' });
      props.push({ x: 29, y: 25, kind: 'bones' });
      props.push({ x: 35, y: 21, kind: 'bones' });
      zoneMarkers.push(
        { x: 6, y: 24, label: '东郊密道口' },
        { x: 22, y: 24, label: '中央伏击厅' },
        { x: 22, y: 10, label: '沙城广场暗口' },
        { x: 39, y: 24, label: '皇宫后殿暗门' }
      );
    } else {
      const clusterCount = Math.floor((width * height) / 210);
      for (let i = 0; i < clusterCount; i++) {
        const rx = 4 + Math.floor(rand() * (width - 8));
        const ry = 4 + Math.floor(rand() * (height - 8));
        if (isProtected(rx, ry)) continue;
        const rad = 1 + Math.floor(rand() * 2);
        for (let oy = -rad; oy <= rad; oy++) {
          for (let ox = -rad; ox <= rad; ox++) {
            const nx = rx + ox;
            const ny = ry + oy;
            if (!inBounds(nx, ny) || isProtected(nx, ny)) continue;
            if (Math.abs(ox) + Math.abs(oy) <= rad && rand() < 0.72) {
              if (theme === 'temple' || theme === 'bull') {
                if (ox === 0 && oy === 0) {
                  props.push({ x: nx, y: ny, kind: rand() < 0.3 ? 'statue' : 'pillar' });
                  solid[idx(nx, ny)] = 1;
                }
              } else {
                tiles[idx(nx, ny)] = TileKind.CaveWall;
                solid[idx(nx, ny)] = 1;
              }
            }
          }
        }
      }
      // Flickering cave torches & occasional bones for atmosphere
      for (let y = 7; y < height - 6; y += 9) {
        for (let x = 7; x < width - 6; x += 9) {
          const tx = x + Math.floor(rand() * 3) - 1;
          const ty = y + Math.floor(rand() * 3) - 1;
          if (inBounds(tx, ty) && !solid[idx(tx, ty)]) {
            props.push({ x: tx, y: ty, kind: 'torch' });
            torches.push({ x: tx, y: ty });
          }
        }
      }
    }
  } else if (theme !== 'palace' && theme !== 'shop') {
    // Outdoor trees, rocks, cacti, palms
    const propDensity = theme === 'forest' ? 0.085 : theme === 'village' ? 0.055 : theme === 'desert' ? 0.025 : 0.035;
    for (let y = 3; y < height - 3; y++) {
      for (let x = 3; x < width - 3; x++) {
        if (solid[idx(x, y)] || isProtected(x, y)) continue;
        if (tiles[idx(x, y)] === TileKind.Dirt && (theme === 'village' || theme === 'forest')) continue;
        if (tiles[idx(x, y)] === TileKind.Stone) continue;
        if (rand() > propDensity) continue;

        let kind: MapProp['kind'] = 'tree_pine';
        if (theme === 'village') kind = rand() < 0.42 ? 'tree_ginkgo' : rand() < 0.8 ? 'tree_pine' : 'rock';
        else if (theme === 'forest') kind = rand() < 0.72 ? 'tree_pine' : rand() < 0.88 ? 'tree_dead' : 'rock';
        else if (theme === 'desert' || theme === 'desert_town' || theme === 'sabuk') kind = rand() < 0.45 ? 'cactus' : rand() < 0.78 ? 'rock' : 'tree_dead';
        else if (theme === 'island') kind = rand() < 0.65 ? 'palm' : 'rock';
        else if (theme === 'canyon') kind = rand() < 0.5 ? 'rock' : 'tree_dead';
        else if (theme === 'town') kind = rand() < 0.55 ? 'tree_ginkgo' : 'tree_pine';

        props.push({ x, y, kind });
        solid[idx(x, y)] = 1;
      }
    }
  }

  // Ensure exact portal and NPC positions are walkable
  for (const p of cfg.portals) {
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const nx = p.x + ox, ny = p.y + oy;
        if (inBounds(nx, ny)) solid[idx(nx, ny)] = 0;
      }
    }
  }
  for (const n of cfg.npcs) {
    if (inBounds(n.x, n.y)) solid[idx(n.x, n.y)] = 0;
  }

  // Iconic giant ancient Ginkgo tree & warm starter village props in Ginkgo Valley
  if (cfg.id === 'ginkgo_valley') {
    props.push({ x: 26, y: 21, kind: 'tree_ginkgo' });
    props.push({ x: 23, y: 26, kind: 'well' }); solid[idx(23, 26)] = 1;
    props.push({ x: 29, y: 29, kind: 'stall' }); solid[idx(29, 29)] = 1;
    props.push({ x: 21, y: 23, kind: 'anvil' }); solid[idx(21, 23)] = 1;
    props.push({ x: 31, y: 24, kind: 'crate' }); solid[idx(31, 24)] = 1;
    props.push({ x: 24, y: 31, kind: 'lantern_post' }); torches.push({ x: 24, y: 31 });
    props.push({ x: 28, y: 31, kind: 'lantern_post' }); torches.push({ x: 28, y: 31 });
    zoneMarkers.push({ x: 26, y: 26, label: '银杏村安全区' });
  }
  if (cfg.id === 'biqi_city') {
    zoneMarkers.push({ x: 28, y: 28, label: '比奇安全区' });
  }
  if (cfg.id === 'mengzhong_town') {
    zoneMarkers.push({ x: 28, y: 26, label: '盟重安全区' });
  }

  const result: GeneratedMapData = {
    width,
    height,
    tiles,
    solid,
    props,
    torches,
    gateTiles,
    zoneMarkers,
  };
  mapGridCache.set(cfg.id, result);
  return result;
}
