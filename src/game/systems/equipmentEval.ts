import {
  ComputedStats,
  EquipSlot,
  EquipStatDelta,
  ItemCategory,
  ItemConfig,
  ItemInstance,
  ItemStats,
  PlayerSaveData,
  WorldEconomySnapshot,
} from '../types';
import {
  getDisplayItemName,
  getExtremePoints,
  getExtremeTierMeta,
  getItemSellPrice,
  isEquipmentCategory,
  ITEMS,
  RARITY_LABELS,
} from '../config/items';
import { computeFairMarketPrice } from '../config/balance';
import { CLASS_NAMES, getBaseStatsForLevel } from '../config/quests';

export interface FullEquipStats {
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
  hpBonus: number;
  mpBonus: number;
  accuracy: number;
  agility: number;
  luck: number;
  attackSpeed: number;
}

export interface EquipRestrictionResult {
  isEquipment: boolean;
  canEquip: boolean;
  reasons: string[];
  classOk: boolean;
  levelOk: boolean;
  genderOk: boolean;
  weightOk: boolean;
  totalWeightOk: boolean;
  candidateSlots: EquipSlot[];
  isDualSlot: boolean;
  hasBothDualOccupied: boolean;
  nextEquippedWeight: number;
  maxEquipWeight: number;
  deltaWeight: number;
}

export interface ItemValuationInfo {
  fairPrice: number;
  unitFairPrice: number;
  npcSellPrice: number;
  multiplier: number;
  sampleCount: number;
  executedAvgUnitPrice: number | null;
  hasSufficientSamples: boolean;
  supplyCount: number;
  basisLine: string;
  sampleLine: string;
  shortTag: string;
}

export interface HighValueTradeInfo {
  isHighValue: boolean;
  displayName: string;
  rarityLabel: string;
  extremeLabel: string;
  extremePts: number;
  bonusLines: string[];
  npcSellPrice: number;
  fairPrice: number;
  sampleLine: string;
  specialNote?: string;
}

export const EQUIP_SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: '武器',
  armor: '衣服',
  helmet: '头盔',
  necklace: '项链',
  braceletL: '左手镯',
  braceletR: '右手镯',
  ringL: '左戒指',
  ringR: '右戒指',
};

export function getEquipCandidateSlots(category: ItemCategory): EquipSlot[] {
  if (category === 'weapon') return ['weapon'];
  if (category === 'armor') return ['armor'];
  if (category === 'helmet') return ['helmet'];
  if (category === 'necklace') return ['necklace'];
  if (category === 'bracelet') return ['braceletL', 'braceletR'];
  if (category === 'ring') return ['ringL', 'ringR'];
  return [];
}

export function getEquippedWeight(player: PlayerSaveData): number {
  let total = 0;
  for (const eq of Object.values(player.equipment)) {
    if (!eq) continue;
    const cfg = ITEMS[eq.configId];
    if (cfg) total += cfg.weight;
  }
  return total;
}

export function getMaxEquipWeight(player: PlayerSaveData): number {
  return getBaseStatsForLevel(player.playerClass, player.level).maxWeight;
}

export function evaluateEquipRestrictions(
  player: PlayerSaveData,
  stats: Pick<ComputedStats, 'currentWeight' | 'maxWeight'> & { equippedWeight?: number; maxEquipWeight?: number },
  itemOrConfigId: ItemInstance | string | null,
  targetSlot?: EquipSlot
): EquipRestrictionResult {
  const cid = typeof itemOrConfigId === 'string' ? itemOrConfigId : itemOrConfigId?.configId;
  const cfg = cid ? ITEMS[cid] : undefined;
  const maxEquipWeight = stats.maxEquipWeight ?? getMaxEquipWeight(player);
  const currentEquippedWeight = stats.equippedWeight ?? getEquippedWeight(player);

  if (!cfg || !isEquipmentCategory(cfg.category)) {
    return {
      isEquipment: false,
      canEquip: false,
      reasons: [],
      classOk: true,
      levelOk: true,
      genderOk: true,
      weightOk: true,
      totalWeightOk: true,
      candidateSlots: [],
      isDualSlot: false,
      hasBothDualOccupied: false,
      nextEquippedWeight: currentEquippedWeight,
      maxEquipWeight,
      deltaWeight: 0,
    };
  }

  const candidateSlots = getEquipCandidateSlots(cfg.category);
  const isDualSlot = candidateSlots.length > 1;
  const hasBothDualOccupied = isDualSlot && Boolean(player.equipment[candidateSlots[0]]) && Boolean(player.equipment[candidateSlots[1]]);

  const classOk = !cfg.reqClass || cfg.reqClass === player.playerClass;
  const levelOk = player.level >= cfg.reqLevel;
  const genderOk = !cfg.reqGender || cfg.reqGender === player.gender;

  // Determine comparison reference slot(s) for weight replacement calculation
  let replacedWeight = 0;
  if (targetSlot && candidateSlots.includes(targetSlot)) {
    const prev = player.equipment[targetSlot];
    replacedWeight = prev ? (ITEMS[prev.configId]?.weight ?? 0) : 0;
  } else if (candidateSlots.length === 1) {
    const prev = player.equipment[candidateSlots[0]];
    replacedWeight = prev ? (ITEMS[prev.configId]?.weight ?? 0) : 0;
  } else if (candidateSlots.length === 2) {
    const l = player.equipment[candidateSlots[0]];
    const r = player.equipment[candidateSlots[1]];
    if (!l || !r) {
      replacedWeight = 0;
    } else {
      // Best-case weight replacement if either slot can be replaced
      const wL = ITEMS[l.configId]?.weight ?? 0;
      const wR = ITEMS[r.configId]?.weight ?? 0;
      replacedWeight = Math.max(wL, wR);
    }
  }

  const deltaWeight = cfg.weight - replacedWeight;
  const nextEquippedWeight = Math.max(0, currentEquippedWeight + deltaWeight);
  const weightOk = nextEquippedWeight <= maxEquipWeight;
  const totalWeightOk = stats.currentWeight <= stats.maxWeight;

  const reasons: string[] = [];
  if (!classOk && cfg.reqClass) {
    reasons.push(`职业不符（仅限${CLASS_NAMES[cfg.reqClass]}，当前为${CLASS_NAMES[player.playerClass]}）`);
  }
  if (!levelOk) {
    reasons.push(`等级不足（需要 ${cfg.reqLevel} 级，当前 ${player.level} 级）`);
  }
  if (!genderOk && cfg.reqGender) {
    reasons.push(`性别不符（仅限${cfg.reqGender === 'male' ? '男' : '女'}性）`);
  }
  if (!weightOk) {
    reasons.push(`穿戴负重不足（穿戴后 ${nextEquippedWeight} / 腕力上限 ${maxEquipWeight}）`);
  }
  if (!totalWeightOk) {
    reasons.push(`背包总负重超载（${stats.currentWeight} / ${stats.maxWeight}）`);
  }

  return {
    isEquipment: true,
    canEquip: classOk && levelOk && genderOk && weightOk && totalWeightOk,
    reasons,
    classOk,
    levelOk,
    genderOk,
    weightOk,
    totalWeightOk,
    candidateSlots,
    isDualSlot,
    hasBothDualOccupied,
    nextEquippedWeight,
    maxEquipWeight,
    deltaWeight,
  };
}

export function getFullEquipStats(inst: ItemInstance | null, configId?: string): FullEquipStats {
  const out: FullEquipStats = {
    dcMin: 0,
    dcMax: 0,
    mcMin: 0,
    mcMax: 0,
    scMin: 0,
    scMax: 0,
    acMin: 0,
    acMax: 0,
    macMin: 0,
    macMax: 0,
    hpBonus: 0,
    mpBonus: 0,
    accuracy: 0,
    agility: 0,
    luck: 0,
    attackSpeed: 0,
  };
  const cid = inst?.configId || configId;
  if (!cid) return out;
  const cfg = ITEMS[cid];
  const add = (st?: ItemStats) => {
    if (!st) return;
    out.dcMin += st.dcMin ?? 0;
    out.dcMax += st.dcMax ?? 0;
    out.mcMin += st.mcMin ?? 0;
    out.mcMax += st.mcMax ?? 0;
    out.scMin += st.scMin ?? 0;
    out.scMax += st.scMax ?? 0;
    out.acMin += st.acMin ?? 0;
    out.acMax += st.acMax ?? 0;
    out.macMin += st.macMin ?? 0;
    out.macMax += st.macMax ?? 0;
    out.hpBonus += st.hpBonus ?? 0;
    out.mpBonus += st.mpBonus ?? 0;
    out.accuracy += st.accuracy ?? 0;
    out.agility += st.agility ?? 0;
    out.luck += st.luck ?? 0;
    out.attackSpeed += st.attackSpeed ?? 0;
  };
  add(cfg?.stats);
  add(inst?.bonus);
  // Instance luck reflects blessing/curse total over base stats.luck when created by createItemInstance
  if (inst) {
    out.luck = Math.max(out.luck, inst.luck ?? 0);
  }
  return out;
}

export function compareEquipStats(cand: FullEquipStats, curr: FullEquipStats): EquipStatDelta[] {
  const deltas: EquipStatDelta[] = [];
  const pushPair = (label: string, cMin: number, cMax: number, oMin: number, oMax: number) => {
    const dMin = cMin - oMin;
    const dMax = cMax - oMax;
    if (dMin === 0 && dMax === 0) return;
    const fmt = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
    deltas.push({
      label,
      deltaMin: dMin,
      deltaMax: dMax,
      valueText: dMin === dMax ? fmt(dMin) : `${fmt(dMin)}~${fmt(dMax)}`,
    });
  };
  const pushSingle = (label: string, cVal: number, oVal: number) => {
    const d = cVal - oVal;
    if (d === 0) return;
    deltas.push({
      label,
      deltaMin: d,
      valueText: d >= 0 ? `+${d}` : `${d}`,
    });
  };

  pushPair('攻击', cand.dcMin, cand.dcMax, curr.dcMin, curr.dcMax);
  pushPair('魔法', cand.mcMin, cand.mcMax, curr.mcMin, curr.mcMax);
  pushPair('道术', cand.scMin, cand.scMax, curr.scMin, curr.scMax);
  pushPair('防御', cand.acMin, cand.acMax, curr.acMin, curr.acMax);
  pushPair('魔御', cand.macMin, cand.macMax, curr.macMin, curr.macMax);
  pushSingle('生命', cand.hpBonus, curr.hpBonus);
  pushSingle('魔法值', cand.mpBonus, curr.mpBonus);
  pushSingle('准确', cand.accuracy, curr.accuracy);
  pushSingle('敏捷', cand.agility, curr.agility);
  pushSingle('幸运', cand.luck, curr.luck);
  pushSingle('攻速', cand.attackSpeed, curr.attackSpeed);
  return deltas;
}

export function compareEquipItems(
  candidateItem: ItemInstance | null,
  candidateConfigId: string | undefined,
  currentItem: ItemInstance | null
): EquipStatDelta[] {
  const cand = getFullEquipStats(candidateItem, candidateConfigId);
  const curr = getFullEquipStats(currentItem);
  return compareEquipStats(cand, curr);
}

export function getItemValuationInfo(
  economy: Pick<WorldEconomySnapshot, 'priceIndex' | 'tradeHistory' | 'marketListings' | 'playerStall'>,
  item: ItemInstance | null,
  configId?: string
): ItemValuationInfo | null {
  const cid = item?.configId || configId;
  if (!cid) return null;
  const cfg: ItemConfig | undefined = ITEMS[cid];
  if (!cfg) return null;

  const entry = economy.priceIndex[cid];
  const mult = entry?.multiplier ?? 1.0;
  const fairPrice = computeFairMarketPrice(cfg, item, mult);
  const count = Math.max(1, item?.count ?? 1);
  const unitFairPrice = Math.max(1, Math.round(fairPrice / count));
  const npcSellPrice = item
    ? getItemSellPrice(item)
    : Math.max(1, Math.floor(cfg.price * 0.38));

  const realTrades = economy.tradeHistory.filter(
    (tr) => tr.itemConfigId === cid && tr.kind !== 'npc_sell' && tr.kind !== 'npc_buy'
  );
  const sampleCount = realTrades.length;
  let executedAvgUnitPrice: number | null = null;
  if (sampleCount > 0) {
    const totalVal = realTrades.reduce((s, r) => s + r.totalPrice, 0);
    const totalCnt = realTrades.reduce((s, r) => s + Math.max(1, r.count), 0);
    executedAvgUnitPrice = Math.max(1, Math.round(totalVal / Math.max(1, totalCnt)));
  }

  const supplyCount =
    economy.marketListings.filter((l) => l.item.configId === cid).length +
    economy.playerStall.filter((l) => l.item.configId === cid).length;

  const hasSufficientSamples = sampleCount >= 3;
  const pts = getExtremePoints(item);
  const factorParts = [`稀有度(${RARITY_LABELS[cfg.rarity]})`, `行情×${mult.toFixed(2)}`];
  if (pts > 0) factorParts.push(`极品+${pts}`);
  if (item && cfg.maxDura > 100 && item.dura < item.maxDura) factorParts.push('耐久折损');

  const basisLine = `估值依据：基础价 × ${factorParts.join(' · ')}（在售 ${supplyCount} 件）`;
  const sampleLine =
    sampleCount === 0
      ? '成交样本：0 笔（样本不足 · 仅为公式参考估值，非已成交均价）'
      : sampleCount < 3
      ? `成交样本：仅 ${sampleCount} 笔（近均价 ${executedAvgUnitPrice?.toLocaleString()} 金/件 · 样本不足，以公式估值为准）`
      : `成交样本：近 ${sampleCount} 笔真实成交（均价 ${executedAvgUnitPrice?.toLocaleString()} 金/件）`;

  const shortTag =
    sampleCount === 0
      ? '无成交样本·公式估值'
      : sampleCount < 3
      ? `样本偏少(${sampleCount}笔)·参考估值`
      : `有${sampleCount}笔成交·参考价`;

  return {
    fairPrice,
    unitFairPrice,
    npcSellPrice,
    multiplier: mult,
    sampleCount,
    executedAvgUnitPrice,
    hasSufficientSamples,
    supplyCount,
    basisLine,
    sampleLine,
    shortTag,
  };
}

export function formatExtremeBonusLines(item: ItemInstance | null): string[] {
  if (!item?.bonus) return [];
  const b = item.bonus;
  const lines: string[] = [];
  if (b.dcMin) lines.push(`攻击下限 +${b.dcMin}`);
  if (b.dcMax) lines.push(`攻击上限 +${b.dcMax}`);
  if (b.mcMin) lines.push(`魔法下限 +${b.mcMin}`);
  if (b.mcMax) lines.push(`魔法上限 +${b.mcMax}`);
  if (b.scMin) lines.push(`道术下限 +${b.scMin}`);
  if (b.scMax) lines.push(`道术上限 +${b.scMax}`);
  if (b.acMin) lines.push(`防御下限 +${b.acMin}`);
  if (b.acMax) lines.push(`防御上限 +${b.acMax}`);
  if (b.macMin) lines.push(`魔御下限 +${b.macMin}`);
  if (b.macMax) lines.push(`魔御上限 +${b.macMax}`);
  if (b.hpBonus) lines.push(`生命上限 +${b.hpBonus}`);
  if (b.mpBonus) lines.push(`魔法上限 +${b.mpBonus}`);
  if (b.accuracy) lines.push(`准确 +${b.accuracy}`);
  if (b.agility) lines.push(`敏捷 +${b.agility}`);
  if (b.luck) lines.push(`幸运 +${b.luck}`);
  if (b.attackSpeed) lines.push(`攻击速度 +${b.attackSpeed}`);
  return lines;
}

export function getHighValueTradeInfo(
  item: ItemInstance,
  valuation: ItemValuationInfo | null
): HighValueTradeInfo {
  const cfg = ITEMS[item.configId];
  const pts = getExtremePoints(item);
  const exMeta = getExtremeTierMeta(pts);
  const npcSellPrice = getItemSellPrice(item);
  const fairPrice = valuation?.fairPrice ?? Math.max(npcSellPrice, cfg?.price ?? 0);
  const bonusLines = formatExtremeBonusLines(item);
  const rarity = cfg?.rarity ?? 'normal';
  const isRareTier = rarity === 'woma' || rarity === 'zuma' || rarity === 'chiyue' || rarity === 'legendary';
  const isSpecialRare = Boolean(cfg?.specialEffect || cfg?.isWomaHorn || cfg?.isBlessOil || cfg?.isRepairOil);

  const isHighValue =
    pts >= 1 ||
    Boolean(item.isExtreme) ||
    isRareTier ||
    isSpecialRare ||
    fairPrice >= 12000 ||
    npcSellPrice >= 4000;

  return {
    isHighValue,
    displayName: getDisplayItemName(item),
    rarityLabel: cfg ? RARITY_LABELS[cfg.rarity] : '未知',
    extremeLabel: pts > 0 ? exMeta.label : '',
    extremePts: pts,
    bonusLines,
    npcSellPrice,
    fairPrice,
    sampleLine: valuation?.sampleLine || '仅系统公式参考估值',
    specialNote: cfg?.specialEffect ? cfg.description : undefined,
  };
}
