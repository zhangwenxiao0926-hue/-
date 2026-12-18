import React, { useEffect, useMemo, useState } from 'react';
import { AiEcoActivity, HudSnapshot } from '../game/types';
import {
  getGrowthStageForLevel,
  GROWTH_STAGES,
  LEVEL_EXP_TABLE,
  MAX_LEVEL,
} from '../game/config/balance';
import { ITEMS, RARITY_COLORS } from '../game/config/items';
import { MAPS } from '../game/config/maps';
import { CLASS_NAMES } from '../game/config/quests';
import { AI_ACTIVITY_LABELS } from '../game/systems/worldEconomy';
import { GameEngine } from '../game/engine/GameEngine';
import {
  X,
  Skull,
  Compass,
  Users,
  ChevronDown,
  ChevronUp,
  MapPin,
  Clock,
} from 'lucide-react';

type GuideTab = 'boss' | 'growth' | 'eco';

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getBossTeleportFee(level: number): number {
  if (level >= 42) return 5000;
  if (level >= 36) return 3500;
  if (level >= 30) return 2500;
  return 1000;
}

export const WorldGuidePanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
  initialTab?: GuideTab;
}> = ({ snap, engine, onClose, initialTab = 'boss' }) => {
  const [tab, setTab] = useState<GuideTab>(initialTab);
  const [now, setNow] = useState(() => Date.now());
  const [bossFilter, setBossFilter] = useState<'all' | 'alive' | 'dead'>('all');
  const [showExpTable, setShowExpTable] = useState(false);

  // AI Eco filters
  const [guildFilter, setGuildFilter] = useState<string>('all');
  const [actFilter, setActFilter] = useState<'all' | AiEcoActivity>('all');
  const [aiSort, setAiSort] = useState<'level' | 'gear' | 'gold' | 'boss'>('level');

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const hasTeleportRing = snap.stats.activeEffects.includes('teleport');
  const currentStage = getGrowthStageForLevel(snap.player.level);

  const bossList = useMemo(() => {
    return snap.economy.bossTimers.filter((b) => {
      if (bossFilter === 'alive') return b.status === 'alive';
      if (bossFilter === 'dead') return b.status === 'dead';
      return true;
    });
  }, [snap.economy.bossTimers, bossFilter]);

  const aliveBossCount = snap.economy.bossTimers.filter((b) => b.status === 'alive').length;

  const filteredActors = useMemo(() => {
    const list = snap.economy.aiActors.filter((a) => {
      if (guildFilter === 'solo' && a.guildId !== null) return false;
      if (guildFilter !== 'all' && guildFilter !== 'solo' && a.guildId !== guildFilter) return false;
      if (actFilter !== 'all' && a.activity !== actFilter) return false;
      return true;
    });
    const sorted = [...list];
    if (aiSort === 'gear') sorted.sort((a, b) => b.gearScore - a.gearScore || b.level - a.level);
    else if (aiSort === 'gold') sorted.sort((a, b) => b.gold - a.gold);
    else if (aiSort === 'boss') sorted.sort((a, b) => b.bossKills - a.bossKills || b.kills - a.kills);
    else sorted.sort((a, b) => b.level - a.level || b.gearScore - a.gearScore);
    return sorted;
  }, [snap.economy.aiActors, guildFilter, actFilter, aiSort]);

  const avgAiLevel = useMemo(() => {
    const arr = snap.economy.aiActors;
    if (!arr.length) return 0;
    return (arr.reduce((s, a) => s + a.level, 0) / arr.length).toFixed(1);
  }, [snap.economy.aiActors]);

  return (
    <div className="mir-panel w-[min(780px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto">
      {/* Header */}
      <div className="mir-panel-header px-3.5 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-[#f2d694] truncate pr-2">
          <Skull className="w-4 h-4 text-[#ff6b4a] shrink-0" />
          <span className="truncate">玛法打宝 · BOSS刷新与江湖生态 (H)</span>
        </div>
        <button type="button" onClick={onClose} className="text-[#c4b294] hover:text-white cursor-pointer shrink-0" title="关闭 (Esc)">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between border-b border-[#403220] bg-[#16110c] px-2.5 pt-1.5 gap-2 shrink-0 overflow-x-auto">
        <div className="flex gap-1">
          {(
            [
              {
                id: 'boss',
                label: `BOSS刷新 (${aliveBossCount}/${snap.economy.bossTimers.length})`,
                icon: <Skull className="w-3.5 h-3.5 text-[#ff6b4a]" />,
              },
              {
                id: 'growth',
                label: '1-46 成长路线',
                icon: <Compass className="w-3.5 h-3.5 text-[#ffd43b]" />,
              },
              {
                id: 'eco',
                label: `AI江湖生态 (${snap.economy.aiActors.length})`,
                icon: <Users className="w-3.5 h-3.5 text-[#8fd3ff]" />,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-bold border-t border-x flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-[#261d14] border-[#8c6b3a] text-[#f7e3b5]'
                  : 'bg-transparent border-transparent text-[#9c8c72] hover:text-[#e6d5b8]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
        {snap.gmRates.bossRespawnMult > 1 && (
          <span className="text-[10px] font-mono-num text-[#ff9f43] whitespace-nowrap pb-1">
            GM刷新加速 ×{snap.gmRates.bossRespawnMult}
          </span>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden flex flex-col p-3 text-xs">
        {/* ==================== TAB 1: REAL BOSS TIMERS ==================== */}
        {tab === 'boss' && (
          <div className="flex flex-col h-full gap-2 min-h-0">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#14100b] border border-[#3a2d1d] px-3 py-1.5 text-[11px] shrink-0">
              <span className="text-[#bfb094]">
                全服 BOSS 刷新倒计时跨地图真实持久化；玩家离开该图后，三大 AI 行会仍会自主组织蹲守争夺。
              </span>
              <div className="flex gap-1 shrink-0">
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'alive', label: `已刷新(${aliveBossCount})` },
                    { id: 'dead', label: `冷却(${snap.economy.bossTimers.length - aliveBossCount})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setBossFilter(f.id)}
                    className={`px-2 py-0.5 text-[10px] cursor-pointer whitespace-nowrap ${
                      bossFilter === f.id ? 'mir-btn-primary font-bold' : 'mir-btn text-[#bfb094]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto mir-scroll space-y-1.5">
              {bossList.map((b) => {
                const isAlive = b.status === 'alive' || b.respawnAt <= now;
                const remMs = isAlive ? 0 : b.respawnAt - now;
                const fee = hasTeleportRing ? 0 : getBossTeleportFee(b.level);
                const canAfford = snap.player.gold >= fee;
                const isHere = snap.player.mapId === b.mapId;
                const tierColor =
                  b.tierLabel === '终极BOSS' ? '#ff6b5b' : b.tierLabel === '教主' ? '#ffd43b' : '#f2a84b';
                return (
                  <div
                    key={b.scheduleId}
                    className={`border px-3 py-2 flex items-center justify-between gap-3 ${
                      isAlive ? 'bg-[#17120c] border-[#5e472b]' : 'bg-[#100d0a] border-[#2e2318]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-display font-bold" style={{ color: tierColor }}>
                          {b.monsterName}
                        </span>
                        <span className="text-[10px] text-[#a8967a] font-mono-num">
                          {b.tierLabel} · Lv.{b.level} · 周期 {Math.round(b.respawnDurationMs / 60000)}分
                        </span>
                        {isHere && <span className="text-[10px] text-[#7ce8a8]">[当前地图]</span>}
                      </div>
                      <div className="text-[11px] text-[#c7b698] mt-0.5 flex items-center gap-1.5 truncate">
                        <MapPin className="w-3 h-3 text-[#b08846] shrink-0" />
                        <span>{b.displayLocation}</span>
                        <span className="text-[#6e5d48]">·</span>
                        <span className="text-[#9e8d72] truncate">核心掉落：{b.signatureDrops.join(' · ')}</span>
                      </div>
                      {b.lastKillerName && (
                        <div className="text-[0.72rem] text-[#b4a183] mt-0.5">
                          上次击杀：{b.lastKillerGuild ? `[${b.lastKillerGuild}] ` : ''}
                          <span className={b.lastKillerIsPlayer ? 'text-[#ffd43b] font-bold' : 'text-[#e0d0b4]'}>
                            {b.lastKillerName}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0 w-[104px] font-mono-num">
                      {isAlive ? (
                        <div className="text-xs font-bold text-[#66f0a8]">已刷新</div>
                      ) : (
                        <div className="text-xs font-bold text-[#ff9f43] inline-flex items-center gap-1 justify-end">
                          <Clock className="w-3 h-3" />
                          {formatCountdown(remMs)}
                        </div>
                      )}
                      <div className="text-[0.72rem] text-[#b4a183]">
                        {isAlive ? '可前往争夺' : '冷却倒计时'}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isHere || !canAfford}
                      onClick={() => {
                        engine.teleportToMap(b.mapId, undefined, undefined, fee);
                        onClose();
                      }}
                      className={`px-2.5 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                        isHere
                          ? 'mir-btn opacity-40 cursor-default'
                          : isAlive && canAfford
                          ? 'mir-btn-primary'
                          : 'mir-btn text-[#d6c3a3] disabled:opacity-40'
                      }`}
                    >
                      {isHere ? '已在当地' : fee === 0 ? '免费传送' : `前往 (${fee.toLocaleString()}金)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: 1-46 GROWTH PROGRESSION ==================== */}
        {tab === 'growth' && (
          <div className="flex-1 overflow-y-auto mir-scroll space-y-2.5 pr-0.5">
            <div className="bg-[#1b140c] border border-[#8c6b3a] p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div>
                <span className="text-[#ffd43b] font-bold">
                  当前进度：Lv.{snap.player.level} / {MAX_LEVEL}
                </span>
                <span className="text-[#c7b698] ml-2">
                  推荐阶段：<strong className="text-[#f7e3b5]">{currentStage.title}</strong>
                </span>
              </div>
              <span className="font-mono-num text-[#8fd3ff]">
                升级需 {snap.expNeeded.toLocaleString()} EXP（当前 {snap.player.exp.toLocaleString()}）
              </span>
            </div>

            {GROWTH_STAGES.map((st) => {
              const isCurrent = snap.player.level >= st.minLevel && snap.player.level <= st.maxLevel;
              const fee = hasTeleportRing ? 0 : st.teleportFee;
              return (
                <div
                  key={st.id}
                  className={`border p-3 space-y-1.5 ${
                    isCurrent ? 'bg-[#1a140b] border-[#b8893c]' : 'bg-[#110d0a] border-[#33271a]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num font-bold text-[#ffd43b]">
                        Lv.{st.minLevel}-{st.maxLevel}
                      </span>
                      <span className="font-display font-bold text-[#f7e3b5]">{st.title}</span>
                      {isCurrent && <span className="text-[10px] text-[#66f0a8] font-bold">[当前推荐]</span>}
                    </div>
                    <span className="font-mono-num text-[10px] text-[#9c8c72]">
                      经验效率 {st.expYieldRating}
                    </span>
                  </div>

                  <p className="text-[11px] text-[#bfb094] leading-snug">{st.phaseNote}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[10px] bg-[#0c0907] border border-[#2a2016] px-2.5 py-1.5 font-mono-num">
                    <div>
                      <span className="text-[#8c7b63] font-sans">金币产出：</span>
                      <span className="text-[#ffd43b]">{st.goldYieldPerMin}/分</span>
                    </div>
                    <div>
                      <span className="text-[#8c7b63] font-sans">药水消耗：</span>
                      <span className="text-[#f28b82]">{st.potionCostPerMin}/分</span>
                    </div>
                    <div className="truncate">
                      <span className="text-[#8c7b63] font-sans">补给：</span>
                      <span className="text-[#d6c3a3] font-sans">{st.recommendedPotions}</span>
                    </div>
                  </div>

                  <div className="text-[10px] text-[#a8967a] space-y-0.5">
                    <div>
                      主要怪物：<span className="text-[#e6d5b8]">{st.coreMonsters.join(' · ')}</span>
                    </div>
                    <div>
                      目标产出：<span className="text-[#66f0a8]">{st.targetGear.join(' · ')}</span>
                    </div>
                    <div>
                      职业配合：<span className="text-[#8fd3ff]">{st.classSynergyTip}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#291f15]">
                    <span className="text-[10px] text-[#8c7b63]">
                      直达地图{fee > 0 ? `（传送费 ${fee.toLocaleString()} 金）` : '（免费）'}：
                    </span>
                    {st.mapIds.map((mid) => {
                      const mp = MAPS[mid];
                      if (!mp) return null;
                      const isHere = snap.player.mapId === mid;
                      return (
                        <button
                          key={mid}
                          type="button"
                          disabled={isHere || snap.player.gold < fee}
                          onClick={() => {
                            engine.teleportToMap(mid, undefined, undefined, fee);
                            onClose();
                          }}
                          className={`px-2 py-0.5 text-[10px] cursor-pointer whitespace-nowrap ${
                            isHere
                              ? 'mir-btn opacity-45 cursor-default'
                              : mid === st.primaryMapId && isCurrent
                              ? 'mir-btn-primary font-bold'
                              : 'mir-btn text-[#e6cf9c] disabled:opacity-40'
                          }`}
                        >
                          {mp.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Collapsible 1-46 EXP Table */}
            <div className="border border-[#3a2d1d] bg-[#100c09]">
              <button
                type="button"
                onClick={() => setShowExpTable((v) => !v)}
                className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-bold text-[#f2d694] hover:bg-[#19130d] cursor-pointer"
              >
                <span>查看完整 1–{MAX_LEVEL} 级复古递进经验表</span>
                {showExpTable ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showExpTable && (
                <div className="p-2.5 border-t border-[#2d2217] grid grid-cols-3 sm:grid-cols-5 gap-1 font-mono-num text-[10px]">
                  {Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map((lv) => {
                    const isCur = lv === snap.player.level;
                    return (
                      <div
                        key={lv}
                        className={`px-2 py-1 border flex justify-between ${
                          isCur
                            ? 'bg-[#2a1f10] border-[#d4a554] text-[#ffd43b] font-bold'
                            : 'bg-[#0b0806] border-[#251c14] text-[#b8a78c]'
                        }`}
                      >
                        <span>Lv.{lv}</span>
                        <span>{lv >= MAX_LEVEL ? '满级' : (LEVEL_EXP_TABLE[lv] ?? 0).toLocaleString()}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: AI ECOSYSTEM ==================== */}
        {tab === 'eco' && (
          <div className="flex flex-col h-full gap-2 min-h-0">
            <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={guildFilter}
                  onChange={(e) => setGuildFilter(e.target.value)}
                  className="bg-[#0c0907] border border-[#4a3a26] px-2 py-1 text-[11px] text-[#f0e6d2]"
                >
                  <option value="all">全部阵营 ({snap.economy.aiActors.length})</option>
                  {snap.player.guilds.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                  <option value="solo">散人冒险者</option>
                </select>
                <select
                  value={actFilter}
                  onChange={(e) => setActFilter(e.target.value as 'all' | AiEcoActivity)}
                  className="bg-[#0c0907] border border-[#4a3a26] px-2 py-1 text-[11px] text-[#f0e6d2]"
                >
                  <option value="all">全部行为</option>
                  {(Object.keys(AI_ACTIVITY_LABELS) as AiEcoActivity[]).map((k) => (
                    <option key={k} value={k}>
                      {AI_ACTIVITY_LABELS[k]}
                    </option>
                  ))}
                </select>
                <select
                  value={aiSort}
                  onChange={(e) => setAiSort(e.target.value as 'level' | 'gear' | 'gold' | 'boss')}
                  className="bg-[#0c0907] border border-[#4a3a26] px-2 py-1 text-[11px] text-[#f0e6d2]"
                >
                  <option value="level">按等级排序</option>
                  <option value="gear">按战力评分</option>
                  <option value="gold">按持有金币</option>
                  <option value="boss">按BOSS击杀</option>
                </select>
              </div>
              <span className="text-[10px] text-[#9c8c72] font-mono-num">
                平均等级 Lv.{avgAiLevel} · 散人≥18级自主入会
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto mir-scroll border border-[#3a2d1d] bg-[#0e0b08]">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="sticky top-0 bg-[#17120d] border-b border-[#3f3120] text-[#b8a78c] text-[10px]">
                  <tr>
                    <th className="py-1.5 px-2 font-normal">侠士 / 阵营</th>
                    <th className="py-1.5 px-2 font-normal">职业·级</th>
                    <th className="py-1.5 px-2 font-normal">当前位置·动态</th>
                    <th className="py-1.5 px-2 font-normal">主力武器</th>
                    <th className="py-1.5 px-2 font-normal text-right">评分</th>
                    <th className="py-1.5 px-2 font-normal text-right">金币</th>
                    <th className="py-1.5 px-2 font-normal text-right">BOSS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#231b13]">
                  {filteredActors.map((a) => {
                    const wp = ITEMS[a.weaponId];
                    return (
                      <tr key={a.id} className="hover:bg-[#19130d]">
                        <td className="py-1 px-2 whitespace-nowrap">
                          <span className="font-bold text-[#f0e6d2]">
                            {a.isLeader ? '★' : ''}
                            {a.name}
                          </span>
                          <span className="ml-1.5 text-[10px]" style={{ color: a.guildColor }}>
                            [{a.guildName}]
                          </span>
                        </td>
                        <td className="py-1 px-2 font-mono-num text-[10px] text-[#bfb094] whitespace-nowrap">
                          {CLASS_NAMES[a.playerClass]} Lv.{a.level}
                        </td>
                        <td className="py-1 px-2 text-[10px] text-[#c7b698] truncate max-w-[170px]">
                          {a.mapName} · <span className="text-[#8fd3ff]">{AI_ACTIVITY_LABELS[a.activity]}</span>
                        </td>
                        <td
                          className="py-1 px-2 text-[10px] whitespace-nowrap"
                          style={{ color: wp ? RARITY_COLORS[wp.rarity] : '#d6c3a3' }}
                        >
                          {wp?.name || a.weaponId}
                          {a.weaponExtreme > 0 && (
                            <span className="text-[#66f0a8] font-mono-num ml-0.5">+{a.weaponExtreme}</span>
                          )}
                        </td>
                        <td className="py-1 px-2 text-right font-mono-num text-[#f2d694]">{a.gearScore}</td>
                        <td className="py-1 px-2 text-right font-mono-num text-[#ffd43b]">
                          {a.gold.toLocaleString()}
                        </td>
                        <td className="py-1 px-2 text-right font-mono-num text-[#ff8a65]">{a.bossKills}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Live AI Ecosystem Activity Log */}
            <div className="h-[126px] shrink-0 border border-[#3a2d1d] bg-[#0b0806] flex flex-col">
              <div className="px-2.5 py-1 border-b border-[#291f15] bg-[#15110c] text-[10px] font-bold text-[#c9ae7a] flex justify-between">
                <span>实时江湖生态动态（升级 · 买药 · 换装 · 入会 · 抢BOSS · 交易）</span>
                <span className="font-mono-num text-[#7d6e58]">{snap.economy.aiLogs.length} 条</span>
              </div>
              <div className="flex-1 overflow-y-auto mir-scroll px-2.5 py-1 space-y-0.5 text-[10px]">
                {snap.economy.aiLogs.length === 0 ? (
                  <div className="text-[#7d6e58] py-4 text-center">等待 AI 冒险者产生新的江湖动态...</div>
                ) : (
                  snap.economy.aiLogs.map((log) => (
                    <div key={log.id} className="leading-snug" style={{ color: log.color }}>
                      <span className="text-[#6e5f4b] font-mono-num mr-1.5">[{log.time.slice(0, 5)}]</span>
                      {log.text}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
