import {
  EquipPromptCandidate,
  EquipSlot,
  EquipStatDelta,
  ItemInstance,
  ItemStats,
  MapConfig,
  OnboardingState,
  PlayerClass,
  PlayerSaveData,
  QuestHintInfo,
} from '../types';
import { isEquipmentCategory, ITEMS } from '../config/items';
import { QUESTS } from '../config/quests';
import { getEquippedWeight, getMaxEquipWeight } from './equipmentEval';

export function createDefaultOnboarding(completed = false): OnboardingState {
  return {
    step: completed ? 'done' : 'move',
    completed,
    skipped: completed,
    trackerCollapsed: false,
    dismissedEquipUids: [],
  };
}

export function reconcileOnboardingState(player: PlayerSaveData): OnboardingState {
  if (!player.onboarding) {
    const isExistingSave =
      player.level > 1 ||
      player.kills > 0 ||
      player.quests.some((q) => q.claimed || q.completed || q.count > 0);
    player.onboarding = createDefaultOnboarding(isExistingSave);
  }
  const ob = player.onboarding;
  if (!Array.isArray(ob.dismissedEquipUids)) ob.dismissedEquipUids = [];

  if (ob.completed || ob.skipped) {
    ob.step = 'done';
    ob.completed = true;
    return ob;
  }

  const q01 = player.quests.find((q) => q.questId === 'q_01_village');
  const q02 = player.quests.find((q) => q.questId === 'q_02_cats');
  const hasLaterQuest = player.quests.some(
    (q) => q.questId !== 'q_01_village' && q.questId !== 'q_02_cats'
  );

  if (hasLaterQuest || (q02 && (q02.count > 0 || q02.completed || q02.claimed))) {
    ob.step = 'done';
    ob.completed = true;
    return ob;
  }

  if (q01?.claimed) {
    const equippedWeaponId = player.equipment.weapon?.configId;
    const hasBronzeInBag = player.inventory.some(
      (it) => it && it.configId === 'wp_bronze_sword' && !ob.dismissedEquipUids.includes(it.uid)
    );
    const hasUpgradedWeapon = Boolean(equippedWeaponId && equippedWeaponId !== 'wp_wood_sword');
    if (hasUpgradedWeapon || !hasBronzeInBag) {
      ob.step = 'rakecat';
    } else {
      ob.step = 'equip';
    }
    return ob;
  }

  if (q01?.completed) {
    ob.step = 'claim';
    return ob;
  }

  if ((q01?.count ?? 0) > 0 && ob.step === 'move') {
    ob.step = 'attack';
  }

  return ob;
}

interface FlatStats {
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
}

export function getEffectiveEquipStats(inst: ItemInstance | null): FlatStats {
  const out: FlatStats = {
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
  };
  if (!inst) return out;
  const cfg = ITEMS[inst.configId];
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
  };
  add(cfg?.stats);
  add(inst.bonus);
  out.luck += inst.luck ?? 0;
  return out;
}

export function scoreEquipStatsForClass(st: FlatStats, cls: PlayerClass): number {
  const dcAvg = (st.dcMin + st.dcMax) * 0.5;
  const mcAvg = (st.mcMin + st.mcMax) * 0.5;
  const scAvg = (st.scMin + st.scMax) * 0.5;
  const acAvg = (st.acMin + st.acMax) * 0.5;
  const macAvg = (st.macMin + st.macMax) * 0.5;

  const offense =
    cls === 'warrior'
      ? dcAvg * 2.6 + mcAvg * 0.1 + scAvg * 0.1
      : cls === 'mage'
      ? mcAvg * 2.8 + dcAvg * 0.45 + scAvg * 0.1
      : scAvg * 2.8 + dcAvg * 0.55 + mcAvg * 0.15;

  return (
    offense +
    acAvg * 1.4 +
    macAvg * 1.2 +
    st.accuracy * 1.35 +
    st.agility * 1.15 +
    st.luck * 3.2 +
    st.hpBonus * 0.12 +
    st.mpBonus * 0.06
  );
}

function buildDeltas(cand: FlatStats, curr: FlatStats): EquipStatDelta[] {
  const deltas: EquipStatDelta[] = [];
  const pushPair = (
    label: string,
    cMin: number,
    cMax: number,
    oMin: number,
    oMax: number
  ) => {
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
  pushSingle('准确', cand.accuracy, curr.accuracy);
  pushSingle('敏捷', cand.agility, curr.agility);
  pushSingle('幸运', cand.luck, curr.luck);
  pushSingle('生命', cand.hpBonus, curr.hpBonus);
  pushSingle('魔法值', cand.mpBonus, curr.mpBonus);
  return deltas;
}

export function evaluateEquipUpgrade(
  player: PlayerSaveData,
  inst: ItemInstance
): EquipPromptCandidate | null {
  const cfg = ITEMS[inst.configId];
  if (!cfg || !isEquipmentCategory(cfg.category)) return null;
  if (cfg.reqClass && cfg.reqClass !== player.playerClass) return null;
  if (cfg.reqGender && cfg.reqGender !== player.gender) return null;
  if (player.level < cfg.reqLevel) return null;
  if (player.onboarding?.dismissedEquipUids?.includes(inst.uid)) return null;

  let candidateSlots: EquipSlot[] = [];
  if (cfg.category === 'weapon') candidateSlots = ['weapon'];
  else if (cfg.category === 'armor') candidateSlots = ['armor'];
  else if (cfg.category === 'helmet') candidateSlots = ['helmet'];
  else if (cfg.category === 'necklace') candidateSlots = ['necklace'];
  else if (cfg.category === 'bracelet') candidateSlots = ['braceletL', 'braceletR'];
  else if (cfg.category === 'ring') candidateSlots = ['ringL', 'ringR'];

  const candStats = getEffectiveEquipStats(inst);
  const candScore = scoreEquipStatsForClass(candStats, player.playerClass);
  const curEquippedWeight = getEquippedWeight(player);
  const maxEquipWeight = getMaxEquipWeight(player);
  // Empty slots accept any usable gear with non-negative utility
  let bestSlot: EquipSlot | null = null;
  let bestGain = -Infinity;
  let bestCurrent: ItemInstance | null = null;

  for (const slot of candidateSlots) {
    const curr = player.equipment[slot] ?? null;
    const currWeight = curr ? (ITEMS[curr.configId]?.weight ?? 0) : 0;
    if (curEquippedWeight - currWeight + cfg.weight > maxEquipWeight) {
      continue;
    }
    if (!curr) {
      const gain = Math.max(0.5, candScore);
      if (gain > bestGain) {
        bestGain = gain;
        bestSlot = slot;
        bestCurrent = null;
      }
    } else {
      const currScore = scoreEquipStatsForClass(getEffectiveEquipStats(curr), player.playerClass);
      const gain = candScore - currScore;
      if (gain > bestGain) {
        bestGain = gain;
        bestSlot = slot;
        bestCurrent = curr;
      }
    }
  }

  if (!bestSlot || bestGain <= 0.05) return null;
  const currStats = getEffectiveEquipStats(bestCurrent);
  const deltas = buildDeltas(candStats, currStats);
  if (deltas.length === 0 && bestCurrent !== null) return null;

  return {
    item: inst,
    slot: bestSlot,
    currentItem: bestCurrent,
    deltas,
    scoreGain: Number(bestGain.toFixed(2)),
  };
}

export function findBestEquipPrompt(
  player: PlayerSaveData,
  preferredUid?: string | null
): EquipPromptCandidate | null {
  if (preferredUid) {
    const pref = player.inventory.find((it) => it && it.uid === preferredUid);
    if (pref) {
      const evalPref = evaluateEquipUpgrade(player, pref);
      if (evalPref) return evalPref;
    }
  }

  let best: EquipPromptCandidate | null = null;
  for (const it of player.inventory) {
    if (!it) continue;
    const ev = evaluateEquipUpgrade(player, it);
    if (!ev) continue;
    // Slightly prefer bronze sword during onboarding equip step if tied
    const bronzeBoost =
      player.onboarding?.step === 'equip' && it.configId === 'wp_bronze_sword' ? 10 : 0;
    const bestBoost =
      best && player.onboarding?.step === 'equip' && best.item.configId === 'wp_bronze_sword'
        ? 10
        : 0;
    if (!best || ev.scoreGain + bronzeBoost > best.scoreGain + bestBoost) {
      best = ev;
    }
  }
  return best;
}

export function resolveQuestHint(
  player: PlayerSaveData,
  mapCfg: MapConfig,
  liveMonsterPos?: { monsterId: string; x: number; y: number } | null
): QuestHintInfo | null {
  const activeProg = player.quests.find((q) => !q.claimed);
  if (!activeProg) return null;
  const cfg = QUESTS.find((q) => q.id === activeProg.questId);
  if (!cfg) return null;

  if (activeProg.completed && !activeProg.claimed) {
    // Turn-in NPC hint for q_01_village (or any veteran in current map)
    if (cfg.id === 'q_01_village') {
      const vet = mapCfg.npcs.find((n) => n.role === 'veteran');
      if (vet) {
        return {
          questId: cfg.id,
          mapId: mapCfg.id,
          targetKind: 'npc',
          targetId: vet.id,
          label: `${vet.name}（交付领奖）`,
          x: vet.x,
          y: vet.y,
          readyToClaim: true,
        };
      }
    }
    return null;
  }

  if (cfg.targetType === 'kill') {
    const spawn = mapCfg.spawns.find((s) => s.monsterId === cfg.targetId);
    if (spawn) {
      const tx =
        liveMonsterPos && liveMonsterPos.monsterId === cfg.targetId ? liveMonsterPos.x : spawn.x;
      const ty =
        liveMonsterPos && liveMonsterPos.monsterId === cfg.targetId ? liveMonsterPos.y : spawn.y;
      return {
        questId: cfg.id,
        mapId: mapCfg.id,
        targetKind: 'monster',
        targetId: cfg.targetId,
        label: cfg.targetName,
        x: tx,
        y: ty,
        readyToClaim: false,
      };
    }
    return null;
  }

  if (cfg.targetType === 'visit') {
    const portal = mapCfg.portals.find((p) => p.targetMapId === cfg.targetId);
    if (portal) {
      return {
        questId: cfg.id,
        mapId: mapCfg.id,
        targetKind: 'portal',
        targetId: portal.id,
        label: portal.label,
        x: portal.x,
        y: portal.y,
        readyToClaim: false,
      };
    }
  }

  return null;
}
