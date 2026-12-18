import React, { useEffect, useMemo, useState } from 'react';
import { HudSnapshot, KeyBindings, PlayerClass, SiegeDurationMode } from '../game/types';
import { ALL_ITEMS, ITEMS, RARITY_COLORS } from '../game/config/items';
import { ALL_MAPS, REGION_LABELS } from '../game/config/maps';
import { ALL_MONSTERS } from '../game/config/monsters';
import { CLASS_NAMES, MAX_LEVEL, QUESTS } from '../game/config/quests';
import { DEFAULT_SETTINGS } from '../game/systems/storage';
import { GameEngine } from '../game/engine/GameEngine';
import {
  X,
  Users,
  UserPlus,
  UserMinus,
  ScrollText,
  Settings,
  Wrench,
  Volume2,
  VolumeX,
  LogOut,
  Save,
  RotateCcw,
  Crown,
  Sparkles,
  Send,
  Swords,
  Compass,
} from 'lucide-react';

// ==================== 组队面板 ====================
export const PartyPanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
}> = ({ snap, engine, onClose }) => {
  const [inviteName, setInviteName] = useState('');
  const [inviteClass, setInviteClass] = useState<PlayerClass>('taoist');
  const hasMemory = engine.hasFullMemorySet();

  const handleRecruit = () => {
    engine.recruitAiPartyMember(inviteName.trim() || undefined, inviteClass);
    setInviteName('');
  };

  return (
    <div className="mir-panel w-[min(420px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto">
      <div className="mir-panel-header px-3.5 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-[#f2d694] truncate pr-2">
          <Users className="w-4 h-4 text-[#d8b46c] shrink-0" />
          <span className="truncate">玛法组队 ({snap.party.length}/6)</span>
        </div>
        <button type="button" onClick={onClose} className="text-[#c4b294] hover:text-white cursor-pointer shrink-0" title="关闭 (Esc)">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 overflow-y-auto mir-scroll flex-1 min-h-0">
        <div className="space-y-1.5">
          {snap.party.map((m) => {
            const pct = m.maxHp > 0 ? Math.max(0, Math.min(100, Math.round((m.hp / m.maxHp) * 100))) : 0;
            return (
              <div
                key={m.id}
                className="bg-[#120e0a] border border-[#3a2d1d] p-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className={m.isPlayer ? 'text-[#ffd43b] font-bold' : 'text-[#efe1c2] font-bold'}>
                      {m.name}
                    </span>
                    {m.isLeader && <span className="text-[0.72rem] text-[#ff9f43]">[队长]</span>}
                    <span className="text-[#b8a586]">
                      {CLASS_NAMES[m.playerClass]} · <span className="font-mono-num">Lv.{m.level}</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 bg-[#1e1510] border border-[#3f2c1f] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#7f1d1d] to-[#dc2626]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[0.72rem] text-[#b8a586] font-mono-num mt-0.5">
                    HP {m.hp}/{m.maxHp}
                  </div>
                </div>
                {!m.isPlayer && (
                  <button
                    type="button"
                    onClick={() => engine.kickPartyMember(m.id)}
                    className="mir-btn px-2 py-1 text-[0.76rem] text-[#f28b82] hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                    title="移出队伍"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Live Class Synergy Block */}
        <div
          className={`border p-2.5 text-[0.76rem] space-y-1 ${
            snap.partySynergy.isTrinity
              ? 'bg-[#1c160b] border-[#c49a45]'
              : 'bg-[#130f0b] border-[#3a2d1d]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={snap.partySynergy.isTrinity ? 'text-[#ffd43b] font-bold' : 'text-[#e0d0b4] font-bold'}>
              职业协同：{snap.partySynergy.label}
            </span>
            <span className="text-[0.72rem] space-x-1.5 shrink-0">
              <span className={snap.partySynergy.hasWarrior ? 'text-[#fb923c] font-bold' : 'text-[#84745f]'}>战</span>
              <span className={snap.partySynergy.hasMage ? 'text-[#60a5fa] font-bold' : 'text-[#84745f]'}>法</span>
              <span className={snap.partySynergy.hasTaoist ? 'text-[#4ade80] font-bold' : 'text-[#84745f]'}>道</span>
            </span>
          </div>
          <div className="font-mono-num text-[0.72rem] text-[#d4c5a9] flex flex-wrap gap-x-2.5 gap-y-0.5">
            <span>经验 <strong className="text-[#c5a3ff]">+{snap.partySynergy.expBonusPct}%</strong></span>
            <span>爆率 <strong className="text-[#66f0a8]">+{snap.partySynergy.dropBonusPct}%</strong></span>
            <span>伤害 <strong className="text-[#ffd43b]">+{snap.partySynergy.dmgBonusPct}%</strong></span>
            <span>防御 <strong className="text-[#8fd3ff]">+{snap.partySynergy.defBonusPct}%</strong></span>
          </div>
          {!snap.partySynergy.isTrinity && (
            <div className="text-[0.72rem] text-[#b4a183]">
              集齐战·法·道铁三角可激活额外经验+12%、爆率+8%、伤害+6%、防御+5%
            </div>
          )}
        </div>

        <div className="bg-[#14100b] border border-[#382b1c] p-2.5 space-y-2">
          <div className="text-xs text-[#e0d0b4] font-bold">招募江湖队友（最多6人）</div>
          <div className="flex flex-wrap gap-1.5">
            <input
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="输入名号(留空随机)"
              maxLength={12}
              className="flex-1 min-w-0 bg-[#0c0907] border border-[#4a3a26] px-2 py-1.5 text-xs text-[#f0e6d2] focus:outline-none focus:border-[#b08846]"
            />
            <select
              value={inviteClass}
              onChange={(e) => setInviteClass(e.target.value as PlayerClass)}
              className="bg-[#0c0907] border border-[#4a3a26] px-2 py-1.5 text-xs text-[#f0e6d2] focus:outline-none"
            >
              <option value="warrior">战士</option>
              <option value="mage">法师</option>
              <option value="taoist">道士</option>
            </select>
            <button
              type="button"
              onClick={handleRecruit}
              disabled={snap.party.length >= 6}
              className="mir-btn-primary px-2.5 py-1.5 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              招募
            </button>
          </div>
        </div>

        <div className="bg-[#16110c] border border-[#4a3925] p-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs text-[#f2d694] font-bold">记忆套装 · 天地合一</div>
            <div className="text-[0.76rem] text-[#b8a586]">
              {hasMemory ? '已集齐记忆四件套，可瞬间召唤全队至身边' : '需穿戴记忆头盔/项链/手镯/戒指'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => engine.useMemorySummon()}
            disabled={!hasMemory}
            className="mir-btn-primary px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            天地合一
          </button>
        </div>
      </div>
    </div>
  );
};

// ==================== 好友面板 ====================
export const FriendsPanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
}> = ({ snap, engine, onClose }) => {
  const [newName, setNewName] = useState('');
  const [whisperTarget, setWhisperTarget] = useState<string | null>(null);
  const [whisperText, setWhisperText] = useState('');

  const handleAdd = () => {
    if (!newName.trim()) return;
    engine.addFriend(newName.trim());
    setNewName('');
  };

  const handleWhisper = () => {
    if (!whisperTarget || !whisperText.trim()) return;
    engine.whisperFriend(whisperTarget, whisperText.trim());
    setWhisperText('');
  };

  return (
    <div className="mir-panel w-[min(430px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto">
      <div className="mir-panel-header px-3.5 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-[#f2d694] truncate pr-2">
          <UserPlus className="w-4 h-4 text-[#d8b46c] shrink-0" />
          <span className="truncate">江湖好友 ({snap.player.friends.length})</span>
        </div>
        <button type="button" onClick={onClose} className="text-[#c4b294] hover:text-white cursor-pointer shrink-0" title="关闭 (Esc)">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 overflow-y-auto mir-scroll flex-1 min-h-0">
        <div className="flex gap-1.5">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            placeholder="输入角色名添加好友"
            maxLength={12}
            className="flex-1 min-w-0 bg-[#0c0907] border border-[#4a3a26] px-2.5 py-1.5 text-xs text-[#f0e6d2] placeholder-[#8f7e63] focus:outline-none focus:border-[#b08846]"
          />
          <button
            type="button"
            onClick={handleAdd}
            className="mir-btn-primary px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            添加
          </button>
        </div>

        <div className="space-y-1.5">
          {snap.player.friends.length === 0 ? (
            <div className="text-center text-xs text-[#b4a183] py-8 border border-dashed border-[#3b2d1d]">
              暂无好友，可在上方输入玛法侠士名号结交
            </div>
          ) : (
            snap.player.friends.map((f) => (
              <div
                key={f.id}
                className="bg-[#120e0a] border border-[#3a2d1d] px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className={f.online ? 'text-[#f0e6d2] font-bold' : 'text-[#a3937b]'}>
                      {f.name}
                    </span>
                    <span className={f.online ? 'text-[0.72rem] text-[#7ce8a8]' : 'text-[0.72rem] text-[#9c8a70]'}>
                      {f.online ? '在线' : '离线'}
                    </span>
                    {f.guildName && <span className="text-[0.72rem] text-[#d4bc8c]">[{f.guildName}]</span>}
                  </div>
                  <div className="text-[0.76rem] text-[#b8a586] mt-0.5">
                    {CLASS_NAMES[f.playerClass]} · <span className="font-mono-num">Lv.{f.level}</span> · {f.mapName}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setWhisperTarget(whisperTarget === f.name ? null : f.name)}
                    className="mir-btn px-2 py-1 text-[11px] cursor-pointer whitespace-nowrap"
                  >
                    私聊
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.removeFriend(f.id)}
                    className="mir-btn px-2 py-1 text-[11px] text-[#f28b82] cursor-pointer whitespace-nowrap"
                  >
                    删除
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {whisperTarget && (
          <div className="bg-[#18120c] border border-[#6e5534] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[#f2d694]">
              <span>私聊对象：{whisperTarget}</span>
              <button
                type="button"
                onClick={() => setWhisperTarget(null)}
                className="text-[#9c8c72] hover:text-white cursor-pointer"
              >
                取消
              </button>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={whisperText}
                onChange={(e) => setWhisperText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleWhisper()}
                placeholder="输入传音内容..."
                className="flex-1 min-w-0 bg-[#0c0907] border border-[#4a3a26] px-2 py-1 text-xs text-[#f0e6d2] focus:outline-none focus:border-[#b08846]"
              />
              <button
                type="button"
                onClick={handleWhisper}
                className="mir-btn-primary px-2.5 py-1 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="w-3 h-3" />
                发送
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ==================== 任务面板 ====================
export const QuestsPanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
}> = ({ snap, engine, onClose }) => {
  const progMap = new Map(snap.player.quests.map((q) => [q.questId, q]));

  return (
    <div className="mir-panel w-[min(490px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto">
      <div className="mir-panel-header px-3.5 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-[#f2d694] truncate pr-2">
          <ScrollText className="w-4 h-4 text-[#d8b46c] shrink-0" />
          <span className="truncate">玛法历练任务</span>
        </div>
        <button type="button" onClick={onClose} className="text-[#c4b294] hover:text-white cursor-pointer shrink-0" title="关闭 (Esc)">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-2.5 overflow-y-auto mir-scroll flex-1 min-h-0">
        {QUESTS.map((q) => {
          const pr = progMap.get(q.id);
          const count = pr?.count ?? 0;
          const pct = Math.min(100, Math.round((count / q.targetCount) * 100));
          const locked = !pr && snap.player.level < q.reqLevel;

          return (
            <div
              key={q.id}
              className={`border p-3 ${
                pr?.claimed
                  ? 'bg-[#0f0c09] border-[#2a2117] opacity-65'
                  : pr?.completed
                  ? 'bg-[#1d170d] border-[#b08846]'
                  : pr
                  ? 'bg-[#14100b] border-[#4b3b27]'
                  : 'bg-[#100d0a] border-[#2f2418] opacity-75'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#f2d694] flex flex-wrap items-center gap-2">
                    <span>{q.title}</span>
                    <span className="text-[0.72rem] font-mono-num text-[#b8a586]">需求Lv.{q.reqLevel}</span>
                  </div>
                  <div className="text-[0.78rem] text-[#d4c5a9] mt-1 leading-relaxed">{q.description}</div>
                </div>
                <div className="shrink-0">
                  {pr?.claimed ? (
                    <span className="text-[0.76rem] text-[#7ce8a8] font-bold">已完成</span>
                  ) : pr?.completed ? (
                    <button
                      type="button"
                      onClick={() => engine.claimQuest(q.id)}
                      className="mir-btn-primary px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      领取奖励
                    </button>
                  ) : locked ? (
                    <span className="text-[0.72rem] text-[#b4a183]">等级不足</span>
                  ) : pr ? (
                    <span className="text-[0.76rem] text-[#ffd43b] font-mono-num">
                      {count}/{q.targetCount}
                    </span>
                  ) : (
                    <span className="text-[0.72rem] text-[#b4a183]">前置未完</span>
                  )}
                </div>
              </div>

              {pr && !pr.claimed && (
                <div className="mt-2 h-1.5 bg-[#0b0806] border border-[#3a2d1d] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#8f6829] to-[#f2c14e]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}

              <div className="mt-2 pt-1.5 border-t border-[#2d2217] flex flex-wrap gap-x-3 gap-y-1 text-[0.72rem] text-[#c4b294] font-mono-num">
                <span>目标：{q.targetName} ×{q.targetCount}</span>
                <span className="text-[#8fd3ff]">经验 +{q.rewardExp.toLocaleString()}</span>
                <span className="text-[#ffd43b]">金币 +{q.rewardGold.toLocaleString()}</span>
                {q.rewardItems?.map((ri) => (
                  <span key={ri.itemId} className="text-[#7ce8a8]">
                    {ITEMS[ri.itemId]?.name || ri.itemId} ×{ri.count}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ==================== 系统设置与快捷键面板 ====================
type RebindTarget =
  | { group: 'skills'; index: number; label: string }
  | { group: 'potions'; index: number; label: string }
  | { group: 'single'; field: keyof Omit<KeyBindings, 'skills' | 'potions'>; label: string };

export const SettingsPanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
  onReturnLogin: () => void;
  onOpenGm?: () => void;
}> = ({ snap, engine, onClose, onReturnLogin, onOpenGm }) => {
  const s = snap.player.settings;
  const [tab, setTab] = useState<'general' | 'keys'>('general');
  const [listening, setListening] = useState<RebindTarget | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!listening) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (e.key === 'Escape') {
        setListening(null);
        return;
      }
      const key = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
      const next: KeyBindings = {
        ...s.keyBindings,
        skills: [...s.keyBindings.skills],
        potions: [...s.keyBindings.potions],
      };
      if (listening.group === 'skills') next.skills[listening.index] = key;
      else if (listening.group === 'potions') next.potions[listening.index] = key;
      else next[listening.field] = key;
      engine.updateSettings({ keyBindings: next });
      setListening(null);
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [listening, s.keyBindings, engine]);

  const handleSave = () => {
    engine.saveNow();
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="mir-panel w-[min(490px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto">
      <div className="mir-panel-header px-3.5 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-[#f2d694]">
          <Settings className="w-4 h-4 text-[#d8b46c]" />
          系统设置
        </div>
        <button type="button" onClick={onClose} className="text-[#c4b294] hover:text-white cursor-pointer" title="关闭 (Esc)">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex border-b border-[#403220] bg-[#16110c] px-2 pt-1.5 gap-1 shrink-0">
        {[
          { id: 'general', label: '画面、字体与音频' },
          { id: 'keys', label: '快捷键自定义' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as 'general' | 'keys')}
            className={`px-3 py-1.5 text-xs font-bold border-t border-x cursor-pointer whitespace-nowrap ${
              tab === t.id
                ? 'bg-[#261d14] border-[#8c6b3a] text-[#f7e3b5]'
                : 'bg-transparent border-transparent text-[#b8a586] hover:text-[#f0e4cc]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="p-4 space-y-3 overflow-y-auto mir-scroll flex-1 min-h-0 text-xs">
        {tab === 'general' ? (
          <>
            {/* UI Scale & Readability Options */}
            <div className="bg-[#120e0a] border border-[#524029] p-3 space-y-2.5">
              <div className="text-[#f2d694] font-bold">界面缩放与文字大小</div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#d4c5a9]">界面整体缩放</span>
                <div className="flex gap-1">
                  {(
                    [
                      { id: 'compact', label: '紧凑 92%' },
                      { id: 'standard', label: '标准 100%' },
                      { id: 'large', label: '大号 108%' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => engine.updateSettings({ uiScale: opt.id })}
                      className={`px-2.5 py-1 text-[0.74rem] cursor-pointer whitespace-nowrap ${
                        (s.uiScale || 'standard') === opt.id ? 'mir-btn-primary font-bold' : 'mir-btn text-[#d4c5a9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#d4c5a9]">正文与说明字号</span>
                <div className="flex gap-1">
                  {(
                    [
                      { id: 'standard', label: '标准' },
                      { id: 'large', label: '大号' },
                      { id: 'xlarge', label: '特大' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => engine.updateSettings({ fontSize: opt.id })}
                      className={`px-2.5 py-1 text-[0.74rem] cursor-pointer whitespace-nowrap ${
                        (s.fontSize || 'standard') === opt.id ? 'mir-btn-primary font-bold' : 'mir-btn text-[#d4c5a9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="text-[0.72rem] text-[#b4a183] leading-snug">
                调整后会即时自适应面板宽高与提示框位置，避免文字裁切或遮挡快捷栏。
              </div>
            </div>

            <div className="bg-[#120e0a] border border-[#3a2d1d] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[#f2d694] font-bold flex items-center gap-1.5">
                  {s.muted ? <VolumeX className="w-3.5 h-3.5 text-[#f28b82]" /> : <Volume2 className="w-3.5 h-3.5 text-[#7ce8a8]" />}
                  音频控制
                </span>
                <button
                  type="button"
                  onClick={() => engine.updateSettings({ muted: !s.muted })}
                  className="mir-btn px-2.5 py-0.5 text-[0.74rem] cursor-pointer whitespace-nowrap"
                >
                  {s.muted ? '取消静音' : '全部静音'}
                </button>
              </div>
              <label className="flex items-center justify-between gap-3">
                <span className="text-[#d4c5a9] w-20 shrink-0">背景音乐</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={s.bgmVolume}
                  onChange={(e) => engine.updateSettings({ bgmVolume: parseFloat(e.target.value) })}
                  className="flex-1 accent-[#c79a4b]"
                />
                <span className="w-10 text-right font-mono-num text-[#efe3cb]">{Math.round(s.bgmVolume * 100)}%</span>
              </label>
              <label className="flex items-center justify-between gap-3">
                <span className="text-[#d4c5a9] w-20 shrink-0">战斗音效</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={s.sfxVolume}
                  onChange={(e) => engine.updateSettings({ sfxVolume: parseFloat(e.target.value) })}
                  className="flex-1 accent-[#c79a4b]"
                />
                <span className="w-10 text-right font-mono-num text-[#efe3cb]">{Math.round(s.sfxVolume * 100)}%</span>
              </label>
            </div>

            <div className="bg-[#120e0a] border border-[#3a2d1d] p-3 space-y-2">
              <div className="text-[#f2d694] font-bold mb-1">拾取与显示</div>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[#e0d0b4]">始终显示所有地面物品名称</span>
                <input
                  type="checkbox"
                  checked={s.showAllLootNames}
                  onChange={(e) => engine.updateSettings({ showAllLootNames: e.target.checked })}
                  className="accent-[#c79a4b]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[#e0d0b4]">走近自动拾取金币</span>
                <input
                  type="checkbox"
                  checked={s.autoPickupGold}
                  onChange={(e) => engine.updateSettings({ autoPickupGold: e.target.checked })}
                  className="accent-[#c79a4b]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[#e0d0b4]">走近自动拾取红蓝药水</span>
                <input
                  type="checkbox"
                  checked={s.autoPickupPotions}
                  onChange={(e) => engine.updateSettings({ autoPickupPotions: e.target.checked })}
                  className="accent-[#c79a4b]"
                />
              </label>
            </div>

            <div className="bg-[#120e0a] border border-[#3a2d1d] p-3 space-y-2.5">
              <div className="text-[#f2d694] font-bold">战场规模与性能</div>
              <label className="flex items-center justify-between gap-3">
                <span className="text-[#d4c5a9] w-24 shrink-0">攻城AI人数</span>
                <input
                  type="range"
                  min={30}
                  max={90}
                  step={2}
                  value={s.siegeAiTarget}
                  onChange={(e) => engine.updateSettings({ siegeAiTarget: parseInt(e.target.value, 10) })}
                  className="flex-1 accent-[#c79a4b]"
                />
                <span className="w-10 text-right font-mono-num text-[#ffd43b]">{s.siegeAiTarget}</span>
              </label>
              <div className="text-[0.72rem] text-[#b4a183] -mt-1">
                推荐 60–90 人（三大 AI 行会各约 20–30 名战/法/道，默认 76）
              </div>
              <label className="flex items-center justify-between gap-3">
                <span className="text-[#d4c5a9] w-24 shrink-0">怪物刷新密度</span>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={s.monsterDensity}
                  onChange={(e) => engine.updateSettings({ monsterDensity: parseFloat(e.target.value) })}
                  className="flex-1 accent-[#c79a4b]"
                />
                <span className="w-10 text-right font-mono-num text-[#efe3cb]">{s.monsterDensity.toFixed(1)}x</span>
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[#e0d0b4]">低帧率时自动动态调整同屏人数</span>
                <input
                  type="checkbox"
                  checked={s.autoScalePerformance}
                  onChange={(e) => engine.updateSettings({ autoScalePerformance: e.target.checked })}
                  className="accent-[#c79a4b]"
                />
              </label>
            </div>

            {/* Developer Mode / GM Entry */}
            <div className="bg-[#14100b] border border-[#4a3925] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#f2d694] font-bold flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-[#ff9f43]" />
                  开发调试模式
                </span>
                <label className="flex items-center gap-2 cursor-pointer text-[#e0d0b4]">
                  <input
                    type="checkbox"
                    checked={Boolean(s.devMode)}
                    onChange={(e) => engine.updateSettings({ devMode: e.target.checked })}
                    className="accent-[#c79a4b]"
                  />
                  <span>{s.devMode ? '已开启' : '未开启'}</span>
                </label>
              </div>
              <div className="text-[0.72rem] text-[#b4a183] leading-snug">
                普通游玩界面默认隐藏 GM 调试入口；开启开发者模式后将在功能栏显示 GM 入口并允许按 <span className="font-mono-num text-[#ffd43b]">`</span> 打开调试面板。
              </div>
              {s.devMode && onOpenGm && (
                <button
                  type="button"
                  onClick={onOpenGm}
                  className="mir-btn w-full py-1.5 text-xs text-[#ffd43b] font-bold cursor-pointer"
                >
                  打开 GM 调试面板 (`)
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handleSave}
                className="mir-btn-primary py-2 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {savedNotice ? '存档已保存' : '立即本地存档'}
              </button>
              <button
                type="button"
                onClick={() => {
                  engine.saveNow();
                  onReturnLogin();
                }}
                className="mir-btn py-2 font-bold flex items-center justify-center gap-1.5 cursor-pointer text-[#f2c88b]"
              >
                <LogOut className="w-3.5 h-3.5" />
                返回角色选择
              </button>
            </div>

            <div className="text-[0.72rem] text-[#b4a183] border-t border-[#2d2217] pt-2 leading-relaxed">
              当前模式：单机本地存档（刷新自动保留）。已预留 Node.js / WebSocket / Firebase 多人联机适配器接口。
            </div>
          </>
        ) : (
          <div className="space-y-3">
            {listening && (
              <div className="bg-[#2b1f10] border border-[#f2c14e] px-3 py-2 text-[#ffd43b] text-center font-bold">
                请按下「{listening.label}」的新快捷键（按 Esc 取消）
              </div>
            )}

            <div className="bg-[#120e0a] border border-[#3a2d1d] p-2.5">
              <div className="text-[#f2d694] font-bold mb-2">技能快捷栏</div>
              <div className="grid grid-cols-4 gap-1.5">
                {s.keyBindings.skills.map((k, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setListening({ group: 'skills', index: idx, label: `技能栏 ${idx + 1}` })}
                    className="mir-btn px-2 py-1.5 flex items-center justify-between text-[11px] cursor-pointer"
                  >
                    <span className="text-[#9c8c72]">技{idx + 1}</span>
                    <span className="font-mono-num text-[#ffd43b] font-bold">{k}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#120e0a] border border-[#3a2d1d] p-2.5">
              <div className="text-[#f2d694] font-bold mb-2">药品快捷栏</div>
              <div className="grid grid-cols-3 gap-1.5">
                {s.keyBindings.potions.map((k, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setListening({ group: 'potions', index: idx, label: `药品栏 ${idx + 1}` })}
                    className="mir-btn px-2 py-1.5 flex items-center justify-between text-[11px] cursor-pointer"
                  >
                    <span className="text-[#9c8c72]">药{idx + 1}</span>
                    <span className="font-mono-num text-[#7ce8a8] font-bold">{k}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#120e0a] border border-[#3a2d1d] p-2.5">
              <div className="text-[#f2d694] font-bold mb-2">界面与操作</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['character', '人物装备'],
                    ['bag', '背包'],
                    ['skillPanel', '技能秘籍'],
                    ['guild', '行会/攻城'],
                    ['worldMap', '世界地图'],
                    ['pickup', '拾取物品'],
                  ] as const
                ).map(([field, label]) => (
                  <button
                    key={field}
                    type="button"
                    onClick={() => setListening({ group: 'single', field, label })}
                    className="mir-btn px-2.5 py-1.5 flex items-center justify-between text-[11px] cursor-pointer"
                  >
                    <span className="text-[#bfb094]">{label}</span>
                    <span className="font-mono-num text-[#f2d694] font-bold">{s.keyBindings[field]}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => engine.updateSettings({ keyBindings: structuredClone(DEFAULT_SETTINGS.keyBindings) })}
              className="mir-btn w-full py-1.5 flex items-center justify-center gap-1.5 text-[11px] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              恢复默认 1.76 键位
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// ==================== GM 调试工具面板 ====================
export const GmPanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
  onResetComplete: () => void;
}> = ({ snap, engine, onClose, onResetComplete }) => {
  const [lvInput, setLvInput] = useState(String(snap.player.level));
  const [itemFilter, setItemFilter] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('wp_tulong');
  const [itemCount, setItemCount] = useState(1);
  const [forceExtreme, setForceExtreme] = useState(false);
  const [forcePoints, setForcePoints] = useState<number>(0); // 0 = weighted random
  const [selectedMapId, setSelectedMapId] = useState('sabuk_city');
  const [selectedMonsterId, setSelectedMonsterId] = useState('b_zumaleader');
  const [monsterCount, setMonsterCount] = useState(1);
  const [dropSample, setDropSample] = useState<ReturnType<GameEngine['gmRollDropSample']>>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const filteredItems = useMemo(() => {
    const q = itemFilter.trim().toLowerCase();
    if (!q) return ALL_ITEMS;
    return ALL_ITEMS.filter((it) => it.name.toLowerCase().includes(q) || it.id.toLowerCase().includes(q));
  }, [itemFilter]);

  const giveEndgameKit = () => {
    const cls = snap.player.playerClass;
    engine.gmSetLevel(44);
    engine.gmLearnAllSkills();
    engine.gmAddGold(500000);
    if (cls === 'warrior') {
      ['wp_tulong', 'ar_tianmo', 'hm_shengzhan', 'nk_shengzhan', 'br_shengzhan', 'br_shengzhan', 'rg_shengzhan', 'rg_paralyze'].forEach((id) =>
        engine.gmGiveItem(id, 1, true)
      );
    } else if (cls === 'mage') {
      ['wp_shihun', 'ar_fashen', 'hm_fashen', 'nk_fashen', 'br_fashen', 'br_fashen', 'rg_fashen', 'rg_hushen'].forEach((id) =>
        engine.gmGiveItem(id, 1, true)
      );
    } else {
      ['wp_xiaoyao', 'ar_tianzun', 'hm_tianzun', 'nk_tianzun', 'br_tianzun', 'br_tianzun', 'rg_tianzun', 'rg_revive'].forEach((id) =>
        engine.gmGiveItem(id, 1, true)
      );
    }
    engine.gmGiveItem('sp_bless_oil', 5, false);
    engine.gmGiveItem('sp_woma_horn', 1, false);
  };

  return (
    <div className="mir-panel w-[min(560px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto border-[#9a6b2f]">
      <div className="mir-panel-header px-3.5 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-[#ffd43b] truncate pr-2">
          <Wrench className="w-4 h-4 text-[#ff9f43] shrink-0" />
          <span className="truncate">GM 开发者调试面板 (`)</span>
        </div>
        <button type="button" onClick={onClose} className="text-[#c4b294] hover:text-white cursor-pointer shrink-0" title="关闭 (Esc)">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 overflow-y-auto mir-scroll flex-1 min-h-0 text-xs">
        {/* Live Perf Bar */}
        <div className="grid grid-cols-5 gap-1.5 bg-[#0e0b08] border border-[#3a2d1d] p-2 text-center font-mono-num">
          <div>
            <div className="text-[10px] text-[#8c7b63]">FPS</div>
            <div className={snap.perf.fps >= 45 ? 'text-[#7ce8a8] font-bold' : 'text-[#ff9f43] font-bold'}>
              {snap.perf.fps}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[#8c7b63]">怪物</div>
            <div className="text-[#f0e6d2]">{snap.perf.monsterCount}</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8c7b63]">AI玩家</div>
            <div className="text-[#8fd3ff]">{snap.perf.aiCount}</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8c7b63]">掉落物</div>
            <div className="text-[#ffd43b]">{snap.perf.lootCount}</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8c7b63]">特效</div>
            <div className="text-[#e6a6ff]">{snap.perf.vfxCount}</div>
          </div>
        </div>

        {/* Isolated GM Debug Rate Multipliers (normal play is always 1x) */}
        <div className="bg-[#16110b] border border-[#614a28] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[#ffd43b] font-bold">1.76 数值倍率调试（正常模式恒为 1×）</span>
            <button
              type="button"
              onClick={() => engine.gmResetRatesToAuthentic()}
              className="mir-btn px-2 py-0.5 text-[10px] text-[#7ce8a8] cursor-pointer whitespace-nowrap"
            >
              恢复 1× 原版数值
            </button>
          </div>
          <div className="space-y-1.5 text-[11px]">
            {(
              [
                { key: 'expMult', label: '经验倍率', opts: [1, 2, 5, 10, 20] },
                { key: 'dropMult', label: '爆率倍率', opts: [1, 2, 5, 10, 20] },
                { key: 'goldMult', label: '金币倍率', opts: [1, 2, 5, 10, 20] },
                { key: 'bossRespawnMult', label: 'BOSS刷新', opts: [1, 2, 5, 15, 30] },
                { key: 'ecoSpeedMult', label: '生态速度', opts: [1, 2, 5, 10] },
              ] as const
            ).map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-2">
                <span className="text-[#c7b698] w-20 shrink-0">{row.label}</span>
                <div className="flex gap-1 flex-1 justify-end font-mono-num">
                  {row.opts.map((v) => {
                    const active = snap.gmRates[row.key] === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => engine.setGmRates({ [row.key]: v })}
                        className={`px-2 py-0.5 text-[10px] cursor-pointer whitespace-nowrap ${
                          active ? 'mir-btn-primary font-bold' : 'mir-btn text-[#bfb094]'
                        }`}
                      >
                        {v}×
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#362819]">
            <button
              type="button"
              onClick={() => engine.gmRespawnAllBosses()}
              className="mir-btn py-1 text-[11px] text-[#ff9f43] font-bold cursor-pointer whitespace-nowrap"
            >
              立即刷新全部 BOSS
            </button>
            <button
              type="button"
              onClick={() => engine.gmSimulateEconomyBurst(5)}
              className="mir-btn py-1 text-[11px] text-[#8fd3ff] font-bold cursor-pointer whitespace-nowrap"
            >
              推进 5 轮 AI 生态与行情
            </button>
          </div>
        </div>

        {/* Character Quick Boost */}
        <div className="bg-[#14100b] border border-[#3a2d1d] p-2.5 space-y-2">
          <div className="text-[#f2d694] font-bold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#ffd43b]" />
            角色属性与技能
          </div>
          <div className="flex flex-wrap gap-1.5 items-center">
            <span className="text-[#a8967a]">等级</span>
            <input
              type="number"
              min={1}
              max={MAX_LEVEL}
              value={lvInput}
              onChange={(e) => setLvInput(e.target.value)}
              className="w-16 bg-[#0c0907] border border-[#4a3a26] px-2 py-1 font-mono-num text-[#ffd43b]"
            />
            <button
              type="button"
              onClick={() => engine.gmSetLevel(Math.max(1, Math.min(MAX_LEVEL, parseInt(lvInput, 10) || 1)))}
              className="mir-btn px-2.5 py-1 cursor-pointer whitespace-nowrap"
            >
              设置等级
            </button>
            <button
              type="button"
              onClick={() => engine.gmAddGold(100000)}
              className="mir-btn px-2.5 py-1 cursor-pointer text-[#ffd43b] whitespace-nowrap"
            >
              +10万金币
            </button>
            <button
              type="button"
              onClick={() => engine.gmAddGold(1000000)}
              className="mir-btn px-2.5 py-1 cursor-pointer text-[#ffd43b] whitespace-nowrap"
            >
              +100万
            </button>
            <button
              type="button"
              onClick={() => engine.gmLearnAllSkills()}
              className="mir-btn px-2.5 py-1 cursor-pointer text-[#8fd3ff] whitespace-nowrap"
            >
              全技能Lv.3
            </button>
            <button
              type="button"
              onClick={() => engine.gmFullRestore()}
              className="mir-btn px-2.5 py-1 cursor-pointer text-[#7ce8a8] whitespace-nowrap"
            >
              满血蓝/清PK
            </button>
          </div>
          <button
            type="button"
            onClick={giveEndgameKit}
            className="mir-btn-primary w-full py-1.5 font-bold cursor-pointer"
          >
            一键发放本职业44级赤月极品神装 + 特戒 + 满级技能
          </button>
        </div>

        {/* Item Spawner */}
        <div className="bg-[#14100b] border border-[#3a2d1d] p-2.5 space-y-2">
          <div className="text-[#f2d694] font-bold">刷取装备 / 道具 / 技能书</div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={itemFilter}
              onChange={(e) => {
                setItemFilter(e.target.value);
                const first = ALL_ITEMS.find(
                  (it) =>
                    it.name.toLowerCase().includes(e.target.value.toLowerCase()) ||
                    it.id.toLowerCase().includes(e.target.value.toLowerCase())
                );
                if (first) setSelectedItemId(first.id);
              }}
              placeholder="搜索物品名..."
              className="w-32 bg-[#0c0907] border border-[#4a3a26] px-2 py-1 text-[#f0e6d2]"
            />
            <select
              value={selectedItemId}
              onChange={(e) => setSelectedItemId(e.target.value)}
              className="flex-1 min-w-0 bg-[#0c0907] border border-[#4a3a26] px-2 py-1 text-[#f0e6d2]"
            >
              {filteredItems.map((it) => (
                <option key={it.id} value={it.id} style={{ color: RARITY_COLORS[it.rarity] }}>
                  {it.name} (Lv.{it.reqLevel})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={20}
              value={itemCount}
              onChange={(e) => setItemCount(Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1)))}
              className="w-12 bg-[#0c0907] border border-[#4a3a26] px-1.5 py-1 font-mono-num text-center"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-[#56e088] cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={forceExtreme}
                  onChange={(e) => setForceExtreme(e.target.checked)}
                  className="accent-[#56e088]"
                />
                必定极品
              </label>
              {forceExtreme && (
                <select
                  value={forcePoints}
                  onChange={(e) => setForcePoints(parseInt(e.target.value, 10) || 0)}
                  className="bg-[#0c0907] border border-[#4a3a26] px-1.5 py-0.5 text-[11px] font-mono-num text-[#66f0a8]"
                >
                  <option value={0}>按真实权重随机</option>
                  <option value={1}>+1 小极品</option>
                  <option value={2}>+2 小极品</option>
                  <option value={3}>+3 大极品</option>
                  <option value={4}>+4 罕见大极品</option>
                  <option value={5}>+5 传世神品</option>
                  <option value={6}>+6 巅峰神品</option>
                </select>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                engine.gmGiveItem(
                  selectedItemId,
                  itemCount,
                  forceExtreme,
                  forceExtreme && forcePoints > 0 ? forcePoints : undefined
                )
              }
              className="mir-btn-primary px-3 py-1 font-bold cursor-pointer whitespace-nowrap"
            >
              发放至背包
            </button>
          </div>
        </div>

        {/* Teleport & Monster Spawn */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-[#14100b] border border-[#3a2d1d] p-2.5 space-y-2">
            <div className="text-[#f2d694] font-bold flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-[#8fd3ff]" />
              免费传送地图 ({ALL_MAPS.length})
            </div>
            <select
              value={selectedMapId}
              onChange={(e) => setSelectedMapId(e.target.value)}
              className="w-full bg-[#0c0907] border border-[#4a3a26] px-2 py-1 text-[#f0e6d2]"
            >
              {ALL_MAPS.map((m) => (
                <option key={m.id} value={m.id}>
                  [{REGION_LABELS[m.region]}] {m.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => engine.teleportToMap(selectedMapId, undefined, undefined, 0)}
              className="mir-btn w-full py-1 font-bold cursor-pointer"
            >
              立即传送
            </button>
          </div>

          <div className="bg-[#14100b] border border-[#3a2d1d] p-2.5 space-y-2">
            <div className="text-[#f2d694] font-bold flex items-center gap-1">
              <Swords className="w-3.5 h-3.5 text-[#f28b82]" />
              召唤怪物 / BOSS
            </div>
            <div className="flex gap-1">
              <select
                value={selectedMonsterId}
                onChange={(e) => setSelectedMonsterId(e.target.value)}
                className="flex-1 min-w-0 bg-[#0c0907] border border-[#4a3a26] px-1.5 py-1 text-[#f0e6d2]"
              >
                {ALL_MONSTERS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.tier === 'boss' ? '[BOSS] ' : m.tier === 'elite' ? '[精英] ' : ''}
                    {m.name} (Lv.{m.level})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={15}
                value={monsterCount}
                onChange={(e) => setMonsterCount(Math.max(1, Math.min(15, parseInt(e.target.value, 10) || 1)))}
                className="w-11 bg-[#0c0907] border border-[#4a3a26] px-1 py-1 font-mono-num text-center"
              />
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => engine.gmSpawnMonster(selectedMonsterId, monsterCount)}
                className="mir-btn py-1 font-bold text-[#f28b82] cursor-pointer whitespace-nowrap"
              >
                在身旁刷出
              </button>
              <button
                type="button"
                onClick={() => setDropSample(engine.gmRollDropSample(selectedMonsterId, 500))}
                className="mir-btn py-1 font-bold text-[#ffd43b] cursor-pointer whitespace-nowrap"
              >
                500次爆率抽检
              </button>
            </div>
          </div>
        </div>

        {dropSample && (
          <div className="bg-[#0f0c08] border border-[#5a452a] p-2.5 text-[11px] space-y-1 font-mono-num">
            <div className="flex items-center justify-between">
              <span className="font-sans font-bold text-[#f2d694]">
                【{dropSample.monsterName}】{dropSample.trials} 次真实掉落抽检（当前爆率 {snap.gmRates.dropMult}×）
              </span>
              <button
                type="button"
                onClick={() => setDropSample(null)}
                className="text-[10px] font-sans text-[#8c7b63] hover:text-white cursor-pointer"
              >
                收起
              </button>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px]">
              <span className="text-[#e6d5b8]">装备总计 {dropSample.totalEquip}</span>
              <span className="text-[#66f0a8]">极品(+1~3) {dropSample.extreme1to3}</span>
              <span className="text-[#ff6bd6]">大极品(+4+) {dropSample.extreme4plus}</span>
              <span className="text-[#8fd3ff]">沃玛/祖玛 {dropSample.rareCount}</span>
              <span className="text-[#ffd43b]">赤月/神器 {dropSample.topCount}</span>
            </div>
            {dropSample.sampleHighlights.length > 0 && (
              <div className="text-[10px] font-sans text-[#ffd43b] truncate">
                代表产出：{dropSample.sampleHighlights.join(' · ')}
              </div>
            )}
          </div>
        )}

        {/* Sabuk Siege Controls */}
        <div className="bg-[#1a120c] border border-[#6e4c28] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[#ffd43b] font-bold flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5" />
              沙巴克攻城战控制
            </span>
            <span className="text-[11px] text-[#cfbe9e]">{snap.siege.phaseLabel}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {([5, 15, 30] as SiegeDurationMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => engine.startSiegeNow(true, m)}
                className={`py-1 text-[11px] font-mono-num font-bold cursor-pointer whitespace-nowrap ${
                  snap.siege.durationMode === m ? 'mir-btn-primary' : 'mir-btn text-[#e6cf9c]'
                }`}
              >
                开启 {m} 分钟攻城
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => engine.startSiegeNow(true)}
              className="mir-btn-primary py-1 font-bold cursor-pointer whitespace-nowrap"
            >
              开战并传送
            </button>
            <button
              type="button"
              onClick={() => engine.advanceSiegePhaseGm()}
              disabled={!snap.siege.active}
              className="mir-btn py-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              推进阶段
            </button>
            <button
              type="button"
              onClick={() => engine.damageSabukGate(10000, 'GM攻城槌')}
              disabled={!snap.siege.active || snap.siege.gateBroken}
              className="mir-btn py-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              城门-1万血
            </button>
            <button
              type="button"
              onClick={() => engine.finishSiege()}
              disabled={!snap.siege.active}
              className="mir-btn py-1 text-[#ff9f43] cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              立即结算
            </button>
          </div>
        </div>

        {/* Reset Save with inline two-step confirm */}
        <div className="flex items-center justify-between border-t border-[#3a2d1d] pt-2">
          <span className="text-[11px] text-[#8c7b63]">清空全部本地角色存档（不可撤销）</span>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="mir-btn px-3 py-1 text-[#f28b82] cursor-pointer whitespace-nowrap"
            >
              重置全部存档
            </button>
          ) : (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="mir-btn px-2.5 py-1 cursor-pointer whitespace-nowrap"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  engine.gmResetAllSaves();
                  onResetComplete();
                }}
                className="bg-[#7f1d1d] border border-[#ef4444] text-white px-2.5 py-1 font-bold cursor-pointer whitespace-nowrap"
              >
                确认清空
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
