import { GuildData, GuildStrategy, PlayerClass, SiegeDurationMode, SiegeOrder, SiegePhase } from '../types';

// ==================== Strategy & Order Metadata ====================
export const STRATEGY_META: Record<
  GuildStrategy,
  {
    label: string;
    shortDesc: string;
    classWeights: { warrior: number; mage: number; taoist: number };
    flankerRatio: number;
    retreatHpRatio: number;
    campPos: { x: number; y: number };
    campLabel: string;
  }
> = {
  fortress_defense: {
    label: '铁壁固守',
    shortDesc: '战士城门筑盾墙，法团马道铺火墙，道士治疗并分兵警戒密道与皇宫。',
    classWeights: { warrior: 0.39, mage: 0.35, taoist: 0.26 },
    flankerRatio: 0.12,
    retreatHpRatio: 0.25,
    campPos: { x: 26, y: 35 },
    campLabel: '沙城内院复活点',
  },
  frontal_assault: {
    label: '正面强攻',
    shortDesc: '重装战士正面猛冲护城主桥与城门，冰咆哮与火墙强压防线。',
    classWeights: { warrior: 0.46, mage: 0.31, taoist: 0.23 },
    flankerRatio: 0.14,
    retreatHpRatio: 0.2,
    campPos: { x: 19, y: 59 },
    campLabel: '城外西沙漠营地',
  },
  flank_ambush: {
    label: '奇袭包抄',
    shortDesc: '精锐分队潜入秘密通道突袭广场与皇宫后殿，主力东翼牵制夹击。',
    classWeights: { warrior: 0.33, mage: 0.38, taoist: 0.29 },
    flankerRatio: 0.44,
    retreatHpRatio: 0.28,
    campPos: { x: 53, y: 59 },
    campLabel: '城外东沙漠营地',
  },
  balanced: {
    label: '全能协同',
    shortDesc: '战法道均衡编队，灵活响应会长指令，兼顾强攻、奇袭与皇宫固守。',
    classWeights: { warrior: 0.4, mage: 0.35, taoist: 0.25 },
    flankerRatio: 0.25,
    retreatHpRatio: 0.24,
    campPos: { x: 36, y: 63 },
    campLabel: '城外南先锋营地',
  },
};

export const ORDER_LABELS: Record<SiegeOrder, string> = {
  rally_camp: '营地集结',
  defend_gate: '死守城门',
  guard_tunnel: '警戒密道',
  defend_palace: '固守皇宫',
  assault_gate: '强攻城门',
  flank_secret: '密道奇袭',
  contest_plaza: '广场巷战',
  storm_palace: '总攻皇宫',
  regroup_heal: '回撤整顿',
};

export const ORDER_DESCRIPTIONS: Record<SiegeOrder, string> = {
  rally_camp: '全体在己方营地集结，加盾招神兽',
  defend_gate: '前排堵住城门缺口，法师城墙后铺火墙',
  guard_tunnel: '封锁广场密道出口与商铺侧巷',
  defend_palace: '收缩防线至皇宫正门与大殿内部',
  assault_gate: '主力经护城主桥全力轰击沙巴克城门',
  flank_secret: '大部精锐绕东郊秘密通道潜入腹地',
  contest_plaza: '清剿沙巴克广场与商铺街道敌军',
  storm_palace: '全军不惜代价冲入皇宫夺取占领权',
  regroup_heal: '伤员优先撤回复活点补血补药再战',
};

export const DURATION_PRESETS: Record<
  SiegeDurationMode,
  {
    label: string;
    totalSec: number;
    gateMaxHp: number;
    prepareEnd: number;
    rallyEnd: number;
    gateAutoEnd: number;
    streetsEnd: number;
    desc: string;
  }
> = {
  5: {
    label: '5分钟 · 极速测试',
    totalSec: 300,
    gateMaxHp: 22000,
    prepareEnd: 15,
    rallyEnd: 35,
    gateAutoEnd: 135,
    streetsEnd: 205,
    desc: '快节奏体验全部6个攻城阶段',
  },
  15: {
    label: '15分钟 · 标准演练',
    totalSec: 900,
    gateMaxHp: 46000,
    prepareEnd: 30,
    rallyEnd: 75,
    gateAutoEnd: 390,
    streetsEnd: 620,
    desc: '均衡节奏，适合拉锯攻防与密道战术',
  },
  30: {
    label: '30分钟 · 经典大战',
    totalSec: 1800,
    gateMaxHp: 82000,
    prepareEnd: 50,
    rallyEnd: 120,
    gateAutoEnd: 780,
    streetsEnd: 1260,
    desc: '还原2003沙巴克持久消耗拉锯战',
  },
};

export const SIEGE_PHASE_ORDER: SiegePhase[] = [
  'prepare',
  'rally',
  'gate',
  'streets',
  'palace',
  'ended',
];

export const SIEGE_PHASE_SHORT: Record<SiegePhase, string> = {
  idle: '休战',
  prepare: '准备',
  rally: '集结',
  gate: '城门',
  streets: '巷战',
  palace: '皇宫',
  ended: '结算',
};

export const SIEGE_PHASE_LABELS: Record<SiegePhase, string> = {
  idle: '休战期 (每晚20:00开启 / 可随时测试)',
  prepare: '准备阶段',
  rally: '城外集结',
  gate: '城门攻防',
  streets: '城内巷战',
  palace: '皇宫争夺',
  ended: '攻城结算',
};

export function getGuildStrategy(guild: GuildData): GuildStrategy {
  if (guild.strategy) return guild.strategy;
  if (guild.id === 'guild_ironblood') return 'fortress_defense';
  if (guild.id === 'guild_kings') return 'frontal_assault';
  if (guild.id === 'guild_wargod') return 'flank_ambush';
  return 'balanced';
}

export function getGuildRespawnPos(guild: GuildData, isOwner: boolean): { x: number; y: number } {
  if (isOwner) {
    return { x: 26, y: 35 }; // 沙巴克内院复活点
  }
  const strat = getGuildStrategy(guild);
  if (strat === 'fortress_defense') {
    // Lost Sabuk in an earlier siege -> rally at south-west desert camp
    return { x: 28, y: 61 };
  }
  return { ...STRATEGY_META[strat].campPos };
}

export function pickClassForGuild(strategy: GuildStrategy, index: number, total: number): PlayerClass {
  const w = STRATEGY_META[strategy].classWeights;
  const warCount = Math.round(total * w.warrior);
  const mageCount = Math.round(total * w.mage);
  if (index < warCount) return 'warrior';
  if (index < warCount + mageCount) return 'mage';
  return 'taoist';
}

// ==================== Dynamic Guild Leader Decision Engine ====================
export interface LeaderEvalContext {
  guild: GuildData;
  isOwner: boolean;
  isOccupying: boolean;
  phase: SiegePhase;
  remainingSec: number;
  totalSec: number;
  gateBroken: boolean;
  gateHpRatio: number;
  aliveCount: number;
  totalCount: number;
  ownPalaceCount: number;
  enemyPalaceCount: number;
  enemiesInsideCastle: number;
  currentOrder: SiegeOrder;
}

export function evaluateGuildLeaderOrder(ctx: LeaderEvalContext): {
  order: SiegeOrder;
  cry?: string;
} {
  const {
    guild,
    isOwner,
    isOccupying,
    phase,
    remainingSec,
    gateBroken,
    gateHpRatio,
    aliveCount,
    totalCount,
    ownPalaceCount,
    enemyPalaceCount,
    enemiesInsideCastle,
    currentOrder,
  } = ctx;
  const strat = getGuildStrategy(guild);
  const aliveRatio = totalCount > 0 ? aliveCount / totalCount : 1;

  if (phase === 'prepare') {
    return { order: isOwner ? 'defend_gate' : 'rally_camp' };
  }

  if (phase === 'rally') {
    if (isOwner) {
      return {
        order: 'defend_gate',
        cry:
          currentOrder !== 'defend_gate'
            ? `【${guild.name}】会长 ${guild.leaderName}：全体上城墙马道布防！法师留蓝，道士招满神兽！`
            : undefined,
      };
    }
    const next: SiegeOrder = strat === 'flank_ambush' ? 'rally_camp' : 'rally_camp';
    return { order: next };
  }

  // Final desperation rush in last 75s or palace phase
  if (phase === 'palace' || remainingSec <= 75) {
    if (isOccupying && ownPalaceCount >= enemyPalaceCount + 2) {
      return {
        order: 'defend_palace',
        cry:
          currentOrder !== 'defend_palace'
            ? `【${guild.name}】会长 ${guild.leaderName}：稳住皇宫！道士群疗别停，守到最后一秒！`
            : undefined,
      };
    }
    if (!gateBroken && !isOwner && strat === 'flank_ambush') {
      return {
        order: 'flank_secret',
        cry:
          currentOrder !== 'flank_secret'
            ? `【${guild.name}】会长 ${guild.leaderName}：城门未破，全员走东郊秘密通道直插皇宫后殿！`
            : undefined,
      };
    }
    return {
      order: 'storm_palace',
      cry:
        currentOrder !== 'storm_palace'
          ? `【${guild.name}】会长 ${guild.leaderName}：决战时刻！全军不计代价冲进沙巴克皇宫！`
          : undefined,
    };
  }

  // Heavy casualty brief regroup
  if (aliveRatio < 0.35 && remainingSec > 90) {
    return {
      order: 'regroup_heal',
      cry:
        currentOrder !== 'regroup_heal'
          ? `【${guild.name}】会长 ${guild.leaderName}：伤亡过重，暂退复活点集结喝药，准备反扑！`
          : undefined,
    };
  }

  // Gate phase (城门攻防)
  if (phase === 'gate' || !gateBroken) {
    if (isOwner) {
      if (enemyPalaceCount >= 3 || enemiesInsideCastle >= 10) {
        return {
          order: 'guard_tunnel',
          cry:
            currentOrder !== 'guard_tunnel'
              ? `【${guild.name}】会长 ${guild.leaderName}：敌军奇袭密道潜入城内！回防广场清剿刺客！`
              : undefined,
        };
      }
      if (gateHpRatio < 0.25) {
        return {
          order: 'defend_palace',
          cry:
            currentOrder !== 'defend_palace'
              ? `【${guild.name}】会长 ${guild.leaderName}：城门摇摇欲坠！后排法师撤往广场与皇宫门口布火墙！`
              : undefined,
        };
      }
      return {
        order: 'defend_gate',
        cry:
          currentOrder !== 'defend_gate'
            ? `【${guild.name}】会长 ${guild.leaderName}：堵死沙巴克城门！绝不放敌人踏进一步！`
            : undefined,
      };
    } else {
      // Attacker strategy differentiation
      if (strat === 'flank_ambush') {
        const next: SiegeOrder = gateHpRatio > 0.45 ? 'flank_secret' : 'assault_gate';
        return {
          order: next,
          cry:
            currentOrder !== next
              ? next === 'flank_secret'
                ? `【${guild.name}】会长 ${guild.leaderName}：主力东桥佯攻，奇袭队钻秘密通道掏守军后背！`
                : `【${guild.name}】会长 ${guild.leaderName}：城门残血！全军集火正门，一鼓作气撞开沙城！`
              : undefined,
        };
      }
      return {
        order: 'assault_gate',
        cry:
          currentOrder !== 'assault_gate'
            ? `【${guild.name}】会长 ${guild.leaderName}：战士烈火砍城门！法师雷电火墙压制城内守军！`
            : undefined,
      };
    }
  }

  // Streets phase (城内巷战 - gate is broken!)
  if (isOwner || isOccupying) {
    if (enemyPalaceCount >= 2) {
      return {
        order: 'defend_palace',
        cry:
          currentOrder !== 'defend_palace'
            ? `【${guild.name}】会长 ${guild.leaderName}：皇宫告急！全体兄弟火速回援皇宫正门！`
            : undefined,
      };
    }
    return {
      order: 'contest_plaza',
      cry:
        currentOrder !== 'contest_plaza'
          ? `【${guild.name}】会长 ${guild.leaderName}：在沙巴克广场展开巷战，利用商铺街口分割敌军！`
          : undefined,
    };
  } else {
    if (strat === 'flank_ambush' && Math.random() < 0.45) {
      return {
        order: 'storm_palace',
        cry:
          currentOrder !== 'storm_palace'
            ? `【${guild.name}】会长 ${guild.leaderName}：绕开广场混战，直扑皇宫抢先清场！`
            : undefined,
      };
    }
    if (strat === 'frontal_assault' && ownPalaceCount < enemyPalaceCount && remainingSec < ctx.totalSec * 0.45) {
      return {
        order: 'storm_palace',
        cry:
          currentOrder !== 'storm_palace'
            ? `【${guild.name}】会长 ${guild.leaderName}：广场已稳，全体碾压推进皇宫台阶！`
            : undefined,
      };
    }
    return {
      order: 'contest_plaza',
      cry:
        currentOrder !== 'contest_plaza'
          ? `【${guild.name}】会长 ${guild.leaderName}：杀入城内！控制沙巴克广场与复活点！`
          : undefined,
    };
  }
}

// ==================== Sabuk Moat / Bridge / Gate Waypoint Navigator ====================
/**
 * Computes an obstacle-aware intermediate waypoint in `sabuk_city` so 80+ AI
 * units cross the 3 southern moat bridges (x=19, x=36, x=53 at y=46..47) and
 * the city gate breach (x=36 at y=42) smoothly without needing per-frame A*!
 */
export function getSabukNavWaypoint(
  ax: number,
  ay: number,
  tx: number,
  ty: number,
  gateBroken: boolean
): { wx: number; wy: number } {
  const MOAT_TOP = 45.3;
  const MOAT_BOT = 48.2;
  const WALL_Y = 42;

  const isSouthOfMoat = ay > MOAT_BOT;
  const targetNorthOfMoat = ty < MOAT_TOP;
  const isNorthOfMoat = ay < MOAT_TOP;
  const targetSouthOfMoat = ty > MOAT_BOT;

  // Bridge centers across southern moat (y = 46..47)
  // Wide central bridge: x=32..40 (center 36), west bridge: x=17..20 (18.5), east bridge: x=52..55 (53.5)
  const pickBridgeX = (fromX: number, toX: number): number => {
    const avg = fromX * 0.4 + toX * 0.6;
    if (avg < 26) return 18.5;
    if (avg > 46) return 53.5;
    return 36;
  };

  // Crossing moat northward
  if (isSouthOfMoat && targetNorthOfMoat) {
    const bx = pickBridgeX(ax, tx);
    const inBridgeLane =
      (bx === 36 && ax >= 32.6 && ax <= 39.4) ||
      (bx === 18.5 && ax >= 17.5 && ax <= 19.6) ||
      (bx === 53.5 && ax >= 52.5 && ax <= 54.6);
    if (!inBridgeLane) {
      return { wx: bx, wy: 49.4 };
    }
    return { wx: bx, wy: 44.5 };
  }

  // Crossing moat southward (retreat to camp / flanking to secret tunnel)
  if (isNorthOfMoat && targetSouthOfMoat) {
    // First exit castle through broken gate if currently inside castle
    if (ay < WALL_Y - 0.5) {
      if (!gateBroken) {
        return { wx: Math.max(14, Math.min(57, tx)), wy: 39.5 };
      }
      if (ax < 33.4 || ax > 38.6) {
        return { wx: 36, wy: 40.4 };
      }
      return { wx: 36, wy: 44.0 };
    }
    const bx = pickBridgeX(ax, tx);
    const inBridgeLane =
      (bx === 36 && ax >= 32.6 && ax <= 39.4) ||
      (bx === 18.5 && ax >= 17.5 && ax <= 19.6) ||
      (bx === 53.5 && ax >= 52.5 && ax <= 54.6);
    if (!inBridgeLane) {
      return { wx: bx, wy: 44.4 };
    }
    return { wx: bx, wy: 49.6 };
  }

  // Crossing southern city wall northward (from outer forecourt y=42..46 into castle y<41)
  if (ay >= WALL_Y - 0.2 && ty < WALL_Y - 0.5) {
    if (!gateBroken) {
      // Stop right in front of gatehouse
      return { wx: Math.max(32.5, Math.min(39.5, tx)), wy: 43.8 };
    }
    if (ax < 33.4 || ax > 38.6) {
      return { wx: 36, wy: 44.0 };
    }
    return { wx: 36, wy: 40.0 };
  }

  // Crossing southern city wall southward (from inside castle to forecourt)
  if (ay < WALL_Y - 0.5 && ty >= WALL_Y + 0.2) {
    if (!gateBroken) {
      return { wx: Math.max(14, Math.min(57, tx)), wy: 39.6 };
    }
    if (ax < 33.4 || ax > 38.6) {
      return { wx: 36, wy: 40.2 };
    }
    return { wx: 36, wy: 44.0 };
  }

  return { wx: tx, wy: ty };
}

// ==================== High-Performance Spatial Hash Grid ====================
/**
 * Zero-churn uniform grid spatial index for fast neighbor/AoE queries across
 * 70–100+ simultaneous AI combatants & summons at 60fps.
 */
export class SpatialHash<T extends { x: number; y: number }> {
  private readonly cellSize: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly buckets: T[][];

  constructor(mapWidth: number, mapHeight: number, cellSize = 6) {
    this.cellSize = cellSize;
    this.cols = Math.max(1, Math.ceil(mapWidth / cellSize));
    this.rows = Math.max(1, Math.ceil(mapHeight / cellSize));
    this.buckets = new Array(this.cols * this.rows);
    for (let i = 0; i < this.buckets.length; i++) {
      this.buckets[i] = [];
    }
  }

  public clear(): void {
    for (let i = 0; i < this.buckets.length; i++) {
      this.buckets[i].length = 0;
    }
  }

  public insert(item: T): void {
    const cx = Math.max(0, Math.min(this.cols - 1, Math.floor(item.x / this.cellSize)));
    const cy = Math.max(0, Math.min(this.rows - 1, Math.floor(item.y / this.cellSize)));
    this.buckets[cy * this.cols + cx].push(item);
  }

  public query(x: number, y: number, radius: number, visit: (item: T) => void): void {
    const minCx = Math.max(0, Math.floor((x - radius) / this.cellSize));
    const maxCx = Math.min(this.cols - 1, Math.floor((x + radius) / this.cellSize));
    const minCy = Math.max(0, Math.floor((y - radius) / this.cellSize));
    const maxCy = Math.min(this.rows - 1, Math.floor((y + radius) / this.cellSize));
    for (let cy = minCy; cy <= maxCy; cy++) {
      const rowOff = cy * this.cols;
      for (let cx = minCx; cx <= maxCx; cx++) {
        const b = this.buckets[rowOff + cx];
        for (let k = 0; k < b.length; k++) {
          visit(b[k]);
        }
      }
    }
  }
}

// ==================== Authentic 2003 1.76 Guild Roster Name Generator ====================
const GUILD_ROSTER_NAMES: Record<string, string[]> = {
  guild_ironblood: [
    '铁血战魂', '寒冰烈焰', '青云道长', '狂刀无敌', '火墙焚天', '玄真散人', '断魂斩', '雷霆紫衣',
    '铁壁金刚', '血煞狂龙', '苍穹法尊', '清虚道人', '霸刀无情', '赤炎老怪', '太虚真人', '镇岳战神',
    '冰心法圣', '幽冥道仙', '破军铁骑', '紫电狂魔', '凌云剑圣', '烈日炎君', '玄冥老道', '重甲先锋',
    '怒斩苍生', '寒霜术士', '鹤鸣道长', '铁血孤狼', '焚城大法', '不动明王',
  ],
  guild_kings: [
    '霸王别姬', '风云法神', '逍遥天尊', '裁决天下', '冰霜女皇', '毒手药王', '血饮狂魔', '孤影剑客',
    '王者无双', '雷电法王', '混元道尊', '屠龙霸主', '烈焰红唇', '青莲居士', '皇朝战将', '霜雪漫天',
    '天师下山', '狂暴之刃', '骨玉权杖', '白虎道仙', '君临天下', '炽天使法', '九叔驾到', '一刀烈火',
    '寒冰咆哮', '无极真君', '傲世狂战', '闪电风暴', '龙纹道圣', '破晓之锋',
  ],
  guild_wargod: [
    '无双战神', '九霄雷鸣', '太极道尊', '屠龙在手', '赤月幽兰', '神兽护法', '烈火焚城', '苍月浪子',
    '暗夜刺客', '幽灵法神', '蛊毒天尊', '鬼影狂刀', '流星火雨', '御兽真人', '奇袭先锋', '冰封千里',
    '赤血魔道', '追风剑圣', '天雷滚滚', '逍遥扇仙', '嗜血战狂', '紫霄法尊', '八卦道君', '绝影一击',
    '炼狱火神', '青囊药仙', '疾风斩月', '魅影冰法', '符箓大师', '战神之怒',
  ],
};

const FALLBACK_PREFIX = ['傲天', '狂风', '赤血', '龙啸', '寒月', '惊雷', '沧海', '玄冰', '霸世', '破军', '逐日', '焚天', '飞雪', '问鼎', '凌霄'];
const FALLBACK_SUFFIX = ['战神', '狂刀', '法圣', '天尊', '剑客', '道长', '修罗', '炎君', '霸主', '行者', '老妖', '散人', '之魂', '一刀', '雷帝'];

export function getRosterMemberName(guild: GuildData, index: number): string {
  if (index === 0) return guild.leaderName;
  const preset = GUILD_ROSTER_NAMES[guild.id];
  if (preset && index < preset.length) return preset[index];
  const m = guild.members.find((x, i) => !x.isPlayer && i === index);
  if (m) return m.name;
  const p = FALLBACK_PREFIX[(index * 7 + guild.name.charCodeAt(0)) % FALLBACK_PREFIX.length];
  const s = FALLBACK_SUFFIX[(index * 5 + 3) % FALLBACK_SUFFIX.length];
  return `${guild.bannerText}${p}${s}`.slice(0, 6);
}
