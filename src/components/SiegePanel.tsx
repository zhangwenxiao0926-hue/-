import React, { useMemo, useState } from 'react';
import {
  HudSnapshot,
  SiegeBattleLogEntry,
  SiegeDurationMode,
  SiegeOrder,
} from '../game/types';
import { CLASS_NAMES } from '../game/config/quests';
import {
  DURATION_PRESETS,
  getGuildRespawnPos,
  getGuildStrategy,
  ORDER_DESCRIPTIONS,
  ORDER_LABELS,
  SIEGE_PHASE_ORDER,
  SIEGE_PHASE_SHORT,
  STRATEGY_META,
} from '../game/systems/siegeTactics';
import { GameEngine } from '../game/engine/GameEngine';
import {
  X,
  Crown,
  Swords,
  Shield,
  Flag,
  MapPin,
  Trophy,
  ScrollText,
  History,
  FastForward,
  RotateCcw,
  Coins,
  Users,
} from 'lucide-react';

export type SiegeTabKey = 'overview' | 'leaderboard' | 'log' | 'history';

const ALL_ORDERS: SiegeOrder[] = [
  'rally_camp',
  'defend_gate',
  'guard_tunnel',
  'defend_palace',
  'assault_gate',
  'flank_secret',
  'contest_plaza',
  'storm_palace',
  'regroup_heal',
];

const DURATION_MODES: SiegeDurationMode[] = [5, 15, 30];

const LOG_FILTER_OPTIONS: { id: 'all' | SiegeBattleLogEntry['kind']; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'phase', label: '阶段' },
  { id: 'order', label: '军令' },
  { id: 'gate', label: '城门' },
  { id: 'palace', label: '皇宫' },
  { id: 'flank', label: '密道' },
  { id: 'kill', label: '击杀' },
];

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function fmtHold(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  if (s < 60) return `${s}秒`;
  return `${Math.floor(s / 60)}分${s % 60}秒`;
}

// ==================== 沙巴克攻城专属指挥界面 (V) ====================
export const SiegePanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
  initialTab?: SiegeTabKey;
}> = ({ snap, engine, onClose, initialTab = 'overview' }) => {
  const [tab, setTab] = useState<SiegeTabKey>(initialTab);
  const [lbFilter, setLbFilter] = useState<'all' | 'mine' | string>('all');
  const [logFilter, setLogFilter] = useState<'all' | SiegeBattleLogEntry['kind']>('all');

  const siege = snap.siege;
  const ownerGuild = engine.getGuild(siege.ownerGuildId);
  const occupyingGuild = engine.getGuild(siege.occupyingGuildId);
  const capturingGuild = siege.capturingGuildId ? engine.getGuild(siege.capturingGuildId) : null;
  const myGuild = engine.getGuild(snap.player.guildId);
  const myOrder = myGuild ? siege.guildOrders[myGuild.id] : undefined;
  const myManual = myGuild ? Boolean(siege.manualOrders[myGuild.id]) : false;

  const gatePct = siege.gateMaxHp > 0 ? Math.max(0, Math.min(100, (siege.gateHp / siege.gateMaxHp) * 100)) : 0;
  const curPhaseIdx = SIEGE_PHASE_ORDER.indexOf(siege.phase);

  const totalAlive = useMemo(
    () => siege.guildStats.reduce((sum, g) => sum + g.aliveCount, 0),
    [siege.guildStats]
  );
  const totalRoster = useMemo(
    () => siege.guildStats.reduce((sum, g) => sum + g.totalCount, 0),
    [siege.guildStats]
  );

  const filteredLeaderboard = useMemo(() => {
    if (lbFilter === 'all') return siege.leaderboard;
    if (lbFilter === 'mine') {
      return siege.leaderboard.filter((e) => e.guildId === snap.player.guildId || e.isPlayer);
    }
    return siege.leaderboard.filter((e) => e.guildId === lbFilter);
  }, [siege.leaderboard, lbFilter, snap.player.guildId]);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return siege.battleLog;
    if (logFilter === 'kill') return siege.battleLog.filter((l) => l.kind === 'kill' || l.kind === 'streak');
    return siege.battleLog.filter((l) => l.kind === logFilter);
  }, [siege.battleLog, logFilter]);

  const palaceEntries = useMemo(
    () =>
      Object.entries(siege.palaceCounts)
        .filter(([, c]) => c > 0)
        .sort((a, b) => b[1] - a[1]),
    [siege.palaceCounts]
  );

  const contestLabel =
    siege.palaceContestStatus === 'contested'
      ? '多方激战争夺中'
      : siege.palaceContestStatus === 'capturing'
      ? `${capturingGuild?.name || '攻方'} 占领中 ${Math.round(siege.captureProgress)}%`
      : '皇宫防线稳固';

  const contestColor =
    siege.palaceContestStatus === 'contested'
      ? '#f87171'
      : siege.palaceContestStatus === 'capturing'
      ? '#fbbf24'
      : '#7ce8a8';

  const handleTeleportCamp = () => {
    const isDef = Boolean(myGuild && myGuild.id === siege.ownerGuildId);
    const pos = myGuild ? getGuildRespawnPos(myGuild, isDef) : { x: 36, y: 62 };
    engine.teleportToMap('sabuk_city', pos.x, pos.y, 0);
    onClose();
  };

  return (
    <div className="mir-panel mir-rivet-box w-[min(780px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto border-[#8c622d]">
      {/* Header */}
      <div className="mir-panel-header px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-[#ffd43b] min-w-0 pr-2">
          <Swords className="w-4 h-4 text-[#ff6b4a] shrink-0" />
          <span className="truncate">沙巴克攻城战 · 指挥室 (V)</span>
          <span className="hidden sm:inline text-[0.76rem] font-normal text-[#d4c09b] ml-1 shrink-0">
            {siege.active ? `${siege.durationMode}分钟模式 · 激战中` : siege.phase === 'ended' ? '本场已结算' : '休战整备期'}
          </span>
        </div>
        <button type="button" onClick={onClose} className="text-[#c4b294] hover:text-white cursor-pointer shrink-0" title="关闭 (Esc)">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 6-Stage Progress Ribbon */}
      <div className="grid grid-cols-6 border-b border-[#403220] bg-[#120c08] shrink-0">
        {SIEGE_PHASE_ORDER.map((ph, idx) => {
          const isCurrent = siege.phase === ph;
          const isDone = curPhaseIdx > idx && curPhaseIdx >= 0;
          return (
            <div
              key={ph}
              className={`px-2 py-1.5 text-center border-r last:border-r-0 border-[#2f2317] transition-colors ${
                isCurrent
                  ? 'bg-[#3b2212] text-[#ffd43b] font-bold border-b-2 border-b-[#f59e0b]'
                  : isDone
                  ? 'bg-[#1b150e] text-[#9ec49f]'
                  : 'text-[#6e604c]'
              }`}
            >
              <div className="text-[10px] font-mono-num leading-tight">
                {idx + 1}. {SIEGE_PHASE_SHORT[ph]}
              </div>
            </div>
          );
        })}
      </div>

      {/* 4-Column Live Status Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#3a2b1b] border-b border-[#4a3721] shrink-0 text-xs">
        {/* Remaining Time */}
        <div className="bg-[#150f0a] px-3 py-2">
          <div className="text-[10px] text-[#9c8c72]">攻城剩余时间</div>
          <div className="font-mono-num font-bold text-lg text-[#ffb86c] leading-snug">
            {siege.active ? fmtClock(siege.remainingSec) : fmtClock(DURATION_PRESETS[siege.durationMode].totalSec)}
          </div>
          <div className="text-[10px] text-[#a8967a] truncate">
            阶段：{siege.phaseLabel.split(' ')[0]}
          </div>
        </div>

        {/* Current Lord */}
        <div className="bg-[#150f0a] px-3 py-2">
          <div className="text-[10px] text-[#9c8c72]">当前沙巴克城主</div>
          <div className="font-display font-bold text-sm truncate mt-0.5" style={{ color: ownerGuild?.color || '#ffd43b' }}>
            {ownerGuild?.name || '铁血盟'}
          </div>
          <div className="text-[10px] text-[#d6c3a3] truncate font-mono-num">
            城主：{siege.ownerLeaderName} · 国库 {(siege.taxPool / 10000).toFixed(1)}万
          </div>
        </div>

        {/* Gate HP */}
        <div className="bg-[#150f0a] px-3 py-2">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[#9c8c72]">沙巴克城门</span>
            <span className={`font-mono-num font-bold ${siege.gateBroken ? 'text-[#f87171]' : 'text-[#fbbf24]'}`}>
              {siege.gateBroken ? '已攻破' : `${Math.round(gatePct)}%`}
            </span>
          </div>
          <div className="h-2.5 bg-[#0a0705] border border-[#523a21] mt-1.5 overflow-hidden">
            <div
              className={`h-full transition-[width] duration-150 ${
                siege.gateBroken
                  ? 'bg-[#451212]'
                  : gatePct < 30
                  ? 'bg-gradient-to-r from-[#991b1b] to-[#ef4444]'
                  : 'bg-gradient-to-r from-[#92400e] via-[#d97706] to-[#f59e0b]'
              }`}
              style={{ width: `${siege.gateBroken ? 0 : gatePct}%` }}
            />
          </div>
          <div className="text-[10px] font-mono-num text-[#a8967a] mt-1 truncate">
            {siege.gateBroken
              ? `破门用时：${siege.gateBrokenAtSec !== undefined ? fmtClock(siege.gateBrokenAtSec) : '--:--'}`
              : `${siege.gateHp.toLocaleString()} / ${siege.gateMaxHp.toLocaleString()}`}
          </div>
        </div>

        {/* Palace Contest */}
        <div className="bg-[#150f0a] px-3 py-2">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[#9c8c72]">皇宫占领</span>
            <span className="font-bold truncate ml-1" style={{ color: occupyingGuild?.color || '#ffd43b' }}>
              {occupyingGuild?.name || '铁血盟'}
            </span>
          </div>
          <div className="h-2.5 bg-[#0a0705] border border-[#523a21] mt-1.5 overflow-hidden">
            <div
              className="h-full transition-[width] duration-150"
              style={{
                width: `${Math.max(4, Math.min(100, siege.captureProgress))}%`,
                backgroundColor:
                  siege.palaceContestStatus === 'capturing'
                    ? capturingGuild?.color || '#f59e0b'
                    : siege.palaceContestStatus === 'contested'
                    ? '#dc2626'
                    : occupyingGuild?.color || '#d97706',
              }}
            />
          </div>
          <div className="text-[10px] mt-1 truncate" style={{ color: contestColor }}>
            {contestLabel}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center justify-between border-b border-[#403220] bg-[#16110c] px-3 pt-1.5 gap-2 shrink-0">
        <div className="flex gap-1 overflow-x-auto">
          {(
            [
              { id: 'overview', label: '战局总览', icon: <Shield className="w-3.5 h-3.5" /> },
              { id: 'leaderboard', label: `击杀排行 (${siege.leaderboard.length})`, icon: <Trophy className="w-3.5 h-3.5" /> },
              { id: 'log', label: `实时战报 (${siege.battleLog.length})`, icon: <ScrollText className="w-3.5 h-3.5" /> },
              { id: 'history', label: `攻城历史 (${siege.history.length})`, icon: <History className="w-3.5 h-3.5" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-bold border-t border-x flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-[#261d14] border-[#8c6b3a] text-[#ffd43b]'
                  : 'bg-transparent border-transparent text-[#9c8c72] hover:text-[#e6d5b8]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
        <div className="hidden md:flex items-center gap-2 text-[10px] font-mono-num text-[#a8967a] pb-1 whitespace-nowrap shrink-0">
          <Users className="w-3 h-3 text-[#d8b46c]" />
          <span>存活 {totalAlive}/{totalRoster || siege.targetAiCount}</span>
          <span>· 召唤兽 {siege.activeSummonCount}</span>
        </div>
      </div>

      {/* Body */}
      <div className="p-3.5 overflow-y-auto mir-scroll flex-1 space-y-3 text-xs">
        {tab === 'overview' && (
          <>
            {/* Duration Mode & Start / Phase Test Controls */}
            <div className="bg-[#140f0a] border border-[#4a3721] p-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-[#b8a382] mr-1">攻城模式：</span>
                {DURATION_MODES.map((m) => {
                  const activeMode = siege.durationMode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      disabled={siege.active}
                      onClick={() => engine.setSiegeDurationMode(m)}
                      title={DURATION_PRESETS[m].desc}
                      className={`px-2.5 py-1 text-[11px] font-mono-num border cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-55 ${
                        activeMode
                          ? 'bg-[#3c2712] border-[#d99b38] text-[#ffd43b] font-bold'
                          : 'bg-[#1c150e] border-[#443422] text-[#b8a382] hover:text-[#f2e2c2]'
                      }`}
                    >
                      {m}分钟
                    </button>
                  );
                })}
                <span className="text-[10px] text-[#8c7b63] hidden sm:inline ml-1">
                  城门 {DURATION_PRESETS[siege.durationMode].gateMaxHp.toLocaleString()} HP
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {!siege.active ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        engine.startSiegeNow(true, siege.durationMode);
                        onClose();
                      }}
                      className="mir-btn-primary px-3 py-1.5 text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Swords className="w-3.5 h-3.5" />
                      开启{siege.durationMode}分钟攻城并传送
                    </button>
                    <button
                      type="button"
                      onClick={() => engine.startSiegeNow(false, siege.durationMode)}
                      className="mir-btn px-2.5 py-1.5 text-xs cursor-pointer whitespace-nowrap shrink-0"
                    >
                      原地开启
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => engine.advanceSiegePhaseGm()}
                      className="mir-btn px-2.5 py-1 text-[11px] text-[#ffd43b] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      title="测试用：立即推进至下一攻城阶段"
                    >
                      <FastForward className="w-3 h-3" />
                      下一阶段
                    </button>
                    <button
                      type="button"
                      onClick={() => engine.finishSiege()}
                      className="mir-btn px-2.5 py-1 text-[11px] text-[#ff8a65] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      提前结算
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Palace Headcount Breakdown when contested */}
            {siege.active && palaceEntries.length > 0 && (
              <div className="bg-[#18110b] border border-[#523a20] px-3 py-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                <span className="text-[#c9ae7a] font-bold">皇宫实时兵力：</span>
                {palaceEntries.map(([gid, cnt]) => {
                  const g = engine.getGuild(gid);
                  return (
                    <span key={gid} className="font-mono-num" style={{ color: g?.color || '#f0e6d2' }}>
                      {g?.name || gid} <strong>{cnt}</strong>人
                    </span>
                  );
                })}
              </div>
            )}

            {/* Guild Alive & Tactical Roster Table */}
            <div className="border border-[#453421] bg-[#0f0b08] overflow-x-auto">
              <table className="w-full text-[11px] min-w-[640px]">
                <thead className="bg-[#1e160f] text-[#b8a382] border-b border-[#3f2f1d]">
                  <tr>
                    <th className="text-left px-2.5 py-1.5">参战行会 / 独立策略</th>
                    <th className="text-center px-2 py-1.5">存活 / 编制</th>
                    <th className="text-center px-2 py-1.5">战·法·道 (兽)</th>
                    <th className="text-left px-2 py-1.5">会长实时军令</th>
                    <th className="text-right px-2 py-1.5">击杀/阵亡</th>
                    <th className="text-right px-2 py-1.5">破门伤害</th>
                    <th className="text-right px-2.5 py-1.5">占宫时长</th>
                  </tr>
                </thead>
                <tbody>
                  {siege.guildStats.map((gs) => {
                    const isMine = gs.guildId === snap.player.guildId;
                    const alivePct = gs.totalCount > 0 ? Math.round((gs.aliveCount / gs.totalCount) * 100) : 0;
                    return (
                      <tr
                        key={gs.guildId}
                        className={`border-t border-[#261d14] ${isMine ? 'bg-[#211910]' : 'hover:bg-[#17120c]'}`}
                      >
                        <td className="px-2.5 py-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-display font-bold text-xs" style={{ color: gs.color }}>
                              {gs.guildName}
                            </span>
                            {gs.isDefender && (
                              <span className="text-[10px] text-[#ffd43b] font-bold">守城</span>
                            )}
                            {isMine && <span className="text-[10px] text-[#7ce8a8]">(本会)</span>}
                          </div>
                          <div className="text-[10px] text-[#8f7f67]">
                            {gs.strategyLabel} · 会长 {gs.leaderName}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-center font-mono-num">
                          <div className="text-[#f2e6cf] font-bold">
                            {gs.aliveCount} <span className="text-[#7d6e58]">/ {gs.totalCount}</span>
                          </div>
                          <div className="w-16 h-1 bg-[#1e150e] mx-auto mt-0.5 overflow-hidden">
                            <div className="h-full" style={{ width: `${alivePct}%`, backgroundColor: gs.color }} />
                          </div>
                          {gs.retreatingCount > 0 && (
                            <div className="text-[9px] text-[#fbbf24]">撤退补给 {gs.retreatingCount}</div>
                          )}
                        </td>
                        <td className="px-2 py-2 text-center font-mono-num text-[#c7b698]">
                          {gs.warriors}·{gs.mages}·{gs.taoists}
                          <span className="text-[#66e0c2]"> ({gs.summonsAlive})</span>
                        </td>
                        <td className="px-2 py-2">
                          <div className="text-[#f2d694] font-bold flex items-center gap-1">
                            <span>{gs.orderLabel}</span>
                            {gs.isManualOrder && (
                              <span className="text-[9px] text-[#7ce8a8] font-normal">手动</span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#7f705a] truncate max-w-[140px]">
                            {ORDER_DESCRIPTIONS[gs.order]}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-right font-mono-num">
                          <span className="text-[#ffd43b] font-bold">{gs.siegeKills}</span>
                          <span className="text-[#6e604c]"> / </span>
                          <span className="text-[#a8967a]">{gs.siegeDeaths}</span>
                        </td>
                        <td className="px-2 py-2 text-right font-mono-num text-[#fb923c]">
                          {gs.gateDamage.toLocaleString()}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono-num text-[#8fd3ff]">
                          {fmtHold(gs.holdSeconds)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Interactive Guild Leader Tactical Command Bar */}
            <div className="bg-[#140f0a] border border-[#523d24] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-display font-bold text-xs text-[#f2d694]">
                  <Flag className="w-3.5 h-3.5 text-[#ffd43b]" />
                  <span>行会战术指挥</span>
                  {myGuild && (
                    <span className="font-normal text-[11px]" style={{ color: myGuild.color }}>
                      [{myGuild.name} · 当前：{myOrder ? ORDER_LABELS[myOrder] : '待命'}{myManual ? '（手动）' : '（会长自动）'}]
                    </span>
                  )}
                </div>
                {myGuild && (
                  <div className="flex items-center gap-1.5">
                    {snap.player.guildRole === 'member' && (
                      <button
                        type="button"
                        onClick={() => engine.claimFieldCommanderRole()}
                        className="mir-btn px-2 py-0.5 text-[10px] text-[#ffd43b] cursor-pointer whitespace-nowrap"
                      >
                        申请前线指挥权
                      </button>
                    )}
                    {myManual && (
                      <button
                        type="button"
                        onClick={() => engine.clearManualGuildOrder(myGuild.id)}
                        className="mir-btn px-2 py-0.5 text-[10px] text-[#8fd3ff] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        恢复自动指挥
                      </button>
                    )}
                  </div>
                )}
              </div>

              {!myGuild ? (
                <div className="flex flex-wrap items-center justify-between gap-2 py-1">
                  <span className="text-[11px] text-[#bfb094]">
                    你当前为散人身份，加入任意行会即可获得队友道士治疗、占领皇宫及下达军令权限：
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {snap.player.guilds.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => engine.joinGuild(g.id)}
                        className="mir-btn px-2.5 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                        style={{ color: g.color }}
                      >
                        加入【{g.name}】({STRATEGY_META[getGuildStrategy(g)].label})
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1">
                  {ALL_ORDERS.map((ord) => {
                    const isActiveOrd = myOrder === ord;
                    return (
                      <button
                        key={ord}
                        type="button"
                        onClick={() => engine.playerIssueGuildOrder(ord)}
                        title={ORDER_DESCRIPTIONS[ord]}
                        className={`px-1.5 py-1.5 text-[11px] border cursor-pointer whitespace-nowrap text-center transition-colors ${
                          isActiveOrd
                            ? 'bg-[#3d2812] border-[#f59e0b] text-[#ffd43b] font-bold'
                            : 'bg-[#1b140d] border-[#3d2e1e] text-[#c7b698] hover:border-[#8c6b3a] hover:text-[#fff1cc]'
                        }`}
                      >
                        {ORDER_LABELS[ord]}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Quick Frontline Teleport & Personal Contribution Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTeleportCamp}
                  className="mir-btn px-2.5 py-1.5 text-[11px] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <MapPin className="w-3 h-3 text-[#7ce8a8]" />
                  己方营地
                </button>
                <button
                  type="button"
                  onClick={() => { engine.teleportToMap('sabuk_city', 36, 48, 0); onClose(); }}
                  className="mir-btn px-2.5 py-1.5 text-[11px] cursor-pointer whitespace-nowrap shrink-0"
                >
                  城门前线
                </button>
                <button
                  type="button"
                  onClick={() => { engine.teleportToMap('sabuk_secret', 8, 24, 0); onClose(); }}
                  className="mir-btn px-2.5 py-1.5 text-[11px] text-[#c5a3ff] cursor-pointer whitespace-nowrap shrink-0"
                >
                  秘密通道
                </button>
                <button
                  type="button"
                  onClick={() => { engine.teleportToMap('sabuk_city', 36, 30, 0); onClose(); }}
                  className="mir-btn px-2.5 py-1.5 text-[11px] cursor-pointer whitespace-nowrap shrink-0"
                >
                  沙城广场
                </button>
                <button
                  type="button"
                  onClick={() => { engine.teleportToMap('sabuk_palace', 20, 27, 0); onClose(); }}
                  className="mir-btn px-2.5 py-1.5 text-[11px] text-[#ffd43b] cursor-pointer whitespace-nowrap shrink-0"
                >
                  沙巴克皇宫
                </button>
                {engine.isSabukOwnerMember() && (
                  <button
                    type="button"
                    onClick={() => engine.claimSabukTax()}
                    className="mir-btn px-2.5 py-1.5 text-[11px] text-[#ffd43b] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Coins className="w-3 h-3" />
                    领税收
                  </button>
                )}
              </div>

              <div className="text-[11px] font-mono-num text-[#b8a382]">
                我的战绩：击杀 <span className="text-[#ffd43b] font-bold">{siege.playerSiegeKills}</span> ·
                阵亡 <span className="text-[#f87171]">{siege.playerSiegeDeaths}</span> ·
                破门 <span className="text-[#fb923c]">{siege.playerGateDamage.toLocaleString()}</span> ·
                占宫 <span className="text-[#8fd3ff]">{Math.floor(siege.playerPalaceSec)}秒</span>
              </div>
            </div>
          </>
        )}

        {tab === 'leaderboard' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLbFilter('all')}
                className={`px-2.5 py-1 text-[11px] border cursor-pointer whitespace-nowrap ${
                  lbFilter === 'all' ? 'bg-[#362717] border-[#a88246] text-[#ffd43b] font-bold' : 'bg-[#14100b] border-[#3a2d1d] text-[#a8967a]'
                }`}
              >
                全服排行
              </button>
              {myGuild && (
                <button
                  type="button"
                  onClick={() => setLbFilter('mine')}
                  className={`px-2.5 py-1 text-[11px] border cursor-pointer whitespace-nowrap ${
                    lbFilter === 'mine' ? 'bg-[#362717] border-[#a88246] text-[#ffd43b] font-bold' : 'bg-[#14100b] border-[#3a2d1d] text-[#a8967a]'
                  }`}
                >
                  本行会
                </button>
              )}
              {snap.player.guilds.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setLbFilter(g.id)}
                  className={`px-2.5 py-1 text-[11px] border cursor-pointer whitespace-nowrap ${
                    lbFilter === g.id ? 'bg-[#362717] border-[#a88246] font-bold' : 'bg-[#14100b] border-[#3a2d1d]'
                  }`}
                  style={{ color: g.color }}
                >
                  {g.name}
                </button>
              ))}
            </div>

            {filteredLeaderboard.length === 0 ? (
              <div className="text-center py-12 text-[#8c7b63] border border-dashed border-[#3a2d1d] bg-[#100c09]">
                本场攻城战尚未产生击杀或破门数据。开启攻城并交战后将实时统计排行。
              </div>
            ) : (
              <div className="border border-[#453421] bg-[#0f0b08] overflow-x-auto">
                <table className="w-full text-[11px]">
                  <thead className="bg-[#1e160f] text-[#b8a382] border-b border-[#3f2f1d]">
                    <tr>
                      <th className="text-center px-2 py-1.5 w-10">名次</th>
                      <th className="text-left px-2.5 py-1.5">勇士</th>
                      <th className="text-center px-2 py-1.5">职业</th>
                      <th className="text-left px-2 py-1.5">行会</th>
                      <th className="text-right px-2 py-1.5">击杀</th>
                      <th className="text-right px-2 py-1.5">阵亡</th>
                      <th className="text-right px-2 py-1.5">连斩</th>
                      <th className="text-right px-2.5 py-1.5">破门伤害</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLeaderboard.map((e, i) => (
                      <tr
                        key={e.id}
                        className={`border-t border-[#261d14] ${
                          e.isPlayer ? 'bg-[#2a2011] font-bold' : i < 3 ? 'bg-[#1a130c]' : ''
                        }`}
                      >
                        <td className="px-2 py-1.5 text-center font-mono-num">
                          <span className={i === 0 ? 'text-[#ffd43b] font-bold' : i === 1 ? 'text-[#e2e8f0] font-bold' : i === 2 ? 'text-[#d99b66] font-bold' : 'text-[#8c7b63]'}>
                            {i + 1}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 text-[#f2ead8]">
                          {e.isLeader && <span className="text-[#ffd43b] mr-1">★</span>}
                          {e.name}
                          {e.isPlayer && <span className="text-[#7ce8a8] ml-1">(你)</span>}
                        </td>
                        <td className="px-2 py-1.5 text-center text-[#b8a382]">{CLASS_NAMES[e.playerClass]}</td>
                        <td className="px-2 py-1.5" style={{ color: e.guildColor }}>{e.guildName}</td>
                        <td className="px-2 py-1.5 text-right font-mono-num text-[#ffd43b] font-bold">{e.kills}</td>
                        <td className="px-2 py-1.5 text-right font-mono-num text-[#a8967a]">{e.deaths}</td>
                        <td className="px-2 py-1.5 text-right font-mono-num text-[#ff9f43]">
                          {e.streak >= 2 ? `${e.streak}连` : e.streak}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono-num text-[#fb923c]">
                          {e.gateDamage > 0 ? e.gateDamage.toLocaleString() : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'log' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1">
              {LOG_FILTER_OPTIONS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLogFilter(f.id)}
                  className={`px-2.5 py-1 text-[11px] border cursor-pointer whitespace-nowrap ${
                    logFilter === f.id
                      ? 'bg-[#362717] border-[#a88246] text-[#ffd43b] font-bold'
                      : 'bg-[#14100b] border-[#3a2d1d] text-[#a8967a] hover:text-[#e6d5b8]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="border border-[#3d2f1f] bg-[#0d0a07] max-h-[300px] overflow-y-auto mir-scroll divide-y divide-[#1e1710]">
              {filteredLogs.length === 0 ? (
                <div className="text-center py-12 text-[#8c7b63]">暂无实时战斗公告。</div>
              ) : (
                filteredLogs.map((l) => (
                  <div key={l.id} className="px-3 py-1.5 flex items-start gap-2 text-[11px] leading-relaxed">
                    <span className="font-mono-num text-[10px] text-[#786954] shrink-0 pt-0.5">
                      [{l.time}] +{fmtClock(l.elapsedSec)}
                    </span>
                    <span style={{ color: l.color }}>{l.text}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'history' && (
          <div className="space-y-2.5">
            {siege.history.length === 0 ? (
              <div className="text-center py-10 space-y-3 border border-dashed border-[#3a2d1d] bg-[#100c09]">
                <History className="w-8 h-8 text-[#6b5435] mx-auto" />
                <div className="text-[#bfb094]">尚无已结算的沙巴克攻城历史记录</div>
                <div className="text-[11px] text-[#8c7b63]">
                  所有历史战绩均来自真实完成的攻城战，结算后将自动保存至本地存档。
                </div>
                {!siege.active && (
                  <button
                    type="button"
                    onClick={() => {
                      engine.startSiegeNow(true, 5);
                      onClose();
                    }}
                    className="mir-btn-primary px-4 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    立即开启 5 分钟极速攻城测试
                  </button>
                )}
              </div>
            ) : (
              siege.history.map((rec) => {
                const changedHands = rec.winnerGuildName !== rec.prevOwnerName;
                return (
                  <div key={rec.id} className="bg-[#140f0a] border border-[#4a3721] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2f2317] pb-1.5">
                      <div className="flex items-center gap-2">
                        <Crown className="w-4 h-4 text-[#ffd43b]" />
                        <span className="font-display font-bold text-sm" style={{ color: rec.winnerColor }}>
                          {rec.winnerGuildName}
                        </span>
                        <span className="text-[11px] text-[#d6c3a3]">城主：{rec.winnerLeaderName}</span>
                        <span className={`text-[10px] font-bold ${changedHands ? 'text-[#ff8a65]' : 'text-[#7ce8a8]'}`}>
                          {changedHands ? `夺城成功 (原:${rec.prevOwnerName})` : '守城成功'}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono-num text-[#8c7b63]">
                        {rec.dateLabel} · {rec.durationMin}分钟赛制 (历时 {fmtClock(rec.actualSec)})
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono-num">
                      <div>
                        <span className="text-[#8c7b63]">城门：</span>
                        <span className={rec.gateBroken ? 'text-[#fb923c]' : 'text-[#7ce8a8]'}>
                          {rec.gateBroken
                            ? `已破 (${rec.gateBrokenAtSec !== undefined ? fmtClock(rec.gateBrokenAtSec) : '--'})`
                            : '未被攻破'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#8c7b63]">总阵亡：</span>
                        <span className="text-[#f0e6d2]">{rec.totalKills}</span>
                      </div>
                      <div>
                        <span className="text-[#8c7b63]">全场MVP：</span>
                        <span className="text-[#ffd43b]">{rec.mvpName} ({rec.mvpKills}杀)</span>
                      </div>
                      <div>
                        <span className="text-[#8c7b63]">你的战绩：</span>
                        <span className={rec.playerWon ? 'text-[#7ce8a8] font-bold' : 'text-[#d6c3a3]'}>
                          {rec.playerKills}杀 / {rec.playerGateDamage.toLocaleString()}破门
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-mono-num text-[#a8967a] pt-0.5">
                      {rec.guildSummary.map((gs) => (
                        <span key={gs.name} style={{ color: gs.color }}>
                          {gs.name}: {gs.kills}杀 · 占宫{fmtHold(gs.holdSeconds)}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ==================== 攻城结算荣耀弹窗 ====================
export const SiegeSettlementModal: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onOpenHistory: () => void;
}> = ({ snap, engine, onOpenHistory }) => {
  const rec = snap.siege.lastResult;
  if (!snap.siege.showSettlementModal || !rec) return null;
  const changedHands = rec.winnerGuildName !== rec.prevOwnerName;

  return (
    <div className="fixed inset-0 bg-black/72 flex items-center justify-center p-4 pointer-events-auto z-50">
      <div className="mir-panel mir-rivet-box w-[min(520px,calc(100vw-24px))] max-h-[calc(100vh-48px)] flex flex-col border-[#c4923f] overflow-hidden">
        <div className="mir-panel-header px-4 py-2.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 font-display font-bold text-sm text-[#ffd43b]">
            <Trophy className="w-4 h-4 text-[#ffd43b]" />
            沙巴克攻城战 · 终局结算
          </div>
          <button
            type="button"
            onClick={() => {
              engine.dismissSettlementModal();
              engine.suppressCanvasInput(180);
            }}
            className="text-[#c4b294] hover:text-white cursor-pointer"
            title="关闭 (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-center">
          <div className="space-y-1 border-b border-[#3f2f1d] pb-3.5">
            <Crown className="w-10 h-10 text-[#ffd43b] mx-auto" />
            <div className="text-[11px] tracking-[0.2em] text-[#c9ae7a]">
              {changedHands ? `皇城易主 · 击败原霸主【${rec.prevOwnerName}】` : '铁壁固守 · 卫冕沙巴克霸主'}
            </div>
            <div className="font-display font-bold text-2xl mir-text-shadow" style={{ color: rec.winnerColor }}>
              【{rec.winnerGuildName}】
            </div>
            <div className="text-xs text-[#f0e6d2]">
              沙巴克城主：<span className="text-[#ffd43b] font-bold">{rec.winnerLeaderName}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs font-mono-num bg-[#120d08] border border-[#3d2e1e] p-3">
            <div>
              <div className="text-[10px] text-[#8c7b63]">实际历时</div>
              <div className="text-[#f0e6d2] font-bold mt-0.5">{fmtClock(rec.actualSec)}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#8c7b63]">沙城城门</div>
              <div className={rec.gateBroken ? 'text-[#fb923c] font-bold mt-0.5' : 'text-[#7ce8a8] font-bold mt-0.5'}>
                {rec.gateBroken ? `已破 (${rec.gateBrokenAtSec !== undefined ? fmtClock(rec.gateBrokenAtSec) : '--'})` : '固若金汤'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#8c7b63]">战场总击杀</div>
              <div className="text-[#ffd43b] font-bold mt-0.5">{rec.totalKills}</div>
            </div>
          </div>

          <div className="bg-[#16100a] border border-[#4a3721] p-3 text-left space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#c9ae7a]">全场战神 MVP</span>
              <span className="font-bold text-[#ffd43b] font-mono-num">
                {rec.mvpName} [{rec.mvpGuildName}] · {rec.mvpKills}杀
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#c9ae7a]">我的贡献 ({rec.playerGuildName})</span>
              <span className="font-mono-num text-[#f0e6d2]">
                {rec.playerKills}杀 · 破门 {rec.playerGateDamage.toLocaleString()}
                {rec.playerWon && <span className="text-[#7ce8a8] font-bold ml-1.5">胜利</span>}
              </span>
            </div>
            <div className="border-t border-[#2d2217] pt-2 mt-2 space-y-1">
              {rec.guildSummary.map((gs) => (
                <div key={gs.name} className="flex items-center justify-between text-[11px] font-mono-num">
                  <span style={{ color: gs.color }} className="font-bold">{gs.name}</span>
                  <span className="text-[#c7b698]">{gs.kills}杀 · 占宫 {fmtHold(gs.holdSeconds)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                engine.dismissSettlementModal();
                onOpenHistory();
              }}
              className="mir-btn py-2 text-xs cursor-pointer whitespace-nowrap"
            >
              攻城历史
            </button>
            <button
              type="button"
              onClick={() => {
                engine.dismissSettlementModal();
                engine.startSiegeNow(true, 5);
              }}
              className="mir-btn-primary py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              5分钟再战
            </button>
            <button
              type="button"
              onClick={() => {
                engine.dismissSettlementModal();
                engine.suppressCanvasInput(180);
              }}
              className="mir-btn py-2 text-xs cursor-pointer whitespace-nowrap"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
