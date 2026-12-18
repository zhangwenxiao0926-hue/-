import React, { useLayoutEffect, useRef, useState } from 'react';
import { ComputedStats, EquipSlot, ItemInstance, PlayerClass, PlayerSaveData } from '../game/types';
import {
  getDisplayItemName,
  getExtremePoints,
  getExtremeTierMeta,
  isEquipmentCategory,
  ITEMS,
  RARITY_COLORS,
  RARITY_LABELS,
} from '../game/config/items';
import { CLASS_NAMES } from '../game/config/quests';
import { getItemIconUrl } from '../game/systems/textures';
import {
  compareEquipItems,
  EQUIP_SLOT_LABELS,
  evaluateEquipRestrictions,
  getEquipCandidateSlots,
  getFullEquipStats,
  ItemValuationInfo,
} from '../game/systems/equipmentEval';
import { Lock } from 'lucide-react';

export interface ItemPriceHint {
  label: string;
  value: number;
  unitPrice?: number;
  count?: number;
}

interface ItemTooltipProps {
  item: ItemInstance | null;
  configId?: string;
  x: number;
  y: number;
  player?: PlayerSaveData;
  stats?: ComputedStats;
  playerLevel: number;
  playerClass: PlayerClass;
  hoveredEquipSlot?: EquipSlot;
  priceHint?: ItemPriceHint;
  fairPrice?: number;
  valuation?: ItemValuationInfo | null;
}

function summarizeEquipStatLines(inst: ItemInstance | null, configId?: string): string[] {
  const st = getFullEquipStats(inst, configId);
  const lines: string[] = [];
  if (st.dcMin || st.dcMax) lines.push(`攻 ${st.dcMin}-${st.dcMax}`);
  if (st.mcMin || st.mcMax) lines.push(`魔 ${st.mcMin}-${st.mcMax}`);
  if (st.scMin || st.scMax) lines.push(`道 ${st.scMin}-${st.scMax}`);
  if (st.acMin || st.acMax) lines.push(`防 ${st.acMin}-${st.acMax}`);
  if (st.macMin || st.macMax) lines.push(`魔御 ${st.macMin}-${st.macMax}`);
  if (st.hpBonus) lines.push(`生命 +${st.hpBonus}`);
  if (st.mpBonus) lines.push(`魔法 +${st.mpBonus}`);
  if (st.accuracy) lines.push(`准确 +${st.accuracy}`);
  if (st.agility) lines.push(`敏捷 +${st.agility}`);
  if (st.luck) lines.push(`幸运 +${st.luck}`);
  if (st.attackSpeed) lines.push(`攻速 +${st.attackSpeed}`);
  return lines;
}

export const ItemTooltip: React.FC<ItemTooltipProps> = ({
  item,
  configId,
  x,
  y,
  player,
  stats,
  playerLevel,
  playerClass,
  hoveredEquipSlot,
  priceHint,
  fairPrice,
  valuation,
}) => {
  const tipRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>(() => ({
    left: Math.max(8, Math.min(window.innerWidth - 320, x + 16)),
    top: Math.max(8, Math.min(window.innerHeight - 360, y + 14)),
  }));

  const cid = item?.configId || configId;
  const cfg = cid ? ITEMS[cid] : undefined;

  const isEq = Boolean(cfg && isEquipmentCategory(cfg.category));
  const candidateSlots = cfg && isEq ? getEquipCandidateSlots(cfg.category) : [];
  const showCompare = Boolean(isEq && player && !hoveredEquipSlot && candidateSlots.length > 0);

  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 10;
    let nextLeft = x + 16;
    if (nextLeft + rect.width > window.innerWidth - pad) {
      nextLeft = Math.max(pad, x - rect.width - 14);
    }
    nextLeft = Math.max(pad, Math.min(window.innerWidth - rect.width - pad, nextLeft));

    let nextTop = y + 14;
    if (nextTop + rect.height > window.innerHeight - pad) {
      nextTop = Math.max(pad, y - rect.height - 12);
    }
    nextTop = Math.max(pad, Math.min(window.innerHeight - rect.height - pad, nextTop));
    setPos({ left: nextLeft, top: nextTop });
  }, [x, y, cid, item, priceHint?.value, fairPrice, showCompare, hoveredEquipSlot]);

  if (!cid || !cfg) return null;

  const extremePts = getExtremePoints(item);
  const exMeta = getExtremeTierMeta(extremePts);
  const titleColor = extremePts > 0 ? exMeta.color : RARITY_COLORS[cfg.rarity];
  const st = cfg.stats || {};
  const bn = item?.bonus || {};

  const renderRange = (label: string, min?: number, max?: number, bonusMin?: number, bonusMax?: number) => {
    const tMin = (min ?? 0) + (bonusMin ?? 0);
    const tMax = (max ?? 0) + (bonusMax ?? 0);
    if (tMin === 0 && tMax === 0) return null;
    const hasBonus = (bonusMin ?? 0) > 0 || (bonusMax ?? 0) > 0;
    const bText =
      (bonusMin ?? 0) > 0 && (bonusMax ?? 0) > 0
        ? `+${bonusMin}/+${bonusMax}`
        : `+${(bonusMax ?? 0) || (bonusMin ?? 0)}`;
    return (
      <div className="flex items-center justify-between text-xs font-mono-num">
        <span className="text-[#c6b598]">{label}</span>
        <span className="text-[#f5ebd6]">
          {tMin}-{tMax}
          {hasBonus && (
            <span className="ml-1" style={{ color: extremePts >= 4 ? exMeta.color : '#56e088' }}>
              ({bText})
            </span>
          )}
        </span>
      </div>
    );
  };

  const totalHp = (st.hpBonus ?? 0) + (bn.hpBonus ?? 0);
  const totalMp = (st.mpBonus ?? 0) + (bn.mpBonus ?? 0);
  const totalAcc = (st.accuracy ?? 0) + (bn.accuracy ?? 0);
  const totalAgi = (st.agility ?? 0) + (bn.agility ?? 0);
  const totalAtkSpd = (st.attackSpeed ?? 0) + (bn.attackSpeed ?? 0);
  const totalLuck = item?.luck ?? st.luck ?? 0;
  const bonusLuck = Math.max(0, totalLuck - (st.luck ?? 0));

  const equipCheck =
    isEq && player && stats ? evaluateEquipRestrictions(player, stats, item || cid) : null;
  const shownFair = valuation?.fairPrice ?? fairPrice ?? 0;

  return (
    <div
      ref={tipRef}
      data-testid="item-tooltip"
      className="fixed z-[9999] pointer-events-none flex flex-col sm:flex-row items-stretch gap-2 max-w-[calc(100vw-20px)] max-h-[calc(100vh-20px)]"
      style={{ left: pos.left, top: pos.top }}
    >
      {/* Left: Primary Hovered Item Card */}
      <div
        className="w-[min(282px,calc(100vw-20px))] bg-[#120e0a]/97 border-2 shadow-[0_8px_28px_rgba(0,0,0,0.92)] p-3 overflow-y-auto"
        style={{ borderColor: extremePts >= 4 ? exMeta.color : '#876940' }}
      >
        <div className="flex items-center gap-2.5 border-b border-[#3f3120] pb-2 mb-2">
          <div
            className="w-9 h-9 mir-slot flex items-center justify-center shrink-0 relative"
            style={extremePts >= 1 ? { borderColor: exMeta.color } : undefined}
          >
            <img
              src={getItemIconUrl(cfg.iconKey, cfg.iconColor)}
              alt={cfg.name}
              className="w-7 h-7"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="font-display font-bold text-sm truncate" style={{ color: titleColor }}>
                {item ? getDisplayItemName(item) : cfg.name}
              </div>
              {item && item.count > 1 && (
                <span className="text-[11px] font-mono-num text-[#ffd43b] shrink-0">×{item.count}</span>
              )}
            </div>
            <div className="text-[0.74rem] text-[#b8a689] truncate">
              {RARITY_LABELS[cfg.rarity]}
              {extremePts > 0 && (
                <span className="font-mono-num font-bold ml-1" style={{ color: exMeta.color }}>
                  · {exMeta.label}
                </span>
              )}
              {cfg.setName ? ` · ${cfg.setName}` : ''}
            </div>
            {item?.locked && (
              <div className="mt-0.5 flex items-center gap-1 text-[10px] font-bold text-[#ffd43b]">
                <Lock className="w-2.5 h-2.5 shrink-0" />
                <span>已锁定（不可出售/丢弃/上架）</span>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-0.5 mb-2">
          <div className="flex justify-between text-xs font-mono-num text-[#b8a689]">
            <span>重量 {cfg.weight}{item && item.count > 1 ? ` (总重 ${cfg.weight * Math.min(item.count, 10)})` : ''}</span>
            {isEq && (
              <span className={item && item.dura <= 0 ? 'text-[#ff5c5c]' : ''}>
                持久 {Math.ceil((item?.dura ?? cfg.maxDura) / 1000)}/{Math.ceil((item?.maxDura ?? cfg.maxDura) / 1000)}
              </span>
            )}
          </div>

          {renderRange('攻击', st.dcMin, st.dcMax, bn.dcMin, bn.dcMax)}
          {renderRange('魔法', st.mcMin, st.mcMax, bn.mcMin, bn.mcMax)}
          {renderRange('道术', st.scMin, st.scMax, bn.scMin, bn.scMax)}
          {renderRange('防御', st.acMin, st.acMax, bn.acMin, bn.acMax)}
          {renderRange('魔御', st.macMin, st.macMax, bn.macMin, bn.macMax)}

          {totalHp > 0 && (
            <div className="flex justify-between text-xs font-mono-num text-[#7ce8a8]">
              <span>生命上限</span>
              <span>
                +{totalHp}
                {(bn.hpBonus ?? 0) > 0 && <span className="text-[#56e088] ml-1">(+{bn.hpBonus})</span>}
              </span>
            </div>
          )}
          {totalMp > 0 && (
            <div className="flex justify-between text-xs font-mono-num text-[#7ec8ff]">
              <span>魔法上限</span>
              <span>
                +{totalMp}
                {(bn.mpBonus ?? 0) > 0 && <span className="text-[#56e088] ml-1">(+{bn.mpBonus})</span>}
              </span>
            </div>
          )}
          {totalAcc > 0 && (
            <div className="flex justify-between text-xs font-mono-num text-[#e0cb9f]">
              <span>准确</span>
              <span>
                +{totalAcc}
                {(bn.accuracy ?? 0) > 0 && <span className="text-[#56e088] ml-1">(+{bn.accuracy})</span>}
              </span>
            </div>
          )}
          {totalAgi > 0 && (
            <div className="flex justify-between text-xs font-mono-num text-[#e0cb9f]">
              <span>敏捷</span>
              <span>
                +{totalAgi}
                {(bn.agility ?? 0) > 0 && <span className="text-[#56e088] ml-1">(+{bn.agility})</span>}
              </span>
            </div>
          )}
          {totalAtkSpd > 0 && (
            <div className="flex justify-between text-xs font-mono-num text-[#ffae42]">
              <span>攻击速度</span>
              <span>
                +{totalAtkSpd}
                {(bn.attackSpeed ?? 0) > 0 && <span className="text-[#56e088] ml-1">(+{bn.attackSpeed})</span>}
              </span>
            </div>
          )}
          {totalLuck > 0 && (
            <div className="flex justify-between text-xs font-mono-num text-[#ffd43b]">
              <span>幸运</span>
              <span>
                +{totalLuck}
                {bonusLuck > 0 && <span className="text-[#56e088] ml-1">(+{bonusLuck})</span>}
              </span>
            </div>
          )}
        </div>

        {/* Requirements & Specific Failure Reasons */}
        <div className="border-t border-[#3b2d1d] pt-1.5 mb-1.5 space-y-0.5 text-[0.74rem]">
          <div className={playerLevel < cfg.reqLevel ? 'text-[#ff7070]' : 'text-[#b8a689]'}>
            需要等级：{cfg.reqLevel} 级 {playerLevel < cfg.reqLevel ? `(差 ${cfg.reqLevel - playerLevel} 级)` : ''}
          </div>
          {cfg.reqClass && (
            <div className={playerClass !== cfg.reqClass ? 'text-[#ff7070]' : 'text-[#b8a689]'}>
              职业限制：{CLASS_NAMES[cfg.reqClass]}
            </div>
          )}
          {cfg.reqGender && player && (
            <div className={player.gender !== cfg.reqGender ? 'text-[#ff7070]' : 'text-[#b8a689]'}>
              性别限制：{cfg.reqGender === 'male' ? '男性' : '女性'}
            </div>
          )}
          {equipCheck && (
            <div className={!equipCheck.weightOk || !equipCheck.totalWeightOk ? 'text-[#ff7070]' : 'text-[#b8a689]'}>
              穿戴腕力：更换后 {equipCheck.nextEquippedWeight}/{equipCheck.maxEquipWeight}
              {equipCheck.deltaWeight !== 0 && (
                <span className="ml-1 font-mono-num">
                  ({equipCheck.deltaWeight > 0 ? `+${equipCheck.deltaWeight}` : equipCheck.deltaWeight})
                </span>
              )}
            </div>
          )}
          {equipCheck && !equipCheck.canEquip && !hoveredEquipSlot && (
            <div className="mt-1 px-2 py-1 bg-[#291212] border border-[#8c3232] text-[#fca5a5] text-[11px] leading-snug">
              无法穿戴：{equipCheck.reasons.join('；')}
            </div>
          )}
        </div>

        <p className="text-[0.74rem] leading-snug text-[#d4c5a9]">{cfg.description}</p>

        {/* Price & Transparent Valuation Basis */}
        {(priceHint || shownFair > 0 || valuation) && (
          <div className="mt-2 pt-1.5 border-t border-[#3b2d1d] space-y-1 text-[0.73rem] font-mono-num">
            {priceHint && (
              <>
                <div className="flex justify-between text-[#ffd43b]">
                  <span>{priceHint.label}</span>
                  <span>{priceHint.value.toLocaleString()} 金币</span>
                </div>
                {priceHint.count && priceHint.count > 1 && priceHint.unitPrice && (
                  <div className="flex justify-between text-[#b8a689] text-[10px]">
                    <span>数量 ×{priceHint.count}</span>
                    <span>单价 {priceHint.unitPrice.toLocaleString()} 金/件</span>
                  </div>
                )}
              </>
            )}
            {valuation && (
              <div className="flex justify-between text-[#c9ae7a]">
                <span>商铺回收价</span>
                <span>{valuation.npcSellPrice.toLocaleString()} 金币</span>
              </div>
            )}
            {shownFair > 0 && (
              <div className="flex justify-between text-[#e6cfa0]">
                <span>{valuation?.hasSufficientSamples ? '参考估值' : '参考估值(公式)'}</span>
                <span>{shownFair.toLocaleString()} 金币</span>
              </div>
            )}
            {valuation && (
              <div className="font-sans text-[10px] leading-snug pt-0.5 space-y-0.5 text-[#9c8c72]">
                <div>{valuation.basisLine}</div>
                <div className={valuation.hasSufficientSamples ? 'text-[#7ce8a8]' : 'text-[#f2c14e]'}>
                  {valuation.sampleLine}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Side-by-Side Current Equipment Comparison */}
      {showCompare && player && (
        <div
          data-testid="tooltip-compare"
          className="w-[min(256px,calc(100vw-20px))] bg-[#100c09]/97 border-2 border-[#6e5635] shadow-[0_8px_28px_rgba(0,0,0,0.92)] p-3 flex flex-col gap-2.5 overflow-y-auto"
        >
          <div className="text-[11px] font-display font-bold text-[#f2d694] border-b border-[#3a2d1d] pb-1">
            当前部位对比 · {candidateSlots.length > 1 ? '左右双槽对照' : EQUIP_SLOT_LABELS[candidateSlots[0]]}
          </div>

          {candidateSlots.map((slot) => {
            const cur = player.equipment[slot] ?? null;
            const curCfg = cur ? ITEMS[cur.configId] : null;
            const curPts = getExtremePoints(cur);
            const curEx = getExtremeTierMeta(curPts);
            const curColor = curCfg ? (curPts > 0 ? curEx.color : RARITY_COLORS[curCfg.rarity]) : '#9c8c72';
            const curLines = cur ? summarizeEquipStatLines(cur) : [];
            const deltas = compareEquipItems(item, cid, cur);

            return (
              <div
                key={slot}
                className="bg-[#16110c] border border-[#36291b] p-2 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1 text-[10px] text-[#b8a586]">
                  <span>{EQUIP_SLOT_LABELS[slot]}</span>
                  {cur?.locked && <span className="text-[#ffd43b]">已锁定</span>}
                </div>

                {cur && curCfg ? (
                  <>
                    <div className="text-xs font-bold truncate" style={{ color: curColor }}>
                      {getDisplayItemName(cur)}
                    </div>
                    {curLines.length > 0 && (
                      <div className="text-[10px] font-mono-num text-[#bfb094] leading-relaxed">
                        {curLines.join(' · ')}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-[11px] text-[#7ce8a8]">当前空槽位 · 穿戴可获得全额属性</div>
                )}

                <div className="pt-1 border-t border-[#2b2015] space-y-0.5">
                  <div className="text-[10px] text-[#9c8c72]">穿戴变化：</div>
                  {deltas.length === 0 ? (
                    <div className="text-[10px] font-mono-num text-[#9c8c72]">属性与当前装备一致</div>
                  ) : (
                    <div className="grid grid-cols-1 gap-0.5">
                      {deltas.map((d) => {
                        const avgDelta = d.deltaMax !== undefined ? d.deltaMin + d.deltaMax : d.deltaMin;
                        const isPos = avgDelta > 0;
                        const isNeg = avgDelta < 0;
                        return (
                          <div
                            key={d.label}
                            className="flex items-center justify-between text-[11px] font-mono-num"
                          >
                            <span className="text-[#c6b598]">{d.label}</span>
                            <span
                              className={
                                isPos
                                  ? 'text-[#56e088] font-bold'
                                  : isNeg
                                  ? 'text-[#ff7676] font-bold'
                                  : 'text-[#e6cfa0]'
                              }
                            >
                              {d.valueText}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {candidateSlots.length > 1 && (
            <div className="text-[10px] text-[#a8967a] leading-snug">
              提示：双戒指/双手镯穿戴时可自主选择替换左槽或右槽，避免误替换。
            </div>
          )}
        </div>
      )}
    </div>
  );
};
