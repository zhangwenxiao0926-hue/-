import React, { useEffect, useMemo, useState } from 'react';
import { ArmorVisual, EquipSlot, HudSnapshot, ItemInstance, WeaponVisual } from '../game/types';
import { getDisplayItemName, isEquipmentCategory, ITEMS, RARITY_COLORS } from '../game/config/items';
import { CLASS_NAMES } from '../game/config/quests';
import { getSkillsByClass } from '../game/config/skills';
import {
  getCharacterPreviewUrl,
  getItemIconUrl,
  HelmetVisual,
  preloadV2CharacterPreviewSheets,
} from '../game/systems/textures';
import {
  compareEquipItems,
  EQUIP_SLOT_LABELS,
  evaluateEquipRestrictions,
  getHighValueTradeInfo,
  HighValueTradeInfo,
} from '../game/systems/equipmentEval';
import { GameEngine } from '../game/engine/GameEngine';
import { X, ArrowUpDown, Trash2, ChevronLeft, ChevronRight, Coins, Lock, Unlock, AlertTriangle } from 'lucide-react';

export interface TooltipCallbacks {
  onHoverItem: (
    item: ItemInstance | null,
    e: React.MouseEvent,
    configId?: string,
    priceHint?: { label: string; value: number; unitPrice?: number; count?: number },
    hoveredEquipSlot?: EquipSlot
  ) => void;
  onLeaveItem: () => void;
}

const SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: '武器',
  armor: '衣服',
  helmet: '头盔',
  necklace: '项链',
  braceletL: '左手镯',
  braceletR: '右手镯',
  ringL: '左戒指',
  ringR: '右戒指',
};

const PORTRAITS = {
  warrior: '/src/assets/images/class_warrior_1796723714986.jpg',
  mage: '/src/assets/images/class_mage_1796723716679.jpg',
  taoist: '/src/assets/images/class_taoist_1796723715151.jpg',
};

function resolveHelmetVisual(configId?: string): HelmetVisual {
  if (!configId) return 'none';
  if (configId === 'hm_shengzhan' || configId === 'hm_fashen' || configId === 'hm_tianzun') return 'god';
  if (configId === 'hm_blackiron' || configId === 'hm_memory') return 'blackiron';
  if (configId === 'hm_skull') return 'skull';
  return 'bronze';
}

function getRarityGlow(rarity: string, isExtreme?: boolean): string | undefined {
  if (isExtreme) return 'inset 0 0 9px rgba(86, 224, 136, 0.28), inset 0 2px 5px rgba(0,0,0,0.92)';
  if (rarity === 'legendary') return 'inset 0 0 10px rgba(255, 169, 48, 0.32), inset 0 2px 5px rgba(0,0,0,0.92)';
  if (rarity === 'epic') return 'inset 0 0 9px rgba(196, 132, 252, 0.26), inset 0 2px 5px rgba(0,0,0,0.92)';
  if (rarity === 'rare') return 'inset 0 0 8px rgba(96, 165, 250, 0.24), inset 0 2px 5px rgba(0,0,0,0.92)';
  return undefined;
}

const DIR_LABELS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];

// ==================== 人物装备面板 (C) ====================
export const CharacterPanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
  tt: TooltipCallbacks;
}> = ({ snap, engine, onClose, tt }) => {
  const { player, stats } = snap;
  const gName = engine.getGuildName(player.guildId);
  const guild = engine.getGuild(player.guildId);
  const [previewDir, setPreviewDir] = useState(4); // default facing South toward viewer
  const [viewMode, setViewMode] = useState<'sprite' | 'portrait'>('sprite');
  const [v2SheetRev, setV2SheetRev] = useState(0);

  useEffect(() => {
    if (player.playerClass !== 'warrior') return;
    return preloadV2CharacterPreviewSheets(() => setV2SheetRev((v) => v + 1));
  }, [player.playerClass]);

  const armorCfg = player.equipment.armor ? ITEMS[player.equipment.armor.configId] : null;
  const weaponCfg = player.equipment.weapon ? ITEMS[player.equipment.weapon.configId] : null;
  const armorVis: ArmorVisual = armorCfg?.armorVisual || 'cloth';
  const weaponVis: WeaponVisual = weaponCfg?.weaponVisual || 'none';
  const helmetVis: HelmetVisual = resolveHelmetVisual(player.equipment.helmet?.configId);

  const spritePreviewUrl = useMemo(
    () =>
      getCharacterPreviewUrl(
        player.playerClass,
        player.gender,
        armorVis,
        weaponVis,
        helmetVis,
        guild?.color,
        previewDir
      ),
    [player.playerClass, player.gender, armorVis, weaponVis, helmetVis, guild?.color, previewDir, v2SheetRev]
  );

  const renderSlot = (slot: EquipSlot) => {
    const inst = player.equipment[slot];
    const cfg = inst ? ITEMS[inst.configId] : null;
    const duraRatio = inst && inst.maxDura > 0 ? Math.max(0, Math.min(1, inst.dura / inst.maxDura)) : 1;
    const showDura = Boolean(inst && inst.maxDura > 0 && duraRatio < 0.99);
    const borderColor = inst && cfg ? (inst.isExtreme ? '#56e088' : RARITY_COLORS[cfg.rarity]) : undefined;
    const boxShadow = inst && cfg ? getRarityGlow(cfg.rarity, inst.isExtreme) : undefined;

    return (
      <button
        type="button"
        onClick={() => inst && engine.unequipSlot(slot)}
        onContextMenu={(e) => {
          e.preventDefault();
          if (inst) engine.toggleEquipmentLock(slot);
        }}
        onMouseEnter={(e) => inst && tt.onHoverItem(inst, e, undefined, undefined, slot)}
        onMouseMove={(e) => inst && tt.onHoverItem(inst, e, undefined, undefined, slot)}
        onMouseLeave={tt.onLeaveItem}
        className="w-12 h-12 mir-slot relative flex flex-col items-center justify-center cursor-pointer overflow-hidden"
        style={{ borderColor, boxShadow }}
        title={inst ? `${getDisplayItemName(inst)}（左键卸下 · 右键${inst.locked ? '解锁' : '锁定'}）` : SLOT_LABELS[slot]}
      >
        {inst && cfg ? (
          <>
            <img
              src={getItemIconUrl(cfg.iconKey, cfg.iconColor)}
              alt={cfg.name}
              className="w-8 h-8 mir-pixelated"
            />
            {inst.locked && (
              <span
                className="absolute top-0.5 left-0.5 text-[#ffd43b] bg-black/70 p-[1px]"
                title="已锁定"
              >
                <Lock className="w-2.5 h-2.5" />
              </span>
            )}
            {inst.isExtreme && (
              <span className="absolute top-0 right-0.5 text-[9px] text-[#56e088] font-bold mir-text-shadow">极</span>
            )}
            {inst.luck > 0 && (
              <span className="absolute bottom-0.5 left-0.5 text-[9px] text-[#ffd43b] font-mono-num mir-text-shadow">
                +{inst.luck}
              </span>
            )}
            {showDura && (
              <div className="absolute inset-x-0.5 bottom-0.5 h-[2px] bg-black/80">
                <div
                  className="h-full"
                  style={{
                    width: `${duraRatio * 100}%`,
                    backgroundColor: duraRatio < 0.25 ? '#ef4444' : duraRatio < 0.55 ? '#f59e0b' : '#7ce8a8',
                  }}
                />
              </div>
            )}
          </>
        ) : (
          <span className="text-[0.68rem] text-[#a39175] tracking-tight">{SLOT_LABELS[slot]}</span>
        )}
      </button>
    );
  };

  return (
    <div className="mir-panel mir-rivet-box w-[min(364px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto">
      <div className="mir-panel-header px-3.5 py-2 flex items-center justify-between shrink-0">
        <span className="font-display font-bold text-sm text-[#f2d694] tracking-wide truncate pr-2">
          人物装备 · {player.name} (C)
        </span>
        <button type="button" onClick={onClose} className="text-[#c4b294] hover:text-white cursor-pointer shrink-0" title="关闭 (Esc)">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-3.5 overflow-y-auto mir-scroll flex-1 min-h-0">
        <div className="text-center text-xs text-[#c9ae7a] mb-2">
          {CLASS_NAMES[player.playerClass]} · {player.gender === 'male' ? '男' : '女'} · 第{' '}
          <span className="font-mono-num text-[#ffd43b] font-bold">{player.level}</span> 级
          {player.title && <span className="text-[#ff9f43]"> · {player.title}</span>}
        </div>

        {/* Classic Paperdoll 8 Slots + Live Rotatable 8-Dir Appearance Alcove */}
        <div className="grid grid-cols-4 gap-2 items-center bg-[#0d0a07] border border-[#473723] shadow-[inset_0_2px_10px_rgba(0,0,0,0.85)] p-3 mb-2.5">
          <div className="flex flex-col gap-2 items-center">
            {renderSlot('weapon')}
            {renderSlot('armor')}
            {renderSlot('braceletL')}
            {renderSlot('ringL')}
          </div>
          <div className="col-span-2 h-[216px] relative border border-[#5a452b] overflow-hidden bg-[#0a0806] shadow-[inset_0_0_24px_rgba(0,0,0,0.92)]">
            {viewMode === 'portrait' ? (
              <img
                src={PORTRAITS[player.playerClass]}
                alt={player.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top opacity-92"
              />
            ) : (
              <div className="w-full h-full relative flex items-center justify-center">
                {/* Darkened key-art atmospheric backdrop */}
                <img
                  src={PORTRAITS[player.playerClass]}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover object-top opacity-22 blur-[1px]"
                />
                {/* Stone pedestal glow */}
                <div
                  className="absolute bottom-8 w-24 h-7 rounded-full"
                  style={{
                    background:
                      'radial-gradient(ellipse at center, rgba(168,128,68,0.34) 0%, rgba(62,44,24,0.18) 55%, transparent 78%)',
                    border: '1px solid rgba(138,106,58,0.22)',
                  }}
                />
                {/* Live 8-direction semi-realistic sprite reflecting weapon + armor + helmet */}
                <img
                  src={spritePreviewUrl}
                  alt={player.name}
                  className="relative z-10 w-[134px] h-[163px] object-contain -mt-2 drop-shadow-[0_6px_8px_rgba(0,0,0,0.9)]"
                />
                {/* Rotate left / right arrows */}
                <button
                  type="button"
                  onClick={() => setPreviewDir((d) => (d + 7) % 8)}
                  className="absolute left-1 bottom-7 z-20 w-5 h-5 flex items-center justify-center bg-black/65 border border-[#5a452b] text-[#d9c39c] hover:text-[#ffd43b] hover:border-[#a88446] cursor-pointer"
                  title="向左旋转"
                >
                  <ChevronLeft className="w-3 h-3" />
                </button>
                <span className="absolute bottom-7.5 left-1/2 -translate-x-1/2 z-20 text-[9px] text-[#a8967a] mir-text-shadow">
                  {DIR_LABELS[previewDir]}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewDir((d) => (d + 1) % 8)}
                  className="absolute right-1 bottom-7 z-20 w-5 h-5 flex items-center justify-center bg-black/65 border border-[#5a452b] text-[#d9c39c] hover:text-[#ffd43b] hover:border-[#a88446] cursor-pointer"
                  title="向右旋转"
                >
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Toggle Live Appearance / Portrait */}
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'sprite' ? 'portrait' : 'sprite'))}
              className="absolute top-1 right-1 z-20 px-1.5 py-0.5 text-[9px] bg-[#16110c]/88 border border-[#5a452b] text-[#d9c39c] hover:text-[#ffd43b] hover:border-[#b89352] cursor-pointer whitespace-nowrap"
            >
              {viewMode === 'sprite' ? '立绘' : '外观'}
            </button>

            <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/92 via-black/70 to-transparent px-1.5 py-1 text-center text-[0.72rem] text-[#e5d2ad] truncate">
              行会：<span style={{ color: guild?.color || '#e5d2ad' }}>{gName}</span>
            </div>
          </div>
          <div className="flex flex-col gap-2 items-center">
            {renderSlot('helmet')}
            {renderSlot('necklace')}
            {renderSlot('braceletR')}
            {renderSlot('ringR')}
          </div>
        </div>
        <div className="text-[0.72rem] text-[#b4a183] text-center mb-2.5">
          穿戴武器、盔甲与头盔将实时更新外观 · 左键卸下 · 右键锁定/解锁
        </div>

        {/* Stats Table */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs bg-[#110d09] border border-[#3c2e1e] shadow-[inset_0_1px_6px_rgba(0,0,0,0.8)] p-2.5 font-mono-num">
          <div className="flex justify-between"><span className="text-[#b8a586]">生命</span><span className="text-[#f27c72]">{player.hp}/{stats.maxHp}</span></div>
          <div className="flex justify-between"><span className="text-[#b8a586]">魔法</span><span className="text-[#6bb8ff]">{player.mp}/{stats.maxMp}</span></div>
          <div className="flex justify-between"><span className="text-[#b8a586]">攻击</span><span>{stats.dcMin}-{stats.dcMax}</span></div>
          <div className="flex justify-between"><span className="text-[#b8a586]">防御</span><span>{stats.acMin}-{stats.acMax}</span></div>
          <div className="flex justify-between"><span className="text-[#b8a586]">魔法力</span><span>{stats.mcMin}-{stats.mcMax}</span></div>
          <div className="flex justify-between"><span className="text-[#b8a586]">魔御</span><span>{stats.macMin}-{stats.macMax}</span></div>
          <div className="flex justify-between"><span className="text-[#b8a586]">道术</span><span>{stats.scMin}-{stats.scMax}</span></div>
          <div className="flex justify-between"><span className="text-[#b8a586]">幸运</span><span className="text-[#ffd43b]">+{stats.luck}</span></div>
          <div className="flex justify-between"><span className="text-[#b8a586]">准确/敏捷</span><span>{stats.accuracy}/{stats.agility}</span></div>
          <div className="flex justify-between">
            <span className="text-[#b8a586]">PK值</span>
            <span className={player.pkPoints >= 200 ? 'text-[#ff5252]' : player.pkPoints >= 60 ? 'text-[#c4b7a3]' : 'text-[#7ce8a8]'}>
              {player.pkPoints}
            </span>
          </div>
          <div className="flex justify-between col-span-2 pt-1 border-t border-[#2d2216] text-[0.74rem]">
            <span className="text-[#b8a586]">腕力(已穿)</span>
            <span className={stats.equippedWeight >= stats.maxEquipWeight ? 'text-[#f87171]' : ''}>
              {stats.equippedWeight} / {stats.maxEquipWeight}
            </span>
          </div>
          <div className="flex justify-between col-span-2 text-[0.74rem]">
            <span className="text-[#b8a586]">总负重</span>
            <span>{stats.currentWeight} / {stats.maxWeight}</span>
          </div>
        </div>

        {stats.activeSetBonuses.length > 0 && (
          <div className="mt-2 p-2 bg-[#16120c] border border-[#59442a] text-[11px] text-[#7ce8a8] space-y-0.5">
            {stats.activeSetBonuses.map((line) => (
              <div key={line}>✦ {line}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ==================== 背包面板 (B) ====================
export const InventoryPanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
  tt: TooltipCallbacks;
}> = ({ snap, engine, onClose, tt }) => {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [bagNotice, setBagNotice] = useState<{ text: string; tone: 'error' | 'warn' } | null>(null);
  const [pendingDropConfirm, setPendingDropConfirm] = useState<{
    slotIdx: number;
    item: ItemInstance;
    info: HighValueTradeInfo;
  } | null>(null);

  const selectedItem = selectedIdx !== null ? snap.player.inventory[selectedIdx] : null;
  const selectedCfg = selectedItem ? ITEMS[selectedItem.configId] : null;
  const canBindQuick = selectedCfg && (selectedCfg.category === 'potion' || selectedCfg.category === 'scroll');
  const usedSlots = snap.player.inventory.filter(Boolean).length;
  const weightPct = snap.stats.maxWeight > 0 ? Math.min(100, (snap.stats.currentWeight / snap.stats.maxWeight) * 100) : 0;

  const selectedEquipCheck = useMemo(() => {
    if (!selectedItem || !selectedCfg || !isEquipmentCategory(selectedCfg.category)) return null;
    return evaluateEquipRestrictions(snap.player, snap.stats, selectedItem);
  }, [selectedItem, selectedCfg, snap.player, snap.stats]);

  const handleUseOrEquipSlot = (idx: number) => {
    const inst = snap.player.inventory[idx];
    if (!inst) return;
    const cfg = ITEMS[inst.configId];
    if (!cfg) return;
    setBagNotice(null);
    if (isEquipmentCategory(cfg.category)) {
      const check = evaluateEquipRestrictions(snap.player, snap.stats, inst);
      if (!check.canEquip) {
        setSelectedIdx(idx);
        setBagNotice({
          text: `无法穿戴【${getDisplayItemName(inst)}】：${check.reasons.join('；')}`,
          tone: 'error',
        });
        engine.useInventorySlot(idx);
        return;
      }
      if (check.isDualSlot && check.hasBothDualOccupied) {
        setSelectedIdx(idx);
        setBagNotice({
          text: `【${EQUIP_SLOT_LABELS[check.candidateSlots[0]]}】和【${EQUIP_SLOT_LABELS[check.candidateSlots[1]]}】均已佩戴，请在下方明确选择要替换的位置。`,
          tone: 'warn',
        });
        return;
      }
      engine.equipFromBag(idx);
      tt.onLeaveItem();
      setSelectedIdx(null);
      return;
    }
    engine.useInventorySlot(idx);
    tt.onLeaveItem();
  };

  const handleRequestDrop = () => {
    if (selectedIdx === null || !selectedItem) return;
    setBagNotice(null);
    if (selectedItem.locked) {
      setBagNotice({
        text: `【${getDisplayItemName(selectedItem)}】已锁定（🔒），无法丢弃！请先点击「解锁」。`,
        tone: 'error',
      });
      engine.dropInventorySlot(selectedIdx);
      return;
    }
    const valuation = engine.getItemValuationInfo(selectedItem);
    const info = getHighValueTradeInfo(selectedItem, valuation);
    if (info.isHighValue) {
      setPendingDropConfirm({ slotIdx: selectedIdx, item: selectedItem, info });
      return;
    }
    if (engine.dropInventorySlot(selectedIdx)) {
      setSelectedIdx(null);
      tt.onLeaveItem();
    }
  };

  return (
    <div className="mir-panel mir-rivet-box w-[min(436px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto relative">
      <div className="mir-panel-header px-3.5 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display font-bold text-sm text-[#f2d694] tracking-wide truncate">包裹背包 (B)</span>
          <span className="text-[0.74rem] font-mono-num text-[#b8a586] shrink-0">
            {usedSlots}/{snap.player.inventory.length}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              engine.sortInventory();
              setSelectedIdx(null);
              setBagNotice(null);
            }}
            className="mir-btn px-2 py-0.5 text-[0.76rem] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowUpDown className="w-3 h-3" />
            整理
          </button>
          <button type="button" onClick={onClose} className="text-[#c4b294] hover:text-white cursor-pointer" title="关闭 (Esc)">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-3 overflow-y-auto mir-scroll flex-1 min-h-0">
        <div className="grid grid-cols-8 gap-1 p-1.5 bg-[#0b0806] border border-[#3e301f] shadow-[inset_0_2px_10px_rgba(0,0,0,0.9)]">
          {snap.player.inventory.map((inst, i) => {
            const cfg = inst ? ITEMS[inst.configId] : null;
            const isSel = selectedIdx === i;
            const isEquip = Boolean(cfg && isEquipmentCategory(cfg.category));
            const duraRatio = inst && inst.maxDura > 0 ? Math.max(0, Math.min(1, inst.dura / inst.maxDura)) : 1;
            const showDura = Boolean(isEquip && inst && inst.maxDura > 0 && duraRatio < 0.99);
            const borderColor = inst && cfg ? (inst.isExtreme ? '#56e088' : RARITY_COLORS[cfg.rarity]) : undefined;
            const boxShadow = inst && cfg ? getRarityGlow(cfg.rarity, inst.isExtreme) : undefined;

            return (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setSelectedIdx(inst ? i : null);
                  setBagNotice(null);
                }}
                onDoubleClick={() => inst && handleUseOrEquipSlot(i)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (inst) handleUseOrEquipSlot(i);
                }}
                onMouseEnter={(e) => inst && tt.onHoverItem(inst, e)}
                onMouseMove={(e) => inst && tt.onHoverItem(inst, e)}
                onMouseLeave={tt.onLeaveItem}
                className={`w-full aspect-square mir-slot relative flex items-center justify-center cursor-pointer overflow-hidden ${
                  isSel ? 'ring-1 ring-[#ffd43b]' : ''
                }`}
                style={{ borderColor, boxShadow }}
              >
                {inst && cfg && (
                  <>
                    <img
                      src={getItemIconUrl(cfg.iconKey, cfg.iconColor)}
                      alt={cfg.name}
                      className="w-7 h-7 mir-pixelated"
                    />
                    {inst.locked && (
                      <span
                        className="absolute top-0.5 left-0.5 text-[#ffd43b] bg-black/75 p-[1px]"
                        title="已锁定"
                      >
                        <Lock className="w-2.5 h-2.5" />
                      </span>
                    )}
                    {inst.count > 1 && (
                      <span className="absolute bottom-0 right-0.5 text-[10px] font-mono-num text-white mir-text-shadow">
                        {inst.count}
                      </span>
                    )}
                    {inst.isExtreme && (
                      <span className="absolute top-0 right-0.5 text-[9px] text-[#56e088] font-bold mir-text-shadow">
                        极
                      </span>
                    )}
                    {inst.luck > 0 && isEquip && (
                      <span className="absolute bottom-0.5 left-0.5 text-[8px] font-mono-num text-[#ffd43b] mir-text-shadow">
                        +{inst.luck}
                      </span>
                    )}
                    {showDura && (
                      <div className="absolute inset-x-0.5 bottom-0.5 h-[2px] bg-black/80">
                        <div
                          className="h-full"
                          style={{
                            width: `${duraRatio * 100}%`,
                            backgroundColor: duraRatio < 0.25 ? '#ef4444' : duraRatio < 0.55 ? '#f59e0b' : '#7ce8a8',
                          }}
                        />
                      </div>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </div>

        {/* Inline error / dual-slot prompt notice */}
        {bagNotice && (
          <div
            data-testid="bag-notice"
            className={`mt-2 px-2.5 py-1.5 border text-[11px] leading-snug ${
              bagNotice.tone === 'error'
                ? 'bg-[#291212] border-[#8c3232] text-[#fca5a5]'
                : 'bg-[#261c0e] border-[#a87e38] text-[#fde68a]'
            }`}
          >
            {bagNotice.text}
          </div>
        )}

        {/* Selected item quick actions */}
        <div className="mt-2.5 min-h-[34px] space-y-2 border-t border-[#36291b] pt-2">
          {selectedItem && selectedCfg && selectedIdx !== null ? (
            <>
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="font-bold truncate"
                    style={{ color: selectedItem.isExtreme ? '#66f0a8' : RARITY_COLORS[selectedCfg.rarity] }}
                  >
                    {getDisplayItemName(selectedItem)}
                    {selectedItem.count > 1 ? ` ×${selectedItem.count}` : ''}
                  </span>
                  {selectedItem.locked && (
                    <span className="text-[10px] font-bold text-[#ffd43b] shrink-0">[已锁定]</span>
                  )}
                </div>
                {selectedEquipCheck && !selectedEquipCheck.canEquip && (
                  <span className="text-[10px] text-[#ff7676] shrink-0">不可穿戴</span>
                )}
              </div>

              {selectedEquipCheck && !selectedEquipCheck.canEquip && (
                <div className="px-2 py-1 bg-[#241111] border border-[#753030] text-[11px] text-[#fca5a5] leading-snug">
                  穿戴限制：{selectedEquipCheck.reasons.join('；')}
                </div>
              )}

              {/* Explicit Dual-Slot Choice for Rings / Bracelets when both slots are occupied */}
              {selectedEquipCheck && selectedEquipCheck.canEquip && selectedEquipCheck.isDualSlot && selectedEquipCheck.hasBothDualOccupied ? (
                <div className="bg-[#15110c] border border-[#5a452b] p-2 space-y-1.5">
                  <div className="text-[11px] text-[#f2d694] font-bold">
                    选择要替换的{selectedCfg.category === 'ring' ? '戒指' : '手镯'}槽位：
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {selectedEquipCheck.candidateSlots.map((slot) => {
                      const cur = snap.player.equipment[slot] ?? null;
                      const deltas = compareEquipItems(selectedItem, selectedCfg.id, cur);
                      const deltaPreview =
                        deltas.length > 0
                          ? deltas.slice(0, 2).map((d) => `${d.label}${d.valueText}`).join(' ')
                          : '属性一致';
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => {
                            if (engine.equipFromBag(selectedIdx, slot)) {
                              setSelectedIdx(null);
                              setBagNotice(null);
                              tt.onLeaveItem();
                            }
                          }}
                          className="mir-btn-primary px-2 py-1.5 text-left cursor-pointer space-y-0.5"
                        >
                          <div className="text-[11px] font-bold truncate">
                            换{EQUIP_SLOT_LABELS[slot]} · {cur ? getDisplayItemName(cur) : '空'}
                          </div>
                          <div className="text-[10px] font-mono-num text-[#e8d5b0] truncate">
                            {deltaPreview}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  {(!selectedEquipCheck || !selectedEquipCheck.isDualSlot || !selectedEquipCheck.hasBothDualOccupied) && (
                    <button
                      type="button"
                      onClick={() => handleUseOrEquipSlot(selectedIdx)}
                      disabled={Boolean(selectedEquipCheck && !selectedEquipCheck.canEquip)}
                      className={`px-2.5 py-1 text-xs whitespace-nowrap shrink-0 ${
                        selectedEquipCheck && !selectedEquipCheck.canEquip
                          ? 'mir-btn opacity-45 cursor-not-allowed text-[#a8967a]'
                          : 'mir-btn mir-btn-primary cursor-pointer'
                      }`}
                    >
                      {isEquipmentCategory(selectedCfg.category)
                        ? selectedEquipCheck?.isDualSlot
                          ? `穿戴至${EQUIP_SLOT_LABELS[!snap.player.equipment[selectedEquipCheck.candidateSlots[0]] ? selectedEquipCheck.candidateSlots[0] : selectedEquipCheck.candidateSlots[1]]}`
                          : '穿戴'
                        : '使用'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      engine.toggleInventoryLock(selectedIdx);
                      setBagNotice(null);
                    }}
                    className={`mir-btn px-2 py-1 text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedItem.locked ? 'text-[#ffd43b] border-[#a88438]' : 'text-[#d8c7a8]'
                    }`}
                  >
                    {selectedItem.locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    {selectedItem.locked ? '解锁' : '锁定'}
                  </button>

                  <button
                    type="button"
                    onClick={handleRequestDrop}
                    className={`mir-btn px-2 py-1 text-xs flex items-center gap-1 whitespace-nowrap shrink-0 ${
                      selectedItem.locked
                        ? 'opacity-45 cursor-not-allowed text-[#9c8c72]'
                        : 'cursor-pointer text-[#e88878]'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                    丢弃
                  </button>
                </div>

                {canBindQuick && (
                  <div className="flex items-center gap-1 text-[10px] text-[#a8967a]">
                    <span>快捷:</span>
                    {[0, 1, 2, 3, 4, 5].map((qi) => (
                      <button
                        key={qi}
                        type="button"
                        onClick={() => engine.bindQuickPotion(qi, selectedCfg.id)}
                        className="mir-btn w-5 h-5 text-[10px] font-mono-num cursor-pointer"
                      >
                        {qi + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <span className="text-[0.76rem] text-[#b4a183]">双击或右键物品可直接使用、穿戴或学习技能书</span>
          )}
        </div>

        {/* Classic Forged Gold Counter & Weight Progress Bar */}
        <div className="mt-2 pt-2 border-t border-[#36291b] flex items-center justify-between gap-3 text-xs font-mono-num">
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[#0c0907] border border-[#523f26] shadow-[inset_0_1px_4px_rgba(0,0,0,0.9)] text-[#ffd43b] shrink-0">
            <Coins className="w-3.5 h-3.5 text-[#e6b33d]" />
            <span>{snap.player.gold.toLocaleString()}</span>
          </div>
          <div className="flex-1 flex flex-col gap-0.5 min-w-0">
            <div className="flex justify-between text-[0.72rem]">
              <span className="text-[#b8a586]">包裹负重</span>
              <span className={weightPct >= 90 ? 'text-[#f87171]' : 'text-[#e0d0b4]'}>
                {snap.stats.currentWeight}/{snap.stats.maxWeight}
              </span>
            </div>
            <div className="h-1.5 bg-[#0a0806] border border-[#3d2f1e] overflow-hidden">
              <div
                className="h-full transition-[width] duration-150"
                style={{
                  width: `${weightPct}%`,
                  background:
                    weightPct >= 90
                      ? 'linear-gradient(90deg, #991b1b, #ef4444)'
                      : 'linear-gradient(90deg, #6e5226, #c99b49)',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* High-Value / Extreme Drop Confirmation Modal */}
      {pendingDropConfirm && (
        <div
          data-testid="drop-confirm-modal"
          className="absolute inset-0 z-30 bg-black/78 flex items-center justify-center p-4"
        >
          <div className="mir-panel w-full max-w-[340px] border-[#b91c1c] p-4 space-y-3 shadow-[0_12px_36px_rgba(0,0,0,0.95)]">
            <div className="flex items-center gap-2 text-[#f87171] font-display font-bold text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>确认丢弃高价值物品？</span>
            </div>
            <div className="bg-[#120d09] border border-[#4a3622] p-2.5 space-y-1.5 text-xs">
              <div className="font-bold text-[#ffd43b]">
                {pendingDropConfirm.info.displayName}
                {pendingDropConfirm.info.extremeLabel ? ` · ${pendingDropConfirm.info.extremeLabel}` : ''}
              </div>
              <div className="text-[11px] text-[#b8a689]">
                品级：{pendingDropConfirm.info.rarityLabel}
              </div>
              {pendingDropConfirm.info.bonusLines.length > 0 && (
                <div className="text-[11px] text-[#66f0a8] space-y-0.5">
                  <div>极品附加属性：</div>
                  {pendingDropConfirm.info.bonusLines.map((line) => (
                    <div key={line} className="font-mono-num">• {line}</div>
                  ))}
                </div>
              )}
              {pendingDropConfirm.info.specialNote && (
                <div className="text-[11px] text-[#e6cfa0]">{pendingDropConfirm.info.specialNote}</div>
              )}
              <div className="pt-1 border-t border-[#2d2217] font-mono-num text-[11px] space-y-0.5">
                <div className="flex justify-between text-[#c9ae7a]">
                  <span>商铺回收价</span>
                  <span>{pendingDropConfirm.info.npcSellPrice.toLocaleString()} 金币</span>
                </div>
                <div className="flex justify-between text-[#ffd43b]">
                  <span>参考市价估值</span>
                  <span>{pendingDropConfirm.info.fairPrice.toLocaleString()} 金币</span>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-[#d4c5a9] leading-snug">
              丢弃后物品将落于地面，若超时未拾取或被他人拾走将永久损失。建议在背包中锁定珍贵装备。
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingDropConfirm(null)}
                className="mir-btn-primary flex-1 py-1.5 text-xs font-bold cursor-pointer"
              >
                取消保留
              </button>
              <button
                type="button"
                onClick={() => {
                  const idx = pendingDropConfirm.slotIdx;
                  setPendingDropConfirm(null);
                  if (engine.dropInventorySlot(idx)) {
                    setSelectedIdx(null);
                    tt.onLeaveItem();
                  }
                }}
                className="mir-btn px-3 py-1.5 text-xs text-[#ff7676] border-[#8c3232] cursor-pointer"
              >
                确认丢弃
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ==================== 技能面板 (K) ====================
export const SkillsPanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
}> = ({ snap, engine, onClose }) => {
  const skills = getSkillsByClass(snap.player.playerClass);

  return (
    <div className="mir-panel w-[min(480px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto">
      <div className="mir-panel-header px-3.5 py-2 flex items-center justify-between shrink-0">
        <span className="font-display font-bold text-sm text-[#f2d694] truncate pr-2">
          {CLASS_NAMES[snap.player.playerClass]}技能秘籍 (K)
        </span>
        <button type="button" onClick={onClose} className="text-[#c4b294] hover:text-white cursor-pointer shrink-0" title="关闭 (Esc)">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 overflow-y-auto mir-scroll flex-1 min-h-0 space-y-2">
        {skills.map((sk) => {
          const learned = snap.player.skills.find((x) => x.skillId === sk.id);
          const need = learned && learned.level < sk.maxLevel ? sk.trainNeeds[Math.max(0, learned.level - 1)] : 1;
          const boundIdx = snap.player.quickSkills.indexOf(sk.id);
          return (
            <div
              key={sk.id}
              className={`p-2.5 border ${
                learned ? 'bg-[#17120d] border-[#524029]' : 'bg-[#100d0a] border-[#2e2418] opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-9 h-9 border border-[#6e5635] flex items-center justify-center font-display font-bold text-base shrink-0"
                    style={{
                      background: `radial-gradient(circle, ${sk.iconColor}44 0%, #120d09 80%)`,
                      color: sk.iconColor,
                    }}
                  >
                    {sk.iconSymbol}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-sm text-[#f2e4c4]">{sk.name}</span>
                      {learned ? (
                        <span className="text-xs font-mono-num text-[#ffd43b]">
                          {sk.reqLevel === 1 ? '1级入门技 · ' : ''}Lv.{learned.level}/{sk.maxLevel}
                        </span>
                      ) : (
                        <span className="text-xs text-[#a88278]">未学习 (需{sk.reqLevel}级技能书)</span>
                      )}
                    </div>
                    <div className="text-[0.76rem] text-[#b8a586] font-mono-num">
                      {sk.type === 'passive'
                        ? '被动生效'
                        : `耗蓝 ${sk.mpCost} · 冷却 ${(sk.cooldownMs / 1000).toFixed(1)}s · 射程 ${sk.range}`}
                    </div>
                  </div>
                </div>
                {learned && sk.type !== 'passive' && (
                  <button
                    type="button"
                    onClick={() => engine.castSkill(sk.id)}
                    className="mir-btn px-2.5 py-1 text-[0.76rem] cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    释放
                  </button>
                )}
              </div>
              <p className="text-[0.76rem] text-[#d4c5a9] mt-1.5 leading-snug">{sk.description}</p>

              {learned && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex-1 min-w-[120px]">
                    {learned.level < sk.maxLevel ? (
                      <div className="flex items-center gap-1.5 text-[0.72rem] font-mono-num text-[#b8a586]">
                        <span>熟练</span>
                        <div className="flex-1 h-1.5 bg-[#0a0806] border border-[#3a2d1d]">
                          <div
                            className="h-full bg-[#d9a648]"
                            style={{ width: `${Math.min(100, (learned.proficiency / need) * 100)}%` }}
                          />
                        </div>
                        <span>{learned.proficiency}/{need}</span>
                      </div>
                    ) : (
                      <span className="text-[0.72rem] text-[#7ce8a8]">已修炼至圆满</span>
                    )}
                  </div>
                  {sk.type !== 'passive' && (
                    <div className="flex flex-wrap items-center gap-0.5">
                      {[0, 1, 2, 3, 4, 5, 6, 7].map((fi) => (
                        <button
                          key={fi}
                          type="button"
                          onClick={() => engine.bindQuickSkill(fi, sk.id)}
                          className={`px-1.5 py-0.5 text-[0.7rem] font-mono-num border cursor-pointer ${
                            boundIdx === fi
                              ? 'bg-[#692318] border-[#ffd43b] text-[#fff2cc]'
                              : 'bg-[#1a140e] border-[#423422] text-[#b8a586] hover:text-white'
                          }`}
                        >
                          F{fi + 1}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
