import React, { useState } from 'react';
import { HudSnapshot, ItemInstance, MapRegion, SiegeDurationMode } from '../game/types';
import { ALL_MAPS, MAPS, REGION_LABELS } from '../game/config/maps';
import { getDisplayItemName, getItemSellPrice, getRepairCost, ITEMS, RARITY_COLORS } from '../game/config/items';
import { CLASS_NAMES, QUESTS } from '../game/config/quests';
import { MONSTERS } from '../game/config/monsters';
import { getItemIconUrl } from '../game/systems/textures';
import { DURATION_PRESETS, getGuildStrategy, STRATEGY_META } from '../game/systems/siegeTactics';
import { getHighValueTradeInfo, HighValueTradeInfo } from '../game/systems/equipmentEval';
import { GameEngine } from '../game/engine/GameEngine';
import { TooltipCallbacks } from './CorePanels';
import { X, Crown, Swords, Shield, MapPin, Coins, Wrench, Lock, AlertTriangle } from 'lucide-react';

// ==================== 行会与沙巴克攻城面板 (G) ====================
export const GuildPanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
  onOpenSiege?: () => void;
}> = ({ snap, engine, onClose, onOpenSiege }) => {
  const [tab, setTab] = useState<'overview' | 'list' | 'siege' | 'create'>(
    snap.player.guildId ? 'overview' : 'siege'
  );
  const [newGuildName, setNewGuildName] = useState('');
  const [guildChatInput, setGuildChatInput] = useState('');

  const myGuild = engine.getGuild(snap.player.guildId);
  const ownerGuild = engine.getGuild(snap.siege.ownerGuildId);
  const sortedGuilds = [...snap.player.guilds].sort((a, b) => b.kills - a.kills);
  const hasHorn = engine.countItem('sp_woma_horn') >= 1;

  return (
    <div className="mir-panel w-[min(580px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto">
      <div className="mir-panel-header px-3.5 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-[#f2d694] truncate pr-2">
          <Crown className="w-4 h-4 text-[#ffd43b] shrink-0" />
          <span className="truncate">行会与沙巴克攻城 (G)</span>
        </div>
        <button type="button" onClick={onClose} className="text-[#c4b294] hover:text-white cursor-pointer shrink-0" title="关闭 (Esc)">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#403220] bg-[#16110c] px-2 pt-1.5 gap-1 shrink-0 overflow-x-auto">
        {[
          { id: 'siege', label: '沙巴克攻城' },
          { id: 'overview', label: '我的行会' },
          { id: 'list', label: '行会排行/外交' },
          { id: 'create', label: '创建行会' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 text-xs font-bold border-t border-x cursor-pointer whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'bg-[#261d14] border-[#8c6b3a] text-[#f7e3b5]'
                : 'bg-transparent border-transparent text-[#b8a586] hover:text-[#f0e4cc]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="p-4 overflow-y-auto mir-scroll flex-1 min-h-0">
        {tab === 'siege' && (
          <div className="space-y-3">
            <div className="p-3.5 bg-[#1a120c] border border-[#6e4c28]">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <div className="text-xs text-[#a8967a]">当前沙巴克占领行会</div>
                  <div className="font-display font-bold text-xl text-[#ffd43b] flex items-center gap-2">
                    {ownerGuild?.name || '铁血盟'}
                    <span className="text-xs text-[#d6c3a3] font-normal">
                      城主：{ownerGuild?.leaderName || '铁血战魂'}
                    </span>
                  </div>
                </div>
                <div className="text-right font-mono-num">
                  <div className="text-xs text-[#a8967a]">沙城税收国库</div>
                  <div className="text-sm text-[#ffd43b]">{snap.siege.taxPool.toLocaleString()} 金币</div>
                </div>
              </div>
              <div className="text-xs text-[#cfbe9e] border-t border-[#3b2c1c] pt-2 flex flex-wrap justify-between gap-2">
                <span>状态：{snap.siege.phaseLabel}</span>
                <span className="font-mono-num">
                  城门耐久：{snap.siege.gateHp}/{snap.siege.gateMaxHp}
                </span>
              </div>
            </div>

            <div className="text-xs text-[#bfb094] leading-relaxed bg-[#120e0a] border border-[#33271a] p-3">
              <div className="text-[#f2d694] font-bold mb-1">攻城六阶段流程</div>
              <div>1. 准备阶段 → 2. 城外集结 → 3. 城门攻防 (正门破城或东郊秘密通道奇袭) → 4. 城内巷战 → 5. 皇宫争夺 → 6. 攻城结算！</div>
              <div className="mt-1.5 text-[#7ce8a8]">
                霸主权益：专属沙巴克称号、攻击/魔法/道术上限+2、生命+30、沙城商铺全线8折、税收分红。
              </div>
            </div>

            {/* 5 / 15 / 30 min test duration selector */}
            <div className="bg-[#120e0a] border border-[#3d2e1e] p-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#d6c3a3]">测试赛制时长：</span>
              <div className="flex items-center gap-1.5">
                {([5, 15, 30] as SiegeDurationMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={snap.siege.active}
                    onClick={() => engine.setSiegeDurationMode(m)}
                    title={DURATION_PRESETS[m].desc}
                    className={`px-2.5 py-1 text-xs font-mono-num border cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      snap.siege.durationMode === m
                        ? 'bg-[#3c2712] border-[#d99b38] text-[#ffd43b] font-bold'
                        : 'bg-[#1c150e] border-[#443422] text-[#a8967a] hover:text-[#f2e2c2]'
                    }`}
                  >
                    {m}分钟
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  engine.startSiegeNow(true, snap.siege.durationMode);
                  onClose();
                }}
                className="mir-btn mir-btn-primary py-2.5 text-sm font-display font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Swords className="w-4 h-4" />
                开启{snap.siege.durationMode}分钟攻城并传送
              </button>
              {onOpenSiege ? (
                <button
                  type="button"
                  onClick={onOpenSiege}
                  className="mir-btn py-2.5 text-sm font-bold text-[#ffd43b] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Shield className="w-4 h-4" />
                  打开攻城指挥室 (V)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    engine.teleportToMap('sabuk_city', 36, 55);
                    onClose();
                  }}
                  className="mir-btn py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MapPin className="w-4 h-4" />
                  直接前往沙巴克城外
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  engine.teleportToMap('sabuk_secret', 8, 24);
                  onClose();
                }}
                className="mir-btn py-2 text-xs text-[#c5a3ff] cursor-pointer"
              >
                潜入东郊秘密通道
              </button>
              <button
                type="button"
                onClick={() => {
                  engine.teleportToMap('sabuk_palace', 20, 27);
                  onClose();
                }}
                className="mir-btn py-2 text-xs cursor-pointer"
              >
                直入沙巴克皇宫
              </button>
              <button
                type="button"
                onClick={() => {
                  engine.teleportToMap('sabuk_city', 36, 55);
                  onClose();
                }}
                className="mir-btn py-2 text-xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                前往沙巴克城外
              </button>
              <button
                type="button"
                onClick={() => engine.claimSabukTax()}
                disabled={!engine.isSabukOwnerMember()}
                className="mir-btn py-2 text-xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5 text-[#ffd43b]" />
                领取沙城税收分红
              </button>
            </div>
            {snap.siege.active && (
              <div className="flex items-center justify-between text-xs pt-1 text-[#ff9f43]">
                <span>参战AI战法道：{snap.siege.activeAiCount} / 目标 {snap.siege.targetAiCount}</span>
                <button
                  type="button"
                  onClick={() => engine.finishSiege()}
                  className="mir-btn px-2.5 py-1 text-xs cursor-pointer"
                >
                  提前结算攻城
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'overview' && (
          myGuild ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between bg-[#16110c] border border-[#4a3a26] p-3">
                <div>
                  <div className="font-display font-bold text-lg" style={{ color: myGuild.color }}>
                    [{myGuild.name}]
                  </div>
                  <div className="text-xs text-[#a8967a]">
                    会长：{myGuild.leaderName} · 成员：{myGuild.members.length}人 · 战功击杀：{myGuild.kills}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => engine.registerSiege()}
                    className="mir-btn px-2.5 py-1 text-xs cursor-pointer"
                  >
                    {myGuild.siegeRegistered ? '已报名攻沙' : '报名攻沙'}
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.leaveGuild()}
                    className="mir-btn px-2.5 py-1 text-xs text-[#e88878] cursor-pointer"
                  >
                    退出行会
                  </button>
                </div>
              </div>
              <div className="text-xs text-[#cfbe9e] bg-[#110d09] border border-[#33271a] p-2.5">
                公告：{myGuild.notice}
              </div>

              <div className="border border-[#3a2d1d] bg-[#100c09] max-h-[175px] overflow-y-auto mir-scroll">
                <table className="w-full text-xs">
                  <thead className="bg-[#1f1710] text-[#b8a382] sticky top-0">
                    <tr>
                      <th className="text-left px-2.5 py-1.5">成员</th>
                      <th className="text-left px-2 py-1.5">职业</th>
                      <th className="text-right px-2 py-1.5">等级</th>
                      <th className="text-center px-2 py-1.5">职位</th>
                      <th className="text-right px-2.5 py-1.5">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myGuild.members.map((m) => (
                      <tr key={m.id} className="border-t border-[#261d14]">
                        <td className="px-2.5 py-1.5 text-[#f0e6d2]">
                          {m.name} {m.isPlayer && <span className="text-[#ffd43b]">(你)</span>}
                        </td>
                        <td className="px-2 py-1.5 text-[#b8a382]">{CLASS_NAMES[m.playerClass]}</td>
                        <td className="px-2 py-1.5 text-right font-mono-num">{m.level}</td>
                        <td className="px-2 py-1.5 text-center">
                          <span className={m.role === 'leader' ? 'text-[#ffd43b]' : m.role === 'vice' ? 'text-[#7ec8ff]' : 'text-[#a8967a]'}>
                            {m.role === 'leader' ? '会长' : m.role === 'vice' ? '副会长' : '成员'}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 text-right">
                          {snap.player.guildRole === 'leader' && !m.isPlayer ? (
                            <button
                              type="button"
                              onClick={() => engine.setMemberRole(m.id, m.role === 'vice' ? 'member' : 'vice')}
                              className="text-[11px] text-[#d9b25f] hover:underline cursor-pointer"
                            >
                              {m.role === 'vice' ? '降为成员' : '升副会长'}
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#7a6b55]">{m.online ? '在线' : '离线'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Quick Guild Chat */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!guildChatInput.trim()) return;
                  engine.sendPlayerChat('guild', guildChatInput);
                  setGuildChatInput('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={guildChatInput}
                  onChange={(e) => setGuildChatInput(e.target.value)}
                  placeholder="发送行会频道消息..."
                  className="flex-1 px-2.5 py-1.5 text-xs bg-[#0b0907] border border-[#4a3a26] text-[#f2ead8] focus:outline-none focus:border-[#d9ab57]"
                />
                <button type="submit" className="mir-btn px-3 py-1.5 text-xs cursor-pointer">
                  发送
                </button>
              </form>
            </div>
          ) : (
            <div className="text-center py-8 space-y-3">
              <Shield className="w-10 h-10 text-[#6b5435] mx-auto" />
              <div className="text-sm text-[#cfbe9e]">你当前尚未加入任何行会</div>
              <div className="flex justify-center gap-2">
                {snap.player.guilds.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => engine.joinGuild(g.id)}
                    className="mir-btn px-3 py-1.5 text-xs cursor-pointer"
                    style={{ color: g.color }}
                  >
                    加入【{g.name}】
                  </button>
                ))}
              </div>
            </div>
          )
        )}

        {tab === 'list' && (
          <div className="space-y-2.5">
            {sortedGuilds.map((g, i) => {
              const isMine = g.id === snap.player.guildId;
              const isOwner = g.id === snap.siege.ownerGuildId;
              const isAlly = myGuild?.allies.includes(g.id);
              const isEnemy = myGuild?.enemies.includes(g.id);
              return (
                <div key={g.id} className="p-3 bg-[#15100b] border border-[#423422] flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-xs text-[#9e8d72]">#{i + 1}</span>
                      <span className="font-display font-bold text-base" style={{ color: g.color }}>
                        {g.name}
                      </span>
                      {isOwner && <span className="text-[11px] text-[#ffd43b]">★沙巴克霸主</span>}
                      {isAlly && <span className="text-[11px] text-[#7ce8a8]">同盟</span>}
                      {isEnemy && <span className="text-[11px] text-[#ff6b6b]">敌对</span>}
                    </div>
                    <div className="text-xs text-[#9e8d72] mt-0.5 font-mono-num">
                      会长：{g.leaderName} · 策略：{STRATEGY_META[getGuildStrategy(g)].label} · 攻城编制：{g.rosterSize || 24}人 · 击杀：{g.kills}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isMine ? (
                      <>
                        <button
                          type="button"
                          onClick={() => engine.joinGuild(g.id)}
                          className="mir-btn px-2.5 py-1 text-xs cursor-pointer"
                        >
                          加入
                        </button>
                        {myGuild && (
                          <>
                            <button
                              type="button"
                              onClick={() => engine.toggleGuildDiplomacy(g.id, 'ally')}
                              className="mir-btn px-2 py-1 text-[11px] text-[#7ce8a8] cursor-pointer"
                            >
                              {isAlly ? '解盟' : '结盟'}
                            </button>
                            <button
                              type="button"
                              onClick={() => engine.toggleGuildDiplomacy(g.id, 'enemy')}
                              className="mir-btn px-2 py-1 text-[11px] text-[#ff7676] cursor-pointer"
                            >
                              {isEnemy ? '停战' : '宣战'}
                            </button>
                          </>
                        )}
                      </>
                    ) : (
                      <span className="text-xs text-[#ffd43b]">本行会</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'create' && (
          <div className="space-y-3 max-w-md mx-auto py-3">
            <div className="text-sm font-display font-bold text-[#f2d694]">自立门户 · 创立行会</div>
            <div className="text-xs text-[#bfb094] space-y-1 bg-[#120e0a] border border-[#3a2d1d] p-3">
              <div className={hasHorn ? 'text-[#7ce8a8]' : 'text-[#ff7676]'}>
                • 沃玛号角 ×1（当前：{engine.countItem('sp_woma_horn')}）— 沃玛教主掉落
              </div>
              <div className={snap.player.gold >= 100000 ? 'text-[#7ce8a8]' : 'text-[#ff7676]'}>
                • 建会资金：100,000 金币（当前：{snap.player.gold.toLocaleString()}）
              </div>
            </div>
            <input
              type="text"
              maxLength={10}
              value={newGuildName}
              onChange={(e) => setNewGuildName(e.target.value)}
              placeholder="输入新行会名称 (2-10字)"
              className="w-full px-3 py-2 text-sm bg-[#0b0907] border border-[#59442a] text-[#f2ead8] focus:outline-none focus:border-[#d9ab57]"
            />
            <button
              type="button"
              onClick={() => {
                if (engine.createGuild(newGuildName)) {
                  setNewGuildName('');
                  setTab('overview');
                }
              }}
              className="mir-btn mir-btn-primary w-full py-2.5 text-sm font-bold cursor-pointer"
            >
              吹响沃玛号角 · 创立行会
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// ==================== 玛法大陆世界地图 (M) ====================
export const WorldMapPanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
}> = ({ snap, engine, onClose }) => {
  const [region, setRegion] = useState<MapRegion | 'all'>('all');
  const [selectedMapId, setSelectedMapId] = useState<string>(snap.mapConfig.id);
  const selected = MAPS[selectedMapId] || snap.mapConfig;
  const hasTeleRing = snap.stats.activeEffects.includes('teleport');
  const fee = hasTeleRing ? 0 : selected.region === 'starter' ? 0 : selected.region === 'mid' ? 500 : 1200;

  const filtered = region === 'all' ? ALL_MAPS : ALL_MAPS.filter((m) => m.region === region);

  return (
    <div className="mir-panel w-[min(780px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto">
      <div className="mir-panel-header px-4 py-2 flex items-center justify-between shrink-0">
        <span className="font-display font-bold text-sm text-[#f2d694] truncate pr-2">
          玛法大陆舆图 (共 {ALL_MAPS.length} 张地图 · M)
        </span>
        <button type="button" onClick={onClose} className="text-[#c4b294] hover:text-white cursor-pointer shrink-0" title="关闭 (Esc)">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 flex-1 min-h-0 overflow-y-auto md:overflow-hidden">
        {/* Interactive Continent Map */}
        <div className="md:col-span-7 p-3 border-b md:border-b-0 md:border-r border-[#3a2d1d] flex flex-col min-h-[280px]">
          <div className="flex flex-wrap gap-1 mb-2">
            {(['all', 'starter', 'mid', 'high', 'siege'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRegion(r)}
                className={`px-2.5 py-1 text-xs border cursor-pointer ${
                  region === r
                    ? 'bg-[#3b2c1a] border-[#d9ab57] text-[#fff2cc]'
                    : 'bg-[#14100b] border-[#3a2d1d] text-[#a8967a] hover:text-white'
                }`}
              >
                {r === 'all' ? '全大陆' : REGION_LABELS[r]}
              </button>
            ))}
          </div>

          <div
            className="relative flex-1 min-h-[340px] border border-[#59442a] overflow-hidden"
            style={{
              background:
                'radial-gradient(circle at 22% 62%, #2c3a20 0%, transparent 40%), radial-gradient(circle at 58% 44%, #4f3f26 0%, transparent 45%), radial-gradient(circle at 12% 20%, #3a1d20 0%, transparent 32%), radial-gradient(circle at 86% 80%, #1a3342 0%, transparent 34%), #17120c',
            }}
          >
            {/* Portal connection lines */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-35">
              {ALL_MAPS.map((m) =>
                m.portals.map((p) => {
                  const t = MAPS[p.targetMapId];
                  if (!t || m.id > t.id) return null;
                  return (
                    <line
                      key={`${m.id}_${t.id}_${p.id}`}
                      x1={`${m.worldPos.x}%`}
                      y1={`${m.worldPos.y}%`}
                      x2={`${t.worldPos.x}%`}
                      y2={`${t.worldPos.y}%`}
                      stroke="#b8985e"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                  );
                })
              )}
            </svg>

            {filtered.map((m) => {
              const isCur = m.id === snap.mapConfig.id;
              const isSel = m.id === selected.id;
              const dotCol =
                m.region === 'siege'
                  ? '#ff5238'
                  : m.isTown
                  ? '#ffd43b'
                  : m.region === 'high'
                  ? '#c58af9'
                  : m.region === 'mid'
                  ? '#ff9f43'
                  : '#7ce8a8';
              // Skip overlapping intermediate dungeon labels unless selected
              const compactFloor = (m.id.startsWith('stone_tomb_') || m.id.startsWith('zuma_temple_')) && !m.id.endsWith('_1') && !m.id.endsWith('_7');
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMapId(m.id)}
                  style={{ left: `${m.worldPos.x}%`, top: `${m.worldPos.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer group ${isSel ? 'z-20' : 'z-10'}`}
                  title={`${m.name} (${m.recommendedLevel})`}
                >
                  <div
                    className={`w-2.5 h-2.5 border ${isCur ? 'scale-150 border-white' : isSel ? 'scale-125 border-[#ffd43b]' : 'border-black'}`}
                    style={{ backgroundColor: dotCol }}
                  />
                  {(!compactFloor || isSel || isCur) && (
                    <span className={`block text-[10px] whitespace-nowrap mir-text-shadow -mt-0.5 ${isCur ? 'text-[#ffd43b] font-bold' : 'text-[#e8dcc4]'}`}>
                      {m.name.replace('(蜈蚣洞)', '').replace('(猪七)', '')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Map Detail & List */}
        <div className="md:col-span-5 p-3 flex flex-col justify-between bg-[#120e0a] min-h-0">
          <div className="space-y-2 overflow-y-auto mir-scroll pr-1 flex-1">
            <div className="p-2.5 bg-[#1b150e] border border-[#5c462b]">
              <div className="flex items-baseline justify-between">
                <span className="font-display font-bold text-base text-[#f2d694]">{selected.name}</span>
                <span className="text-[11px] text-[#c9ae7a]">{selected.recommendedLevel}</span>
              </div>
              <p className="text-xs text-[#bfb094] mt-1 leading-snug">{selected.description}</p>
              {selected.spawns.length > 0 && (
                <div className="mt-2 text-[11px] text-[#a8967a]">
                  刷新怪物：
                  {Array.from(new Set(selected.spawns.map((s) => MONSTERS[s.monsterId]?.name).filter(Boolean))).join('、')}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  const tx = selected.id === 'sabuk_city' ? 36 : selected.safeZones[0]?.x ?? Math.floor(selected.width / 2);
                  const ty = selected.id === 'sabuk_city' ? 55 : selected.safeZones[0]?.y ?? Math.floor(selected.height / 2);
                  engine.teleportToMap(selected.id, tx, ty, fee);
                  onClose();
                }}
                className="mir-btn mir-btn-primary w-full py-2 mt-2.5 text-xs font-bold cursor-pointer"
              >
                {selected.id === snap.mapConfig.id
                  ? '已在当前地图'
                  : fee === 0
                  ? hasTeleRing
                    ? '传送戒指 · 免费瞬移'
                    : '免费传送至此地图'
                  : `驿站传送 (${fee} 金币)`}
              </button>
            </div>

            <div className="text-[11px] text-[#9e8d72] pt-1">快速选择列表：</div>
            <div className="grid grid-cols-2 gap-1">
              {filtered.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMapId(m.id)}
                  className={`px-2 py-1 text-left text-[11px] truncate border cursor-pointer ${
                    m.id === selected.id
                      ? 'bg-[#332516] border-[#d9ab57] text-[#fff0cc]'
                      : m.id === snap.mapConfig.id
                      ? 'bg-[#211a12] border-[#7ce8a8] text-[#7ce8a8]'
                      : 'bg-[#14100b] border-[#2e2418] text-[#c7b79b] hover:border-[#6e5635]'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==================== NPC 交互弹窗 ====================
export const NpcDialog: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  tt: TooltipCallbacks;
  onOpenGuild: () => void;
}> = ({ snap, engine, tt, onOpenGuild }) => {
  const npc = snap.activeNpc;
  const [subTab, setSubTab] = useState<'buy' | 'sell'>('buy');
  const [sellNotice, setSellNotice] = useState<string | null>(null);
  const [pendingSellConfirm, setPendingSellConfirm] = useState<{
    slotIdx: number;
    item: ItemInstance;
    info: HighValueTradeInfo;
  } | null>(null);

  if (!npc) return null;

  const isShop = npc.role === 'weapon' || npc.role === 'armor' || npc.role === 'potion' || npc.role === 'grocer' || npc.role === 'book';
  const canRepair = npc.role === 'weapon' || npc.role === 'armor';
  const normalRepairCost = Object.values(snap.player.equipment).reduce((a, e) => a + (e ? getRepairCost(e, false) : 0), 0);
  const specRepairCost = Object.values(snap.player.equipment).reduce((a, e) => a + (e ? getRepairCost(e, true) : 0), 0);

  const veteranRoutes = [
    { id: 'ginkgo_valley', x: 26, y: 26, fee: 0 },
    { id: 'border_village', x: 25, y: 25, fee: 0 },
    { id: 'biqi_city', x: 28, y: 28, fee: 200 },
    { id: 'biqi_mine', x: 8, y: 24, fee: 400 },
    { id: 'woma_temple', x: 8, y: 24, fee: 600 },
    { id: 'fengmo_valley', x: 24, y: 26, fee: 600 },
    { id: 'mengzhong_town', x: 28, y: 26, fee: 500 },
    { id: 'death_valley', x: 8, y: 24, fee: 800 },
    { id: 'stone_tomb_1', x: 8, y: 24, fee: 800 },
    { id: 'zuma_temple_1', x: 8, y: 24, fee: 1000 },
    { id: 'bairimen', x: 24, y: 25, fee: 1000 },
    { id: 'cangyue_island', x: 24, y: 28, fee: 1200 },
    { id: 'sabuk_city', x: 36, y: 55, fee: 500 },
  ];

  const close = () => {
    tt.onLeaveItem();
    engine.closeNpc();
  };

  return (
    <div className="mir-panel w-[min(520px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto relative">
      <div className="mir-panel-header px-3.5 py-2 flex items-center justify-between shrink-0">
        <span className="font-display font-bold text-sm text-[#f2d694] truncate pr-2">
          {npc.name} · <span className="text-xs text-[#d4bc8c] font-normal">{npc.title}</span>
        </span>
        <button type="button" onClick={close} className="text-[#c4b294] hover:text-white cursor-pointer shrink-0" title="关闭 (Esc)">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 overflow-y-auto mir-scroll flex-1 min-h-0 space-y-3">
        <div className="p-3 bg-[#110d09] border border-[#3a2d1d] text-xs text-[#ece0c6] leading-relaxed">
          “{npc.greeting}”
        </div>

        {/* Shop UI */}
        {isShop && npc.shopItems && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setSubTab('buy')}
                  className={`px-3 py-1 text-xs border cursor-pointer ${
                    subTab === 'buy' ? 'bg-[#3b2c1a] border-[#d9ab57] text-[#fff2cc]' : 'bg-[#14100b] border-[#3a2d1d] text-[#a8967a]'
                  }`}
                >
                  购买货物
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('sell')}
                  className={`px-3 py-1 text-xs border cursor-pointer ${
                    subTab === 'sell' ? 'bg-[#3b2c1a] border-[#d9ab57] text-[#fff2cc]' : 'bg-[#14100b] border-[#3a2d1d] text-[#a8967a]'
                  }`}
                >
                  出售背包物品
                </button>
              </div>
              <span className="text-xs font-mono-num text-[#ffd43b]">
                金币：{snap.player.gold.toLocaleString()}
              </span>
            </div>

            {subTab === 'buy' ? (
              <div className="space-y-1.5 max-h-[260px] overflow-y-auto mir-scroll pr-1">
                {npc.shopItems.map((cid) => {
                  const cfg = ITEMS[cid];
                  if (!cfg) return null;
                  const price = engine.getShopPrice(cid);
                  return (
                    <div
                      key={cid}
                      onMouseEnter={(e) => tt.onHoverItem(null, e, cid, { label: '售价', value: price })}
                      onMouseMove={(e) => tt.onHoverItem(null, e, cid, { label: '售价', value: price })}
                      onMouseLeave={tt.onLeaveItem}
                      className="flex items-center justify-between gap-2 p-2 bg-[#16110c] border border-[#3a2d1d] hover:border-[#7a603b]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 mir-slot flex items-center justify-center shrink-0">
                          <img src={getItemIconUrl(cfg.iconKey, cfg.iconColor)} alt={cfg.name} className="w-6 h-6" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate" style={{ color: RARITY_COLORS[cfg.rarity] }}>
                            {cfg.name}
                          </div>
                          <div className="text-[11px] font-mono-num text-[#ffd43b]">
                            {price.toLocaleString()} 金币
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => engine.buyItem(cid, 1)}
                          className="mir-btn px-2.5 py-1 text-xs cursor-pointer"
                        >
                          买1
                        </button>
                        {cfg.stackable && (
                          <button
                            type="button"
                            onClick={() => engine.buyItem(cid, 10)}
                            className="mir-btn px-2 py-1 text-xs cursor-pointer"
                          >
                            买10
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                {sellNotice && (
                  <div
                    data-testid="npc-sell-notice"
                    className="px-2.5 py-1.5 bg-[#291212] border border-[#8c3232] text-[#fca5a5] text-[11px]"
                  >
                    {sellNotice}
                  </div>
                )}
                <div className="grid grid-cols-8 gap-1">
                  {snap.player.inventory.map((inst, i) => {
                    const cfg = inst ? ITEMS[inst.configId] : null;
                    const sellPrice = inst ? getItemSellPrice(inst) : 0;
                    const isLocked = Boolean(inst?.locked);
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          if (!inst) return;
                          setSellNotice(null);
                          if (inst.locked) {
                            setSellNotice(`【${getDisplayItemName(inst)}】已锁定（🔒），不可出售给商铺！请先在背包解锁。`);
                            engine.sellInventorySlot(i);
                            return;
                          }
                          const valuation = engine.getItemValuationInfo(inst);
                          const info = getHighValueTradeInfo(inst, valuation);
                          if (info.isHighValue) {
                            setPendingSellConfirm({ slotIdx: i, item: inst, info });
                            tt.onLeaveItem();
                            return;
                          }
                          engine.sellInventorySlot(i);
                          tt.onLeaveItem();
                        }}
                        onMouseEnter={(e) => inst && tt.onHoverItem(inst, e, undefined, { label: isLocked ? '已锁定(不可出售)' : '点击出售得', value: sellPrice })}
                        onMouseMove={(e) => inst && tt.onHoverItem(inst, e, undefined, { label: isLocked ? '已锁定(不可出售)' : '点击出售得', value: sellPrice })}
                        onMouseLeave={tt.onLeaveItem}
                        className={`w-full aspect-square mir-slot relative flex items-center justify-center ${
                          isLocked ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                        }`}
                        style={
                          inst && cfg
                            ? { borderColor: isLocked ? '#a88438' : inst.isExtreme ? '#56e088' : RARITY_COLORS[cfg.rarity] }
                            : undefined
                        }
                      >
                        {inst && cfg && (
                          <>
                            <img src={getItemIconUrl(cfg.iconKey, cfg.iconColor)} alt={cfg.name} className="w-7 h-7" />
                            {isLocked && (
                              <span className="absolute top-0.5 left-0.5 text-[#ffd43b] bg-black/75 p-[1px]" title="已锁定">
                                <Lock className="w-2.5 h-2.5" />
                              </span>
                            )}
                            {inst.isExtreme && (
                              <span className="absolute top-0 right-0.5 text-[9px] text-[#56e088] font-bold mir-text-shadow">
                                极
                              </span>
                            )}
                            {inst.count > 1 && (
                              <span className="absolute bottom-0 right-0.5 text-[9px] font-mono-num text-white mir-text-shadow">
                                {inst.count}
                              </span>
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {canRepair && (
              <div className="mt-3 pt-2.5 border-t border-[#3a2d1d] flex gap-2">
                <button
                  type="button"
                  onClick={() => engine.repairAllEquipped(false)}
                  className="mir-btn flex-1 py-1.5 text-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  普修全身 ({normalRepairCost}金)
                </button>
                <button
                  type="button"
                  onClick={() => engine.repairAllEquipped(true)}
                  className="mir-btn mir-btn-primary flex-1 py-1.5 text-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  特修全身 ({specRepairCost}金)
                </button>
              </div>
            )}
          </div>
        )}

        {/* Warehouse UI */}
        {npc.role === 'warehouse' && (
          <div className="space-y-3">
            <div>
              <div className="text-xs text-[#f2d694] mb-1">仓库物品（点击取出）</div>
              <div className="grid grid-cols-8 gap-1">
                {snap.player.warehouse.slice(0, 24).map((inst, i) => {
                  const cfg = inst ? ITEMS[inst.configId] : null;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        if (inst) { engine.withdrawFromWarehouse(i); tt.onLeaveItem(); }
                      }}
                      onMouseEnter={(e) => inst && tt.onHoverItem(inst, e)}
                      onMouseLeave={tt.onLeaveItem}
                      className="w-full aspect-square mir-slot relative flex items-center justify-center cursor-pointer"
                    >
                      {inst && cfg && (
                        <>
                          <img src={getItemIconUrl(cfg.iconKey, cfg.iconColor)} alt={cfg.name} className="w-7 h-7" />
                          {inst.count > 1 && <span className="absolute bottom-0 right-0.5 text-[9px] text-white font-mono-num">{inst.count}</span>}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#c9ae7a] mb-1">背包物品（点击存入）</div>
              <div className="grid grid-cols-8 gap-1">
                {snap.player.inventory.slice(0, 24).map((inst, i) => {
                  const cfg = inst ? ITEMS[inst.configId] : null;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        if (inst) { engine.depositToWarehouse(i); tt.onLeaveItem(); }
                      }}
                      onMouseEnter={(e) => inst && tt.onHoverItem(inst, e)}
                      onMouseLeave={tt.onLeaveItem}
                      className="w-full aspect-square mir-slot relative flex items-center justify-center cursor-pointer"
                    >
                      {inst && cfg && (
                        <>
                          <img src={getItemIconUrl(cfg.iconKey, cfg.iconColor)} alt={cfg.name} className="w-7 h-7" />
                          {inst.count > 1 && <span className="absolute bottom-0 right-0.5 text-[9px] text-white font-mono-num">{inst.count}</span>}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Veteran Quests + Teleport */}
        {npc.role === 'veteran' && (
          <div className="space-y-3">
            {(() => {
              const veteranQuests = snap.player.quests.filter((q) => !q.claimed);
              if (veteranQuests.length === 0) return null;
              return (
                <div className="bg-[#16110c] border border-[#6b5332] p-2.5 space-y-2">
                  <div className="text-xs font-bold text-[#ffd43b]">村中委托 · 任务交付</div>
                  {veteranQuests.map((qp) => {
                    const cfg = QUESTS.find((q) => q.id === qp.questId);
                    if (!cfg) return null;
                    return (
                      <div key={cfg.id} className="flex items-center justify-between gap-2 text-xs border-t border-[#2d2217] pt-2 first:border-t-0 first:pt-0">
                        <div className="min-w-0">
                          <div className="font-bold text-[#f2e4c4]">{cfg.title}</div>
                          <div className="text-[11px] text-[#b8a78c]">
                            目标：{cfg.targetName} ({qp.count}/{cfg.targetCount})
                          </div>
                          <div className="text-[10px] font-mono-num text-[#9c8c72] mt-0.5">
                            奖励：EXP+{cfg.rewardExp} 金币+{cfg.rewardGold}
                            {cfg.rewardItems?.map((ri) => ` · ${ITEMS[ri.itemId]?.name || ri.itemId}×${ri.count}`).join('') || ''}
                          </div>
                        </div>
                        {qp.completed ? (
                          <button
                            type="button"
                            onClick={() => engine.claimQuest(cfg.id)}
                            className="mir-btn-primary px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            交付并领奖
                          </button>
                        ) : (
                          <span className="text-[11px] font-mono-num text-[#ffd43b] shrink-0">进行中</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {veteranRoutes.map((r) => {
                const m = MAPS[r.id];
                if (!m) return null;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => engine.teleportToMap(r.id, r.x, r.y, r.fee)}
                    className="mir-btn px-3 py-2 text-xs flex items-center justify-between cursor-pointer"
                  >
                    <span className="truncate">{m.name}</span>
                    <span className="font-mono-num text-[#ffd43b] ml-1 shrink-0">
                      {r.fee === 0 ? '免费' : `${r.fee}金`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Bichon King & Sabuk Lord */}
        {(npc.role === 'king' || npc.role === 'sabuk_lord') && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                close();
                onOpenGuild();
              }}
              className="mir-btn mir-btn-primary w-full py-2.5 text-xs font-bold cursor-pointer"
            >
              打开行会创建 / 沙巴克攻城管理
            </button>
            {npc.role === 'sabuk_lord' && (
              <button
                type="button"
                onClick={() => engine.claimSabukTax()}
                disabled={!engine.isSabukOwnerMember()}
                className="mir-btn w-full py-2 text-xs cursor-pointer"
              >
                领取沙城税收分红（国库：{snap.siege.taxPool.toLocaleString()} 金币）
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                engine.startSiegeNow(true);
                close();
              }}
              className="mir-btn w-full py-2 text-xs text-[#ff9f43] cursor-pointer"
            >
              立即开启沙巴克攻城战（测试入口）
            </button>
          </div>
        )}

        {npc.role === 'guard' && (
          <div className="text-xs text-[#a8967a] flex justify-between items-center">
            <span>你的当前 PK 值：{snap.player.pkPoints}</span>
            <span className={snap.player.pkPoints >= 200 ? 'text-[#ff5252]' : 'text-[#7ce8a8]'}>
              {snap.player.pkPoints >= 200 ? '红名危险！' : '良民'}
            </span>
          </div>
        )}
      </div>

      {/* High-Value / Extreme Sell Confirmation Modal */}
      {pendingSellConfirm && (
        <div
          data-testid="npc-sell-confirm-modal"
          className="absolute inset-0 z-30 bg-black/78 flex items-center justify-center p-4"
        >
          <div className="mir-panel w-full max-w-[360px] border-[#c2632d] p-4 space-y-3 shadow-[0_12px_36px_rgba(0,0,0,0.95)]">
            <div className="flex items-center gap-2 text-[#ffae42] font-display font-bold text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>确认出售高价值物品给商铺？</span>
            </div>
            <div className="bg-[#120d09] border border-[#4a3622] p-2.5 space-y-1.5 text-xs">
              <div className="font-bold text-[#ffd43b]">
                {pendingSellConfirm.info.displayName}
                {pendingSellConfirm.info.extremeLabel ? ` · ${pendingSellConfirm.info.extremeLabel}` : ''}
              </div>
              <div className="text-[11px] text-[#b8a689]">
                品级：{pendingSellConfirm.info.rarityLabel}
              </div>
              {pendingSellConfirm.info.bonusLines.length > 0 && (
                <div className="text-[11px] text-[#66f0a8] space-y-0.5">
                  <div>极品附加属性：</div>
                  {pendingSellConfirm.info.bonusLines.map((line) => (
                    <div key={line} className="font-mono-num">• {line}</div>
                  ))}
                </div>
              )}
              {pendingSellConfirm.info.specialNote && (
                <div className="text-[11px] text-[#e6cfa0]">{pendingSellConfirm.info.specialNote}</div>
              )}
              <div className="pt-1 border-t border-[#2d2217] font-mono-num text-[11px] space-y-0.5">
                <div className="flex justify-between text-[#ffd43b] font-bold">
                  <span>商铺回收可得</span>
                  <span>+{pendingSellConfirm.info.npcSellPrice.toLocaleString()} 金币</span>
                </div>
                <div className="flex justify-between text-[#c9ae7a]">
                  <span>参考市价估值</span>
                  <span>{pendingSellConfirm.info.fairPrice.toLocaleString()} 金币</span>
                </div>
                <div className="font-sans text-[10px] text-[#9c8c72] pt-0.5">
                  {pendingSellConfirm.info.sampleLine}
                </div>
              </div>
            </div>
            {pendingSellConfirm.info.fairPrice > pendingSellConfirm.info.npcSellPrice * 1.4 && (
              <p className="text-[11px] text-[#fde68a] leading-snug">
                提示：商铺仅按 38% 折价回收；前往「交易市场 → 我的摆摊」通常能卖出更高价。
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingSellConfirm(null)}
                className="mir-btn-primary flex-1 py-1.5 text-xs font-bold cursor-pointer"
              >
                取消保留
              </button>
              <button
                type="button"
                onClick={() => {
                  const idx = pendingSellConfirm.slotIdx;
                  setPendingSellConfirm(null);
                  engine.sellInventorySlot(idx);
                  tt.onLeaveItem();
                }}
                className="mir-btn px-3 py-1.5 text-xs text-[#ffae42] border-[#a86028] cursor-pointer whitespace-nowrap"
              >
                确认出售 (+{pendingSellConfirm.info.npcSellPrice.toLocaleString()}金)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
