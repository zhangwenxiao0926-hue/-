import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChatChannel, EquipSlot, HudSnapshot, ItemInstance, PkMode } from '../game/types';
import { getDisplayItemName, ITEMS } from '../game/config/items';
import { SKILLS } from '../game/config/skills';
import { QUESTS } from '../game/config/quests';
import { buildMapGrid, TileKind } from '../game/config/maps';
import { getItemIconUrl } from '../game/systems/textures';
import { compareEquipItems, EQUIP_SLOT_LABELS } from '../game/systems/equipmentEval';
import { GameEngine } from '../game/engine/GameEngine';
import { CharacterPanel, InventoryPanel, SkillsPanel, TooltipCallbacks } from './CorePanels';
import { GuildPanel, NpcDialog, WorldMapPanel } from './WorldAndGuildPanels';
import { FriendsPanel, GmPanel, PartyPanel, QuestsPanel, SettingsPanel } from './SocialAndGmPanels';
import { SiegePanel, SiegeSettlementModal, SiegeTabKey } from './SiegePanel';
import { MarketAndEcoPanel } from './MarketAndEcoPanel';
import { WorldGuidePanel } from './WorldGuidePanel';
import { SIEGE_PHASE_ORDER, SIEGE_PHASE_SHORT } from '../game/systems/siegeTactics';
import { ItemPriceHint, ItemTooltip } from './ItemTooltip';
import {
  User,
  Backpack,
  BookOpen,
  Crown,
  Map as MapIcon,
  Users,
  UserPlus,
  ScrollText,
  Settings,
  Wrench,
  Volume2,
  VolumeX,
  Hand,
  Skull,
  Swords,
  Shield,
  Store,
  ChevronDown,
  ChevronUp,
  Navigation,
  Sparkles,
  CheckCircle2,
  X,
} from 'lucide-react';

type PanelKey =
  | null
  | 'character'
  | 'bag'
  | 'skills'
  | 'guild'
  | 'siege'
  | 'market'
  | 'guide'
  | 'worldMap'
  | 'party'
  | 'friends'
  | 'quests'
  | 'settings'
  | 'gm';

const PK_MODE_META: Record<PkMode, { label: string; color: string }> = {
  peace: { label: '和平', color: '#7ce8a8' },
  all: { label: '全体', color: '#f87171' },
  guild: { label: '行会', color: '#fbbf24' },
  group: { label: '组队', color: '#60a5fa' },
  karma: { label: '善恶', color: '#e6a6ff' },
};
const PK_MODE_ORDER: PkMode[] = ['peace', 'guild', 'group', 'karma', 'all'];

const CHAT_TABS: { id: ChatChannel; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'system', label: '系统' },
  { id: 'guild', label: '行会' },
  { id: 'loot', label: '掉落' },
  { id: 'siege', label: '攻城' },
  { id: 'whisper', label: '私聊' },
];

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function normalizeEventKey(e: KeyboardEvent): string {
  if (e.key === ' ') return 'Space';
  if (e.key.length === 1) return e.key.toUpperCase();
  return e.key;
}

const ActiveBuffStrip: React.FC<{
  buffs: HudSnapshot['buffs'];
  summonInfo: HudSnapshot['summonInfo'];
}> = React.memo(({ buffs, summonInfo }) => {
  const [nowTick, setNowTick] = useState(() => Date.now());
  const hasAnyBuff =
    buffs.magicShieldUntil > nowTick ||
    buffs.ghostShieldUntil > nowTick ||
    buffs.holyArmorUntil > nowTick ||
    buffs.stealthUntil > nowTick ||
    buffs.fireSlashReadyUntil > nowTick ||
    buffs.poisonUntil > nowTick;

  useEffect(() => {
    setNowTick(Date.now());
    if (
      buffs.magicShieldUntil <= Date.now() &&
      buffs.ghostShieldUntil <= Date.now() &&
      buffs.holyArmorUntil <= Date.now() &&
      buffs.stealthUntil <= Date.now() &&
      buffs.fireSlashReadyUntil <= Date.now() &&
      buffs.poisonUntil <= Date.now()
    ) {
      return;
    }
    const id = window.setInterval(() => setNowTick(Date.now()), 500);
    return () => clearInterval(id);
  }, [
    buffs.magicShieldUntil,
    buffs.ghostShieldUntil,
    buffs.holyArmorUntil,
    buffs.stealthUntil,
    buffs.fireSlashReadyUntil,
    buffs.poisonUntil,
  ]);

  const activeBuffs: { label: string; sec: number; color: string }[] = [];
  if (buffs.magicShieldUntil > nowTick) {
    activeBuffs.push({ label: '魔法盾', sec: Math.ceil((buffs.magicShieldUntil - nowTick) / 1000), color: '#60a5fa' });
  }
  if (buffs.ghostShieldUntil > nowTick) {
    activeBuffs.push({ label: '幽灵盾', sec: Math.ceil((buffs.ghostShieldUntil - nowTick) / 1000), color: '#a78bfa' });
  }
  if (buffs.holyArmorUntil > nowTick) {
    activeBuffs.push({ label: '神圣战甲', sec: Math.ceil((buffs.holyArmorUntil - nowTick) / 1000), color: '#facc15' });
  }
  if (buffs.stealthUntil > nowTick) {
    activeBuffs.push({ label: '隐身', sec: Math.ceil((buffs.stealthUntil - nowTick) / 1000), color: '#94a3b8' });
  }
  if (buffs.fireSlashReadyUntil > nowTick) {
    activeBuffs.push({ label: '烈火蓄力', sec: Math.ceil((buffs.fireSlashReadyUntil - nowTick) / 1000), color: '#fb923c' });
  }
  if (buffs.poisonUntil > nowTick) {
    activeBuffs.push({ label: '中毒', sec: Math.ceil((buffs.poisonUntil - nowTick) / 1000), color: '#4ade80' });
  }

  if (!hasAnyBuff && activeBuffs.length === 0 && !summonInfo) return null;

  return (
    <div className="flex flex-col gap-1">
      {summonInfo && (
        <div className="bg-[#120e0a]/88 border border-[#4f6e5b] px-2.5 py-1 text-[11px] min-w-[148px]">
          <div className="flex items-center justify-between text-[#a7f3d0] font-bold">
            <span>{summonInfo.name}</span>
            <span className="font-mono-num text-[10px]">Lv.{summonInfo.level}</span>
          </div>
          <div className="mt-0.5 h-1.5 bg-[#0b0d0c] border border-[#2f4738] overflow-hidden">
            <div
              className="h-full bg-[#34d399]"
              style={{ width: `${Math.max(0, Math.min(100, (summonInfo.hp / summonInfo.maxHp) * 100))}%` }}
            />
          </div>
        </div>
      )}
      {activeBuffs.length > 0 && (
        <div className="flex flex-wrap gap-1 max-w-[260px]">
          {activeBuffs.map((b) => (
            <div
              key={b.label}
              className="bg-[#120e0a]/88 border px-1.5 py-0.5 text-[10px] font-mono-num whitespace-nowrap"
              style={{ borderColor: b.color, color: b.color }}
            >
              {b.label} {b.sec}s
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

export const GameHUD: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onReturnLogin: () => void;
  onResetComplete: () => void;
}> = ({ snap, engine, onReturnLogin, onResetComplete }) => {
  const [activePanel, setActivePanel] = useState<PanelKey>(null);
  const [siegeTab, setSiegeTab] = useState<SiegeTabKey>('overview');
  const [marketInitialTab, setMarketInitialTab] = useState<'market' | 'stall' | 'prices' | 'ledger'>('market');
  const [chatTab, setChatTab] = useState<ChatChannel>('all');
  const [chatInput, setChatInput] = useState('');
  const [tooltip, setTooltip] = useState<{
    item: ItemInstance | null;
    configId?: string;
    x: number;
    y: number;
    priceHint?: ItemPriceHint;
    hoveredEquipSlot?: EquipSlot;
  } | null>(null);

  const [minimapPing, setMinimapPing] = useState<{ x: number; y: number; until: number } | null>(null);
  const minimapPingTimerRef = useRef<number | null>(null);
  const chatListRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement>(null);
  const mapBgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapBgIdRef = useRef<string>('');

  const hasUrlDevFlag = useMemo(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      return sp.get('dev') === '1' || sp.get('gm') === '1';
    } catch {
      return false;
    }
  }, []);
  const isDevMode = Boolean(snap.player.settings.devMode || hasUrlDevFlag);
  const showGmButton = isDevMode;

  const closeActivePanel = () => {
    setActivePanel(null);
    setTooltip(null);
    engine.suppressCanvasInput(180);
  };

  const openPanel = (key: Exclude<PanelKey, null>) => {
    if (key === 'siege') setSiegeTab('overview');
    if (key === 'market') setMarketInitialTab('market');
    engine.closeNpc();
    setTooltip(null);
    setActivePanel(key);
  };

  const togglePanel = (key: Exclude<PanelKey, null>) => {
    if (key === 'siege') setSiegeTab('overview');
    if (key === 'market') setMarketInitialTab('market');
    setTooltip(null);
    setActivePanel((prev) => {
      if (prev === key) {
        engine.suppressCanvasInput(180);
        return null;
      }
      engine.closeNpc();
      return key;
    });
  };

  const tt: TooltipCallbacks = useMemo(
    () => ({
      onHoverItem: (item, e, configId, priceHint, hoveredEquipSlot) => {
        setTooltip({ item, configId, x: e.clientX, y: e.clientY, priceHint, hoveredEquipSlot });
      },
      onLeaveItem: () => setTooltip(null),
    }),
    []
  );

  useEffect(() => {
    return () => {
      if (minimapPingTimerRef.current !== null) {
        window.clearTimeout(minimapPingTimerRef.current);
      }
    };
  }, []);

  // Apply global UI scale & text size multipliers cleanly on :root
  useEffect(() => {
    const uiScaleMul =
      snap.player.settings.uiScale === 'compact'
        ? 0.92
        : snap.player.settings.uiScale === 'large'
        ? 1.08
        : 1.0;
    const fontMul =
      snap.player.settings.fontSize === 'xlarge'
        ? 1.24
        : snap.player.settings.fontSize === 'large'
        ? 1.12
        : 1.0;
    const root = document.documentElement;
    root.style.setProperty('--mir-ui-scale', String(uiScaleMul));
    root.style.setProperty('--mir-font-mul', String(fontMul));
    return () => {
      root.style.setProperty('--mir-ui-scale', '1');
      root.style.setProperty('--mir-font-mul', '1');
    };
  }, [snap.player.settings.uiScale, snap.player.settings.fontSize]);

  // Ensure NPC dialogs and floating panels never overlap
  useEffect(() => {
    if (snap.activeNpc) {
      setActivePanel(null);
      setTooltip(null);
    }
  }, [snap.activeNpc]);

  // Close GM panel automatically if dev mode is turned off
  useEffect(() => {
    if (!isDevMode && activePanel === 'gm') {
      setActivePanel(null);
    }
  }, [isDevMode, activePanel]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    const el = chatListRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [snap.chat.length, chatTab]);

  // Bake static minimap terrain once per map change
  useEffect(() => {
    const cfg = snap.mapConfig;
    if (mapBgIdRef.current === cfg.id && mapBgCanvasRef.current) return;
    mapBgIdRef.current = cfg.id;

    const data = buildMapGrid(cfg);
    const off = document.createElement('canvas');
    off.width = 160;
    off.height = 120;
    const ctx = off.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0c0907';
    ctx.fillRect(0, 0, off.width, off.height);

    const sx = off.width / data.width;
    const sy = off.height / data.height;

    const isTomb = cfg.theme === 'tomb';
    const isZuma = cfg.theme === 'temple' && cfg.id.startsWith('zuma');
    for (let y = 0; y < data.height; y++) {
      for (let x = 0; x < data.width; x++) {
        const idx = y * data.width + x;
        const t = data.tiles[idx] as TileKind;
        const blocked = data.solid[idx] === 1;
        let col = '#2a241b';
        if (t === TileKind.Grass) col = '#25321e';
        else if (t === TileKind.GrassDark) col = '#1c2617';
        else if (t === TileKind.Dirt) col = '#3c3021';
        else if (t === TileKind.Stone) col = isTomb ? '#3a2b20' : isZuma ? '#2c2e24' : '#3d3933';
        else if (t === TileKind.SafeStone) col = '#4f4634';
        else if (t === TileKind.Sand) col = '#4f4029';
        else if (t === TileKind.SandStone) col = '#5c4a2f';
        else if (t === TileKind.CaveFloor) col = isTomb ? '#3a2b20' : '#232024';
        else if (t === TileKind.CaveWall) col = isTomb ? '#1d130d' : isZuma ? '#141610' : '#110f12';
        else if (t === TileKind.Water) col = '#162f42';
        else if (t === TileKind.TempleFloor) col = isZuma ? '#2c2e24' : isTomb ? '#3a2b20' : '#332822';
        else if (t === TileKind.RedMoonFloor) col = '#341c1d';
        else if (t === TileKind.Carpet) col = '#662020';
        else if (t === TileKind.WoodFloor) col = '#47301e';
        else if (t === TileKind.CityWall) col = '#70604a';
        else if (t === TileKind.CityGate) col = '#c27a2c';
        if (blocked && t !== TileKind.Water && t !== TileKind.CityWall && t !== TileKind.CityGate) {
          col = isTomb ? '#211711' : isZuma ? '#161812' : '#14110e';
        }
        ctx.fillStyle = col;
        ctx.fillRect(Math.floor(x * sx), Math.floor(y * sy), Math.ceil(sx), Math.ceil(sy));
      }
    }

    // Safe zone rings
    ctx.strokeStyle = 'rgba(124, 232, 168, 0.45)';
    ctx.lineWidth = 1;
    for (const sz of cfg.safeZones) {
      ctx.beginPath();
      ctx.ellipse(sz.x * sx, sz.y * sy, sz.radius * sx, sz.radius * sy, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    mapBgCanvasRef.current = off;
  }, [snap.mapConfig]);

  // Draw live minimap entities
  useEffect(() => {
    const canvas = minimapCanvasRef.current;
    const bg = mapBgCanvasRef.current;
    if (!canvas || !bg) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(bg, 0, 0);
    const sx = canvas.width / snap.mapConfig.width;
    const sy = canvas.height / snap.mapConfig.height;

    for (const ent of snap.minimapEntities) {
      const ex = ent.x * sx;
      const ey = ent.y * sy;
      if (ent.kind === 'portal') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(ex - 2, ey - 2, 4, 4);
      } else if (ent.kind === 'npc') {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
      } else if (ent.kind === 'gate') {
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(ex - 3, ey - 2, 6, 4);
      } else if (ent.kind === 'boss') {
        ctx.fillStyle = '#ff3b30';
        ctx.fillRect(ex - 3, ey - 1, 6, 2);
        ctx.fillRect(ex - 1, ey - 3, 2, 6);
        ctx.fillStyle = '#ffd43b';
        ctx.fillRect(ex - 1, ey - 1, 2, 2);
      } else if (ent.kind === 'monster') {
        ctx.fillStyle = '#c9413b';
        ctx.fillRect(ex - 1, ey - 1, 2, 2);
      } else if (ent.kind === 'ai_ally') {
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
      } else if (ent.kind === 'ai_enemy') {
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
      } else if (ent.kind === 'ai_neutral') {
        ctx.fillStyle = '#93c5fd';
        ctx.fillRect(ex - 1, ey - 1, 2, 2);
      } else if (ent.kind === 'summon') {
        ctx.fillStyle = '#a7f3d0';
        ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
      }
      if (ent.isQuestTarget) {
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 1;
        ctx.strokeRect(ex - 4, ey - 4, 8, 8);
      }
    }

    // Auto-walk ping cross marker
    if (minimapPing && minimapPing.until > Date.now()) {
      const tx = minimapPing.x * sx;
      const ty = minimapPing.y * sy;
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx - 4, ty);
      ctx.lineTo(tx + 4, ty);
      ctx.moveTo(tx, ty - 4);
      ctx.lineTo(tx, ty + 4);
      ctx.stroke();
    }

    // Player marker (crisp white crosshair dot)
    const px = snap.player.x * sx;
    const py = snap.player.y * sy;
    ctx.fillStyle = '#000000';
    ctx.fillRect(px - 3, py - 3, 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 2, py - 2, 4, 4);
  }, [snap.minimapEntities, snap.player.x, snap.player.y, snap.mapConfig.width, snap.mapConfig.height, minimapPing]);

  const handleMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const gx = Math.max(1, Math.min(snap.mapConfig.width - 2, Math.floor(rx * snap.mapConfig.width)));
    const gy = Math.max(1, Math.min(snap.mapConfig.height - 2, Math.floor(ry * snap.mapConfig.height)));
    engine.walkToTile(gx, gy, true);
    setMinimapPing({ x: gx, y: gy, until: Date.now() + 3000 });
    if (minimapPingTimerRef.current !== null) window.clearTimeout(minimapPingTimerRef.current);
    minimapPingTimerRef.current = window.setTimeout(() => {
      setMinimapPing(null);
      minimapPingTimerRef.current = null;
    }, 3000);
  };

  // Global keyboard shortcuts respecting custom keyBindings & single-layer Esc window management
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (inInput) {
          target.blur();
          return;
        }
        if (snap.siege.showSettlementModal) {
          engine.dismissSettlementModal();
          engine.suppressCanvasInput(180);
          return;
        }
        if (snap.activeNpc) {
          engine.closeNpc();
          return;
        }
        if (activePanel) {
          setActivePanel(null);
          setTooltip(null);
          engine.suppressCanvasInput(180);
          return;
        }
        if (snap.target) {
          engine.clearTarget();
          engine.suppressCanvasInput(140);
          return;
        }
        return;
      }

      if (e.key === 'Enter' && !inInput) {
        e.preventDefault();
        chatInputRef.current?.focus();
        return;
      }

      if (inInput || snap.isDead || snap.siege.showSettlementModal) return;

      const key = normalizeEventKey(e);
      const kb = snap.player.settings.keyBindings;

      if (e.key === '`' || e.key === '~') {
        e.preventDefault();
        if (!isDevMode) {
          engine.addChat('system', '当前为普通模式，请在「系统设置 → 开发调试模式」开启后再打开 GM 调试面板。', '#c4b294');
          return;
        }
        togglePanel('gm');
        return;
      }

      // Skill slots F1..F8
      const skillIdx = kb.skills.findIndex((k) => k.toUpperCase() === key.toUpperCase());
      if (skillIdx >= 0) {
        e.preventDefault();
        const sid = snap.player.quickSkills[skillIdx];
        if (sid) engine.castSkill(sid);
        return;
      }

      // Potion slots 1..6
      const potIdx = kb.potions.findIndex((k) => k.toUpperCase() === key.toUpperCase());
      if (potIdx >= 0) {
        e.preventDefault();
        engine.useQuickPotion(potIdx);
        return;
      }

      if (key.toUpperCase() === kb.character.toUpperCase()) {
        e.preventDefault();
        togglePanel('character');
      } else if (key.toUpperCase() === kb.bag.toUpperCase()) {
        e.preventDefault();
        togglePanel('bag');
      } else if (key.toUpperCase() === kb.skillPanel.toUpperCase()) {
        e.preventDefault();
        togglePanel('skills');
      } else if (key.toUpperCase() === kb.guild.toUpperCase()) {
        e.preventDefault();
        togglePanel('guild');
      } else if (key.toUpperCase() === 'V') {
        e.preventDefault();
        togglePanel('siege');
      } else if (key.toUpperCase() === 'T') {
        e.preventDefault();
        togglePanel('market');
      } else if (key.toUpperCase() === 'H') {
        e.preventDefault();
        togglePanel('guide');
      } else if (key.toUpperCase() === kb.worldMap.toUpperCase()) {
        e.preventDefault();
        togglePanel('worldMap');
      } else if (key.toUpperCase() === kb.pickup.toUpperCase()) {
        e.preventDefault();
        engine.pickupNearest();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    snap.player.settings.keyBindings,
    snap.player.quickSkills,
    snap.activeNpc,
    snap.target,
    snap.isDead,
    snap.siege.showSettlementModal,
    activePanel,
    isDevMode,
    engine,
  ]);

  const handleSendChat = () => {
    const trimmed = chatInput.trim();
    if (!trimmed) {
      chatInputRef.current?.blur();
      return;
    }
    const channel: ChatChannel = chatTab === 'guild' ? 'guild' : 'all';
    engine.sendPlayerChat(channel, trimmed);
    setChatInput('');
  };

  const cyclePkMode = () => {
    const idx = PK_MODE_ORDER.indexOf(snap.player.pkMode);
    const next = PK_MODE_ORDER[(idx + 1) % PK_MODE_ORDER.length];
    engine.setPkMode(next);
  };

  const hpPct = snap.stats.maxHp > 0 ? Math.max(0, Math.min(100, (snap.player.hp / snap.stats.maxHp) * 100)) : 0;
  const mpPct = snap.stats.maxMp > 0 ? Math.max(0, Math.min(100, (snap.player.mp / snap.stats.maxMp) * 100)) : 0;
  const expPct = snap.expNeeded > 0 ? Math.max(0, Math.min(100, (snap.player.exp / snap.expNeeded) * 100)) : 100;

  const visibleChat = useMemo(() => {
    if (chatTab === 'all') return snap.chat.slice(-45);
    return snap.chat.filter((m) => m.channel === chatTab).slice(-45);
  }, [snap.chat, chatTab]);

  const unclaimedQuests = snap.player.quests.filter((q) => q.completed && !q.claimed).length;
  const pkMeta = PK_MODE_META[snap.player.pkMode];
  const occupyingGuild = engine.getGuild(snap.siege.occupyingGuildId);

  const dockButtons: {
    key: Exclude<PanelKey, null>;
    label: string;
    hotkey?: string;
    icon: React.ReactNode;
    badge?: number;
    accent?: boolean;
    tier: 'core' | 'advanced';
  }[] = [
    { key: 'character', label: '人物', hotkey: snap.player.settings.keyBindings.character, icon: <User className="w-3.5 h-3.5" />, tier: 'core' },
    {
      key: 'bag',
      label: '背包',
      hotkey: snap.player.settings.keyBindings.bag,
      icon: <Backpack className="w-3.5 h-3.5" />,
      accent: snap.onboarding.step === 'equip' || Boolean(snap.equipPrompt),
      tier: 'core',
    },
    { key: 'skills', label: '技能', hotkey: snap.player.settings.keyBindings.skillPanel, icon: <BookOpen className="w-3.5 h-3.5" />, tier: 'core' },
    {
      key: 'quests',
      label: '任务',
      icon: <ScrollText className="w-3.5 h-3.5" />,
      badge: unclaimedQuests,
      accent: unclaimedQuests > 0,
      tier: 'core',
    },
    { key: 'guide', label: '打宝', hotkey: 'H', icon: <Skull className="w-3.5 h-3.5 text-[#ff9f43]" />, tier: 'core' },
    { key: 'worldMap', label: '地图', hotkey: snap.player.settings.keyBindings.worldMap, icon: <MapIcon className="w-3.5 h-3.5" />, tier: 'core' },
    { key: 'guild', label: '行会', hotkey: snap.player.settings.keyBindings.guild, icon: <Crown className="w-3.5 h-3.5 text-[#ffd43b]" />, tier: 'advanced' },
    { key: 'siege', label: '攻沙', hotkey: 'V', icon: <Swords className="w-3.5 h-3.5 text-[#ff6b4a]" />, accent: snap.siege.active, tier: 'advanced' },
    { key: 'market', label: '交易', hotkey: 'T', icon: <Store className="w-3.5 h-3.5 text-[#66f0a8]" />, accent: snap.economy.stallOpen, tier: 'advanced' },
    { key: 'party', label: '组队', icon: <Users className="w-3.5 h-3.5" />, tier: 'advanced' },
    { key: 'friends', label: '好友', icon: <UserPlus className="w-3.5 h-3.5" />, tier: 'advanced' },
    { key: 'settings', label: '设置', icon: <Settings className="w-3.5 h-3.5" />, tier: 'advanced' },
  ];
  if (showGmButton) {
    dockButtons.push({ key: 'gm', label: 'GM', hotkey: '`', icon: <Wrench className="w-3.5 h-3.5 text-[#ff9f43]" />, tier: 'advanced' });
  }

  const isBeginnerStage = snap.player.level < 10 && !snap.onboarding.completed;
  const activeQuestProg = snap.player.quests.find((q) => !q.claimed) || null;
  const activeQuestCfg = activeQuestProg ? QUESTS.find((q) => q.id === activeQuestProg.questId) || null : null;
  const showOnboardingCard = !snap.onboarding.completed && !snap.onboarding.skipped && snap.onboarding.step !== 'done';
  const onboardingMeta = (() => {
    const step = snap.onboarding.step;
    if (step === 'move') {
      return {
        index: '1/5',
        title: '第一步：移动角色',
        desc: '左键点击地面缓步移动，或右键点击地面快速奔跑，先向周围走动几步熟悉操作。',
      };
    }
    if (step === 'attack') {
      const clsTip =
        snap.player.playerClass === 'mage'
          ? '左键点击【稻草人】攻击，或按 F1 施放【火球术】击杀 5 只稻草人。'
          : snap.player.playerClass === 'taoist'
          ? '左键点击【稻草人】近身斩杀；按 F1【治愈术】可随时回血，共击杀 5 只。'
          : '左键点击附近【稻草人】挥剑攻击，击杀 5 只稻草人（基础剑术已被动生效）。';
      return { index: '2/5', title: '第二步：击杀 5 只稻草人', desc: clsTip };
    }
    if (step === 'claim') {
      return {
        index: '3/5',
        title: '第三步：领取任务奖励',
        desc: '已完成稻草人试炼！可直接点击“立即领奖”，或寻路找【银杏老兵】交付并获得青铜剑。',
      };
    }
    if (step === 'equip') {
      return {
        index: '4/5',
        title: '第四步：穿戴青铜剑',
        desc: '你已升至 3 级并获得【青铜剑】！点击下方“立即穿戴”或打开背包 (B) 换上新武器。',
      };
    }
    return {
      index: '5/5',
      title: '第五步：继续挑战钉耙猫',
      desc: '换上青铜剑后向山谷东侧寻找【钉耙猫】迎战吧！也可按 H 查看当前等级打宝路线。',
    };
  })();

  return (
    <div className="fixed inset-0 pointer-events-none select-none overflow-hidden z-20">
      {/* ==================== TOP-CENTER: Siege Strip + Target Bar + Banner ==================== */}
      <div className="absolute top-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[90vw]">
        {/* Sabuk Siege Live Bar */}
        {snap.siege.active && (() => {
          const curIdx = SIEGE_PHASE_ORDER.indexOf(snap.siege.phase);
          const gateRatio = snap.siege.gateMaxHp > 0 ? Math.max(0, Math.round((snap.siege.gateHp / snap.siege.gateMaxHp) * 100)) : 0;
          const totalAlive = snap.siege.guildStats.reduce((s, g) => s + g.aliveCount, 0);
          return (
            <div className="pointer-events-auto bg-[#180f0a]/94 border border-[#a86c28] shadow-[0_4px_18px_rgba(0,0,0,0.88)] overflow-hidden">
              <div className="hidden md:grid grid-cols-6 border-b border-[#3a2818] bg-[#100a07] text-[9px] font-mono-num">
                {SIEGE_PHASE_ORDER.map((ph, i) => (
                  <div
                    key={ph}
                    className={`px-2 py-0.5 text-center border-r last:border-r-0 border-[#291d12] whitespace-nowrap ${
                      snap.siege.phase === ph
                        ? 'bg-[#3d2210] text-[#ffd43b] font-bold'
                        : curIdx > i
                        ? 'text-[#89b88a]'
                        : 'text-[#625442]'
                    }`}
                  >
                    {SIEGE_PHASE_SHORT[ph]}
                  </div>
                ))}
              </div>
              <div className="px-3 py-1.5 flex items-center gap-2.5 text-xs">
                <div className="flex items-center gap-1.5 text-[#ffd43b] font-display font-bold whitespace-nowrap">
                  <Swords className="w-3.5 h-3.5 text-[#ff6b4a]" />
                  {snap.siege.phaseLabel}
                </div>
                <span className="font-mono-num text-[#ffb86c] font-bold whitespace-nowrap">
                  {formatTimer(snap.siege.remainingSec)}
                </span>
                <div className="hidden sm:flex items-center gap-1.5 whitespace-nowrap">
                  <span className="text-[#a8967a] text-[10px]">城门</span>
                  <div className="w-16 h-2 bg-[#120a07] border border-[#5a3b20] overflow-hidden">
                    <div
                      className={`h-full ${gateRatio < 30 ? 'bg-[#dc2626]' : 'bg-gradient-to-r from-[#b45309] to-[#f59e0b]'}`}
                      style={{ width: `${snap.siege.gateBroken ? 0 : gateRatio}%` }}
                    />
                  </div>
                  <span className={`text-[10px] font-mono-num ${snap.siege.gateBroken ? 'text-[#f87171]' : 'text-[#f0e6d2]'}`}>
                    {snap.siege.gateBroken ? '已破' : `${gateRatio}%`}
                  </span>
                </div>
                <div className="hidden md:flex items-center gap-1 text-[11px] whitespace-nowrap">
                  <Shield className="w-3 h-3 text-[#d8b46c]" />
                  <span className="font-bold" style={{ color: occupyingGuild?.color || '#ffd43b' }}>
                    {occupyingGuild?.name || '铁血盟'}
                  </span>
                  <span
                    className={`text-[10px] font-mono-num ${
                      snap.siege.palaceContestStatus === 'contested'
                        ? 'text-[#f87171]'
                        : snap.siege.palaceContestStatus === 'capturing'
                        ? 'text-[#fbbf24]'
                        : 'text-[#7ce8a8]'
                    }`}
                  >
                    {snap.siege.palaceContestStatus === 'contested'
                      ? '激战'
                      : snap.siege.palaceContestStatus === 'capturing'
                      ? `夺旗${Math.round(snap.siege.captureProgress)}%`
                      : '稳固'}
                  </span>
                </div>
                <span className="hidden lg:inline text-[10px] font-mono-num text-[#b8a382] whitespace-nowrap">
                  存活 {totalAlive || snap.siege.activeAiCount}
                </span>
                <button
                  type="button"
                  onClick={() => togglePanel('siege')}
                  className="mir-btn px-2 py-0.5 text-[11px] text-[#ffd43b] font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  战况/指挥
                </button>
                <button
                  type="button"
                  onClick={() => engine.teleportToMap('sabuk_secret', 8, 24, 0)}
                  className="hidden sm:inline-block mir-btn px-2 py-0.5 text-[11px] text-[#c5a3ff] cursor-pointer whitespace-nowrap shrink-0"
                >
                  密道
                </button>
                <button
                  type="button"
                  onClick={() =>
                    engine.teleportToMap(
                      snap.siege.gateBroken || snap.siege.phase === 'palace' ? 'sabuk_palace' : 'sabuk_city',
                      snap.siege.gateBroken || snap.siege.phase === 'palace' ? 20 : 36,
                      snap.siege.gateBroken || snap.siege.phase === 'palace' ? 27 : 48,
                      0
                    )
                  }
                  className="mir-btn-primary px-2 py-0.5 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  {snap.siege.gateBroken || snap.siege.phase === 'palace' ? '皇宫' : '沙城'}
                </button>
              </div>
            </div>
          );
        })()}

        {/* Selected Target HP Bar (with explicit faction/type tag + clear button) */}
        {snap.target && (() => {
          const tgt = snap.target;
          let relBadge = '[怪物]';
          let badgeColor = '#e6d5b8';
          if (tgt.kind === 'gate') {
            relBadge = '[城防]';
            badgeColor = '#ff9f43';
          } else if (tgt.tier === 'boss') {
            relBadge = '[首领★]';
            badgeColor = '#ffd43b';
          } else if (tgt.tier === 'elite') {
            relBadge = '[精英◆]';
            badgeColor = '#ff9f43';
          } else if (tgt.kind === 'ai') {
            const pg = snap.player.guildId;
            const myG = pg ? engine.getGuild(pg) : undefined;
            const targetGuild = snap.player.guilds.find((g) => g.name === tgt.guildName);
            const isAlly = Boolean(pg && (myG?.name === tgt.guildName || (targetGuild && myG?.allies.includes(targetGuild.id))));
            const isEnemy = Boolean(
              tgt.nameColor === 'red' ||
              (pg && targetGuild && (myG?.enemies.includes(targetGuild.id) || (snap.siege.active && snap.mapConfig.isSiegeMap && !isAlly)))
            );
            const isDef = Boolean(snap.mapConfig.isSiegeMap && targetGuild?.id === snap.siege.ownerGuildId);
            if (isAlly) {
              relBadge = '[友军]';
              badgeColor = '#7ce8a8';
            } else if (isEnemy) {
              relBadge = '[敌对]';
              badgeColor = '#ff7676';
            } else if (isDef) {
              relBadge = '[守军]';
              badgeColor = '#fbbf24';
            } else {
              relBadge = '[中立]';
              badgeColor = '#93c5fd';
            }
          }
          return (
            <div className="pointer-events-auto bg-[#140f0b]/92 border border-[#755b3a] px-3 py-1.5 min-w-[248px] max-w-[88vw] shadow-[0_4px_14px_rgba(0,0,0,0.82)]">
              <div className="flex items-center justify-between gap-2.5 text-xs mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono-num font-bold shrink-0" style={{ color: badgeColor }}>
                    {relBadge}
                  </span>
                  <span
                    className="font-bold mir-text-shadow truncate"
                    style={{
                      color:
                        tgt.tier === 'boss'
                          ? '#ffd43b'
                          : tgt.tier === 'elite'
                          ? '#ff9f43'
                          : tgt.guildColor || (tgt.nameColor === 'red' ? '#f87171' : '#f5ebd6'),
                    }}
                  >
                    {tgt.name}
                    {tgt.guildName ? ` [${tgt.guildName}]` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {tgt.level !== undefined && (
                    <span className="text-[0.72rem] font-mono-num text-[#d4c2a2]">Lv.{tgt.level}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => engine.clearTarget()}
                    className="text-[#b8a586] hover:text-white cursor-pointer"
                    title="取消选中 (Esc)"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="h-3 bg-[#0e0907] border border-[#4a3222] relative overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#8b1818] via-[#cc2929] to-[#e0483e] transition-[width] duration-75"
                  style={{ width: `${tgt.maxHp > 0 ? Math.max(0, Math.min(100, (tgt.hp / tgt.maxHp) * 100)) : 0}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[0.68rem] font-mono-num text-white mir-text-shadow">
                  {Math.max(0, Math.floor(tgt.hp))} / {tgt.maxHp}
                </span>
              </div>
            </div>
          );
        })()}

        {/* Global Announcement Banner */}
        {snap.bannerAlert && (
          <div
            className={`px-5 py-1.5 border text-xs font-display font-bold tracking-wide shadow-[0_4px_18px_rgba(0,0,0,0.85)] mir-text-shadow text-center ${
              snap.bannerAlert.tone === 'crimson'
                ? 'bg-[#2c0e0e]/92 border-[#b91c1c] text-[#fecaca]'
                : snap.bannerAlert.tone === 'cyan'
                ? 'bg-[#0c1e29]/92 border-[#0284c7] text-[#bae6fd]'
                : 'bg-[#241a0c]/92 border-[#b08846] text-[#fde68a]'
            }`}
          >
            {snap.bannerAlert.text}
          </div>
        )}

        {/* Quest Completion Feedback Banner */}
        {snap.questCompletionFeedback && (() => {
          const fb = snap.questCompletionFeedback;
          return (
            <div className="pointer-events-auto bg-[#1b140c]/95 border border-[#c89d4c] shadow-[0_6px_22px_rgba(0,0,0,0.9)] px-3 py-2 w-[310px] max-w-[88vw]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-display font-bold text-[#7ce8a8]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#56e088] shrink-0" />
                  <span>任务达成：{fb.title}</span>
                </div>
                <button
                  type="button"
                  onClick={() => engine.dismissQuestCompletionFeedback()}
                  className="text-[#8f7e63] hover:text-white cursor-pointer"
                  title="关闭提示"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] font-mono-num text-[#d8c7a8]">
                <span className="text-[#8fd3ff]">经验 +{fb.rewardExp.toLocaleString()}</span>
                <span className="text-[#ffd43b]">金币 +{fb.rewardGold.toLocaleString()}</span>
                {fb.rewardItems?.map((ri) => (
                  <span key={ri.itemId} className="text-[#7ce8a8]">
                    {ITEMS[ri.itemId]?.name || ri.itemId}×{ri.count}
                  </span>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => engine.claimQuest(fb.questId)}
                  className="mir-btn-primary px-2.5 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                >
                  立即领取奖励
                </button>
                {fb.turnInNpcName && (
                  <button
                    type="button"
                    onClick={() => {
                      engine.walkToVeteranNpc();
                    }}
                    className="mir-btn px-2 py-1 text-[11px] text-[#f2d694] cursor-pointer whitespace-nowrap flex items-center gap-1"
                  >
                    <Navigation className="w-3 h-3" />
                    找{fb.turnInNpcName}交付
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* ==================== TOP-RIGHT: Minimap + Map Name + Coords ==================== */}
      <div className="absolute top-2.5 right-2.5 flex flex-col items-end gap-1.5">
        <div className="mir-panel mir-rivet-box pointer-events-auto p-1.5 w-[184px]">
          <div className="mir-panel-header flex items-center justify-between px-1.5 py-1 mb-1 text-[11px]">
            <span className="font-display font-bold text-[#f2d694] truncate">{snap.mapConfig.name}</span>
            <div className="flex items-center gap-1 shrink-0 ml-1">
              <button
                type="button"
                onClick={() => togglePanel('worldMap')}
                className="px-1 py-0.5 text-[9px] bg-[#2a1f14] border border-[#6b5332] text-[#e6cf9c] hover:text-[#ffd43b] hover:border-[#c49c56] cursor-pointer whitespace-nowrap"
                title="打开玛法世界地图 (M)"
              >
                大地图
              </button>
              <button
                type="button"
                onClick={() => engine.updateSettings({ muted: !snap.player.settings.muted })}
                className="text-[#a8967a] hover:text-[#ffd43b] cursor-pointer shrink-0"
                title={snap.player.settings.muted ? '开启声音' : '静音'}
              >
                {snap.player.settings.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
          <div
            className="relative border-2 border-[#4e3b24] shadow-[inset_0_0_8px_rgba(0,0,0,0.9)] overflow-hidden bg-[#0c0907]"
            title="点击小地图任意位置自动寻路"
          >
            <canvas
              ref={minimapCanvasRef}
              width={160}
              height={120}
              onClick={handleMinimapClick}
              className="block w-[166px] h-[124px] cursor-crosshair mir-pixelated"
            />
            <span className="absolute top-0.5 left-1/2 -translate-x-1/2 px-1 text-[8px] font-mono-num font-bold text-[#e6c47a] bg-black/55 pointer-events-none leading-tight">
              N
            </span>
          </div>
          <div className="flex items-center justify-between px-1 pt-1 text-[10px] font-mono-num bg-[#0e0b08]/80 border-t border-[#33271a] mt-1">
            <span className="text-[#d6c3a3]">
              [{Math.floor(snap.player.x)}:{Math.floor(snap.player.y)}]
            </span>
            <span className={snap.inSafeZone ? 'text-[#7ce8a8]' : 'text-[#f28b82]'}>
              {snap.inSafeZone ? '安全区' : '战斗区'}
            </span>
          </div>
        </div>

        {/* Right-side compact function dock */}
        {isBeginnerStage ? (
          <div className="pointer-events-auto flex flex-col gap-1.5 w-[min(152px,24vw)] min-w-[136px]">
            <div className="bg-[#120d09]/84 border border-[#6a5233] p-1">
              <div className="text-[0.68rem] text-[#e6c47a] font-bold px-0.5 pb-1 flex items-center justify-between">
                <span>基础功能</span>
                <span className="text-[0.64rem] font-mono-num text-[#b8a586]">新手优先</span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {dockButtons
                  .filter((b) => b.tier === 'core')
                  .map((btn) => {
                    const isOpen = activePanel === btn.key;
                    return (
                      <button
                        key={btn.key}
                        type="button"
                        onClick={() => togglePanel(btn.key)}
                        className={`relative px-1.5 py-1.5 text-[0.74rem] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 border transition-colors ${
                          isOpen
                            ? 'bg-[#3d2d1b] border-[#d4a554] text-[#fff1cc]'
                            : btn.accent
                            ? 'bg-[#331f10]/95 border-[#d4a554] text-[#ffd43b] hover:bg-[#472b15]'
                            : 'bg-[#1c150f]/92 border-[#6a5233] text-[#efe0c4] hover:bg-[#2a2016] hover:text-[#fff1cc]'
                        }`}
                        title={btn.hotkey ? `${btn.label} (${btn.hotkey})` : btn.label}
                      >
                        {btn.icon}
                        <span>{btn.label}</span>
                        {btn.badge !== undefined && btn.badge > 0 && (
                          <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-[#b91c1c] border border-[#facc15] text-[9px] text-white font-mono-num flex items-center justify-center">
                            {btn.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>
            <div className="bg-[#0e0b08]/80 border border-[#4a3a26] p-1">
              <div className="text-[0.68rem] text-[#b8a586] px-0.5 pb-1">进阶功能</div>
              <div className="grid grid-cols-2 gap-1">
                {dockButtons
                  .filter((b) => b.tier === 'advanced')
                  .map((btn) => {
                    const isOpen = activePanel === btn.key;
                    return (
                      <button
                        key={btn.key}
                        type="button"
                        onClick={() => togglePanel(btn.key)}
                        className={`relative px-1.5 py-1 text-[0.72rem] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 border transition-colors ${
                          isOpen
                            ? 'bg-[#3d2d1b] border-[#d4a554] text-[#fff1cc]'
                            : btn.accent
                            ? 'bg-[#331a12]/92 border-[#c2632d] text-[#ffd43b] hover:bg-[#472216]'
                            : 'bg-[#16110c]/90 border-[#524029] text-[#d4c5a9] hover:bg-[#241b13] hover:text-[#fff1cc]'
                        }`}
                        title={btn.hotkey ? `${btn.label} (${btn.hotkey})` : btn.label}
                      >
                        {btn.icon}
                        <span>{btn.label}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto grid grid-cols-2 gap-1 w-[min(152px,24vw)] min-w-[136px]">
            {dockButtons.map((btn) => {
              const isOpen = activePanel === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => togglePanel(btn.key)}
                  className={`relative px-1.5 py-1.5 text-[0.74rem] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 border transition-colors ${
                    isOpen
                      ? 'bg-[#3d2d1b] border-[#d4a554] text-[#fff1cc]'
                      : btn.accent
                      ? 'bg-[#331a12]/92 border-[#c2632d] text-[#ffd43b] hover:bg-[#472216]'
                      : 'bg-[#1a140e]/90 border-[#644e32] text-[#e8d9bc] hover:bg-[#2a2016] hover:text-[#fff1cc]'
                  }`}
                  title={btn.hotkey ? `${btn.label} (${btn.hotkey})` : btn.label}
                >
                  {btn.icon}
                  <span>{btn.label}</span>
                  {btn.badge !== undefined && btn.badge > 0 && (
                    <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-[#b91c1c] border border-[#facc15] text-[9px] text-white font-mono-num flex items-center justify-center">
                      {btn.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ==================== TOP-LEFT: Buffs + Collapsible Quest Tracker + Onboarding ==================== */}
      <div className="absolute top-2.5 left-2.5 flex flex-col gap-1.5 w-[min(276px,calc(100vw-210px))] max-h-[calc(100vh-286px)] overflow-y-auto mir-scroll pr-0.5 z-20">
        <ActiveBuffStrip buffs={snap.buffs} summonInfo={snap.summonInfo} />

        {/* Collapsible Current Quest Tracker */}
        {activeQuestProg && activeQuestCfg && (
          <div className="pointer-events-auto bg-[#120e09]/92 border border-[#6e5635] shadow-[0_4px_14px_rgba(0,0,0,0.82)]">
            <div className="flex items-center justify-between px-2 py-1 bg-[#1b140d] border-b border-[#3a2d1d]">
              <button
                type="button"
                onClick={() => setActivePanel('quests')}
                className="flex items-center gap-1.5 text-[11px] font-display font-bold text-[#f2d694] hover:text-[#ffd43b] cursor-pointer truncate"
                title="点击打开任务列表"
              >
                <ScrollText className="w-3 h-3 text-[#d8b46c] shrink-0" />
                <span className="truncate">{activeQuestCfg.title}</span>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <span
                  className={`px-1 py-0.5 text-[9px] font-mono-num border ${
                    activeQuestProg.completed
                      ? 'bg-[#173020] border-[#4ade80] text-[#7ce8a8]'
                      : 'bg-[#261c10] border-[#6b5332] text-[#ffd43b]'
                  }`}
                >
                  {activeQuestProg.completed
                    ? '可领奖'
                    : `${activeQuestProg.count}/${activeQuestCfg.targetCount}`}
                </span>
                <button
                  type="button"
                  onClick={() => engine.setTrackerCollapsed(!snap.onboarding.trackerCollapsed)}
                  className="text-[#a8967a] hover:text-white cursor-pointer p-0.5"
                  title={snap.onboarding.trackerCollapsed ? '展开任务追踪' : '折叠任务追踪'}
                >
                  {snap.onboarding.trackerCollapsed ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {!snap.onboarding.trackerCollapsed ? (
              <div className="px-2 py-1.5 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between text-[#d8c7a8]">
                  <span className="truncate">
                    目标：{activeQuestCfg.targetName}
                    {activeQuestProg.completed && activeQuestCfg.id === 'q_01_village' ? '（向银杏老兵复命或直接领奖）' : ''}
                  </span>
                  <span className="font-mono-num text-[#ffd43b] ml-1 shrink-0">
                    {activeQuestProg.count}/{activeQuestCfg.targetCount}
                  </span>
                </div>
                <div className="h-1.5 bg-[#0b0806] border border-[#3a2d1d] overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-150 ${
                      activeQuestProg.completed ? 'bg-[#34d399]' : 'bg-gradient-to-r from-[#8f6829] to-[#f2c14e]'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.round((activeQuestProg.count / activeQuestCfg.targetCount) * 100))}%`,
                    }}
                  />
                </div>
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] font-mono-num text-[#a8967a]">
                  <span>奖励：</span>
                  <span className="text-[#8fd3ff]">EXP+{activeQuestCfg.rewardExp}</span>
                  <span className="text-[#ffd43b]">金+{activeQuestCfg.rewardGold}</span>
                  {activeQuestCfg.rewardItems?.map((ri) => (
                    <span key={ri.itemId} className="text-[#7ce8a8]">
                      {ITEMS[ri.itemId]?.name || ri.itemId}×{ri.count}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 pt-0.5">
                  {activeQuestProg.completed ? (
                    <>
                      <button
                        type="button"
                        onClick={() => engine.claimQuest(activeQuestProg.questId)}
                        className="mir-btn-primary px-2 py-1 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        领取奖励
                      </button>
                      {activeQuestCfg.id === 'q_01_village' && (
                        <button
                          type="button"
                          onClick={() => engine.walkToVeteranNpc()}
                          className="mir-btn px-2 py-1 text-[10px] text-[#f2d694] cursor-pointer whitespace-nowrap flex items-center gap-1"
                        >
                          <Navigation className="w-3 h-3" />
                          寻路老兵
                        </button>
                      )}
                    </>
                  ) : snap.questHint ? (
                    <button
                      type="button"
                      onClick={() => engine.walkToQuestTarget()}
                      className="mir-btn px-2 py-0.5 text-[10px] text-[#ffd43b] cursor-pointer whitespace-nowrap flex items-center gap-1"
                    >
                      <Navigation className="w-3 h-3" />
                      寻路至{snap.questHint.label}
                    </button>
                  ) : (
                    <span className="text-[10px] text-[#9c8c72]">可按 M 查看世界地图前往对应区域</span>
                  )}
                </div>
              </div>
            ) : (
              activeQuestProg.completed && (
                <div className="px-2 py-1 flex items-center justify-between bg-[#141a13]">
                  <span className="text-[10px] text-[#7ce8a8]">奖励待领取</span>
                  <button
                    type="button"
                    onClick={() => engine.claimQuest(activeQuestProg.questId)}
                    className="mir-btn-primary px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                  >
                    领取奖励
                  </button>
                </div>
              )
            )}
          </div>
        )}

        {/* Single-Step Skippable Onboarding Card */}
        {showOnboardingCard && (
          <div className="pointer-events-auto bg-[#17120c]/94 border border-[#a8823c] shadow-[0_4px_16px_rgba(0,0,0,0.85)] px-2.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-display font-bold text-[#ffd43b]">
                <Sparkles className="w-3.5 h-3.5 text-[#f2c14e] shrink-0" />
                <span>{onboardingMeta.title}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[9px] font-mono-num text-[#a8967a]">{onboardingMeta.index}</span>
                <button
                  type="button"
                  onClick={() => engine.skipOnboarding()}
                  className="text-[10px] text-[#9c8c72] hover:text-[#ffd43b] underline decoration-[#9c8c72]/50 cursor-pointer"
                >
                  跳过引导
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#e2d4b8] leading-snug">{onboardingMeta.desc}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {snap.onboarding.step === 'attack' && snap.questHint && (
                <button
                  type="button"
                  onClick={() => engine.walkToQuestTarget()}
                  className="mir-btn px-2 py-0.5 text-[10px] text-[#ffd43b] cursor-pointer flex items-center gap-1"
                >
                  <Navigation className="w-3 h-3" />
                  寻路稻草人
                </button>
              )}
              {snap.onboarding.step === 'claim' && activeQuestProg?.completed && (
                <>
                  <button
                    type="button"
                    onClick={() => engine.claimQuest(activeQuestProg.questId)}
                    className="mir-btn-primary px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                  >
                    立即领奖
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.walkToVeteranNpc()}
                    className="mir-btn px-2 py-0.5 text-[10px] text-[#f2d694] cursor-pointer"
                  >
                    找银杏老兵
                  </button>
                </>
              )}
              {snap.onboarding.step === 'equip' && (
                <>
                  {snap.equipPrompt && (
                    <button
                      type="button"
                      onClick={() => engine.equipItemByUid(snap.equipPrompt!.item.uid, snap.equipPrompt!.slot)}
                      className="mir-btn-primary px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                    >
                      立即穿戴{ITEMS[snap.equipPrompt.item.configId]?.name || '青铜剑'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActivePanel('bag')}
                    className="mir-btn px-2 py-0.5 text-[10px] text-[#f2d694] cursor-pointer"
                  >
                    打开背包
                  </button>
                </>
              )}
              {snap.onboarding.step === 'rakecat' && (
                <>
                  {snap.questHint && (
                    <button
                      type="button"
                      onClick={() => engine.walkToQuestTarget()}
                      className="mir-btn-primary px-2 py-0.5 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                    >
                      <Navigation className="w-3 h-3" />
                      前往钉耙猫区
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActivePanel('guide');
                    }}
                    className="mir-btn px-2 py-0.5 text-[10px] text-[#f2d694] cursor-pointer"
                  >
                    升级路线(H)
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.skipOnboarding()}
                    className="mir-btn px-2 py-0.5 text-[10px] text-[#7ce8a8] cursor-pointer"
                  >
                    我知道了
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ==================== BOTTOM-LEFT: Chat & Loot Window ==================== */}
      <div className="hidden sm:flex flex-col absolute left-2.5 bottom-[122px] w-[min(372px,calc(100vw-300px))] min-w-[290px] pointer-events-auto bg-[#0d0a07]/88 border-2 border-[#644e32] shadow-[inset_0_0_16px_rgba(0,0,0,0.85),0_8px_22px_rgba(0,0,0,0.82)]">
        <div className="mir-panel-header flex items-center justify-between px-1.5 py-1 gap-1">
          <div className="flex gap-0.5 overflow-x-auto">
            {CHAT_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setChatTab(t.id)}
                className={`px-1.5 py-0.5 text-[0.7rem] cursor-pointer whitespace-nowrap shrink-0 ${
                  chatTab === t.id
                    ? 'bg-[#362819] text-[#ffd43b] font-bold border border-[#8c6b3a]'
                    : 'text-[#bfb094] hover:text-[#f5ebd6]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={cyclePkMode}
            className="px-1.5 py-0.5 text-[0.7rem] font-bold border border-[#5a452b] bg-[#1e1710] cursor-pointer whitespace-nowrap shrink-0"
            style={{ color: pkMeta.color }}
            title="点击切换攻击模式"
          >
            模式:{pkMeta.label}
          </button>
        </div>
        <div ref={chatListRef} className="h-[100px] md:h-[112px] overflow-y-auto mir-scroll px-2 py-1 space-y-0.5 text-[0.76rem] leading-[1.42]">
          {visibleChat.map((m) => (
            <div key={m.id} className="break-words mir-text-shadow" style={{ color: m.color || '#efe3cb' }}>
              <span className="text-[#a39175] font-mono-num text-[0.68rem] mr-1">[{m.timestamp.slice(0, 5)}]</span>
              {m.sender && <span className="font-bold mr-1">{m.sender}:</span>}
              <span>{m.text}</span>
            </div>
          ))}
        </div>
        <div className="flex border-t border-[#423422] bg-[#0b0907]/92">
          <input
            ref={chatInputRef}
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSendChat();
              }
            }}
            placeholder="按 Enter 输入聊天内容..."
            maxLength={80}
            className="flex-1 min-w-0 bg-transparent px-2 py-1 text-[0.76rem] text-[#f5ebd6] placeholder-[#9c896d] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSendChat}
            className="px-2.5 text-[0.72rem] text-[#e6c47a] hover:text-white border-l border-[#423422] cursor-pointer whitespace-nowrap shrink-0"
          >
            发送
          </button>
        </div>
      </div>

      {/* ==================== EQUIPMENT UPGRADE PROMPT ==================== */}
      {snap.equipPrompt && !snap.isDead && !snap.activeNpc && !activePanel && !snap.siege.showSettlementModal && (() => {
        const ep = snap.equipPrompt;
        const cfg = ITEMS[ep.item.configId];
        if (!cfg) return null;
        const curCfg = ep.currentItem ? ITEMS[ep.currentItem.configId] : null;
        const isDual = cfg.category === 'ring' || cfg.category === 'bracelet';
        const leftSlot: EquipSlot | null =
          cfg.category === 'ring' ? 'ringL' : cfg.category === 'bracelet' ? 'braceletL' : null;
        const rightSlot: EquipSlot | null =
          cfg.category === 'ring' ? 'ringR' : cfg.category === 'bracelet' ? 'braceletR' : null;
        const leftCur = leftSlot ? snap.player.equipment[leftSlot] ?? null : null;
        const rightCur = rightSlot ? snap.player.equipment[rightSlot] ?? null : null;
        const bothDualFilled = Boolean(isDual && leftCur && rightCur && leftSlot && rightSlot);

        return (
          <div
            data-testid="equip-upgrade-prompt"
            className="pointer-events-auto absolute bottom-[114px] left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-[148px] w-[276px] max-w-[92vw] z-25 bg-[#16110c]/95 border border-[#b08846] shadow-[0_6px_22px_rgba(0,0,0,0.88)] p-2.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-display font-bold text-[#ffd43b]">
                {bothDualFilled ? '新首饰可替换（请选择左/右槽位）' : `新装备可穿戴 · ${EQUIP_SLOT_LABELS[ep.slot]}`}
              </span>
              <button
                type="button"
                onClick={() => engine.dismissEquipPrompt(ep.item.uid)}
                className="text-[#8f7e63] hover:text-white cursor-pointer"
                title="暂不提示"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 mir-slot flex items-center justify-center shrink-0">
                <img src={getItemIconUrl(cfg.iconKey, cfg.iconColor)} alt={cfg.name} className="w-7 h-7" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#fff1cc] truncate">{getDisplayItemName(ep.item)}</div>
                <div className="text-[10px] text-[#9c8c72] truncate">
                  {bothDualFilled
                    ? `左: ${getDisplayItemName(leftCur!)} / 右: ${getDisplayItemName(rightCur!)}`
                    : curCfg
                    ? `替换${EQUIP_SLOT_LABELS[ep.slot]}：${getDisplayItemName(ep.currentItem!)}`
                    : `${EQUIP_SLOT_LABELS[ep.slot]}为空 · 可直接佩戴`}
                </div>
              </div>
            </div>

            {bothDualFilled && leftSlot && rightSlot ? (
              <div className="space-y-1 text-[10px]">
                {[leftSlot, rightSlot].map((s) => {
                  const cur = snap.player.equipment[s]!;
                  const ds = compareEquipItems(ep.item, cfg.id, cur);
                  return (
                    <div key={s} className="bg-[#100c08] border border-[#3a2d1d] px-2 py-1 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-[#d6c3a3] truncate">
                          {EQUIP_SLOT_LABELS[s]}：{getDisplayItemName(cur)}
                        </div>
                        <div className="text-[9px] text-[#9c8c72] font-mono-num truncate">
                          {ds.length > 0 ? ds.map((d) => `${d.label}${d.valueText}`).join(' · ') : '属性无明显变化'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => engine.equipItemByUid(ep.item.uid, s)}
                        className="mir-btn-primary px-2 py-0.5 text-[10px] font-bold cursor-pointer shrink-0"
                      >
                        换{EQUIP_SLOT_LABELS[s].slice(0, 1)}槽
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              ep.deltas.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {ep.deltas.map((d) => (
                    <span
                      key={d.label}
                      className={`px-1.5 py-0.5 text-[10px] font-mono-num border ${
                        d.deltaMin >= 0 && (d.deltaMax ?? d.deltaMin) >= 0
                          ? 'bg-[#122217] border-[#3d7a4f] text-[#7ce8a8]'
                          : 'bg-[#241212] border-[#7a3d3d] text-[#f28b82]'
                      }`}
                    >
                      {d.label} {d.valueText}
                    </span>
                  ))}
                </div>
              )
            )}

            <div className="flex items-center gap-1.5">
              {!bothDualFilled && (
                <button
                  type="button"
                  onClick={() => engine.equipItemByUid(ep.item.uid, ep.slot)}
                  className="mir-btn-primary flex-1 py-1 text-[11px] font-bold cursor-pointer"
                >
                  穿戴至{EQUIP_SLOT_LABELS[ep.slot]}
                </button>
              )}
              <button
                type="button"
                onClick={() => setActivePanel('bag')}
                className="mir-btn px-2 py-1 text-[11px] text-[#f2d694] cursor-pointer whitespace-nowrap flex-1"
              >
                查看背包
              </button>
              <button
                type="button"
                onClick={() => engine.dismissEquipPrompt(ep.item.uid)}
                className="mir-btn px-2 py-1 text-[10px] text-[#9c8c72] cursor-pointer whitespace-nowrap"
              >
                忽略
              </button>
            </div>
          </div>
        );
      })()}

      {/* ==================== BOTTOM CLASSIC MIR BAR: HP Globe + Action Bar + MP Globe ==================== */}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between px-2.5 pb-2 gap-2">
        {/* Bottom-Left: Red HP Liquid Globe */}
        <div className="pointer-events-auto flex items-end gap-2.5 shrink-0">
          <div className="mir-globe-bezel">
            <div className="mir-globe-frame w-[88px] h-[88px] sm:w-[100px] sm:h-[100px] rounded-full relative overflow-hidden bg-[#160505]">
              <div
                className="absolute inset-x-0 bottom-0 transition-[height] duration-150"
                style={{
                  height: `${hpPct}%`,
                  background:
                    'radial-gradient(circle at 38% 35%, #ef4444 0%, #b91c1c 48%, #730a0a 84%, #450404 100%)',
                  boxShadow: 'inset 0 6px 14px rgba(255,170,150,0.42), inset 0 -10px 18px rgba(40,0,0,0.72)',
                }}
              >
                {hpPct > 2 && hpPct < 99 && (
                  <div
                    className="mir-liquid-meniscus"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(255,180,170,0.18), rgba(255,212,200,0.82), rgba(255,140,130,0.22))',
                    }}
                  />
                )}
              </div>
              <div className="mir-globe-gloss" />
              <div className="absolute inset-0 flex flex-col items-center justify-center mir-text-shadow z-10">
                <span className="text-[9px] font-display text-[#ffd6d6] tracking-[0.18em] opacity-90">HP</span>
                <span className="text-[11px] sm:text-xs font-mono-num font-bold text-white leading-tight">
                  {Math.max(0, Math.floor(snap.player.hp))}
                </span>
                <span className="text-[10px] font-mono-num text-[#f7baba] leading-tight">
                  /{snap.stats.maxHp}
                </span>
              </div>
            </div>
          </div>
          <div className="hidden lg:flex flex-col gap-0.5 pb-1.5 text-[11px] mir-text-shadow">
            <div className="font-display font-bold text-[#f2d694]">
              {snap.player.name}{' '}
              <span className="font-mono-num text-[#ffd43b]">Lv.{snap.player.level}</span>
            </div>
            <div className="font-mono-num text-[#e6c46a] text-[10px]">
              金币：{snap.player.gold.toLocaleString()}
            </div>
            {snap.player.pkPoints > 0 && (
              <div className="font-mono-num text-[#f87171] text-[10px]">PK值：{snap.player.pkPoints}</div>
            )}
            {snap.economy.stallOpen && (
              <button
                type="button"
                onClick={() => {
                  setMarketInitialTab('stall');
                  setActivePanel('market');
                }}
                className="text-left font-mono-num text-[#66f0a8] hover:text-[#fff1cc] text-[10px] underline decoration-[#66f0a8]/50 cursor-pointer whitespace-nowrap"
              >
                摆摊营业中 ({snap.economy.playerStall.length}件)
              </button>
            )}
          </div>
        </div>

        {/* Bottom-Center: Potions (1-6) + Skills (F1-F8) + EXP Bar */}
        <div className="pointer-events-auto mir-panel mir-rivet-box px-3 py-1.5 flex flex-col gap-1.5 max-w-[calc(100vw-204px)] sm:max-w-[calc(100vw-232px)]">
          <div className="flex items-center gap-2 overflow-x-auto mir-scroll pb-0.5">
            {/* Quick Potions 1-6 */}
            <div className="flex items-center gap-1 shrink-0">
              {snap.player.quickPotions.map((cid, idx) => {
                const cfg = cid ? ITEMS[cid] : null;
                const count = cid ? engine.countItem(cid) : 0;
                const keyLabel = snap.player.settings.keyBindings.potions[idx] || String(idx + 1);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => engine.useQuickPotion(idx)}
                    onMouseEnter={(e) => cfg && tt.onHoverItem(null, e, cfg.id)}
                    onMouseMove={(e) => cfg && tt.onHoverItem(null, e, cfg.id)}
                    onMouseLeave={tt.onLeaveItem}
                    className={`mir-slot w-9 h-9 sm:w-10 sm:h-10 relative flex items-center justify-center cursor-pointer shrink-0 ${
                      count === 0 && cfg ? 'opacity-45' : ''
                    }`}
                  >
                    {cfg && (
                      <img src={getItemIconUrl(cfg.iconKey, cfg.iconColor)} alt={cfg.name} className="w-7 h-7" />
                    )}
                    <span className="absolute top-0 left-0.5 text-[10px] font-mono-num font-bold text-[#e6cfa0] mir-text-shadow">
                      {keyLabel}
                    </span>
                    {cfg && (
                      <span className="absolute bottom-0 right-0.5 text-[10px] font-mono-num text-white font-bold mir-text-shadow">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="w-px h-8 bg-[#5a452b] shrink-0" />

            {/* Quick Skills F1-F8 */}
            <div className="flex items-center gap-1 shrink-0">
              {snap.player.quickSkills.map((sid, idx) => {
                const sk = sid ? SKILLS[sid] : null;
                const cdMs = sid ? snap.skillCooldowns[sid] || 0 : 0;
                const cdPct = sk && sk.cooldownMs > 0 ? Math.min(100, (cdMs / sk.cooldownMs) * 100) : 0;
                const lowMp = sk ? snap.player.mp < sk.mpCost : false;
                const learnedLv = sid ? engine.getSkillLevel(sid) : 0;
                const keyLabel = snap.player.settings.keyBindings.skills[idx] || `F${idx + 1}`;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => sid && engine.castSkill(sid)}
                    title={sk ? `${sk.name} Lv.${learnedLv} (MP:${sk.mpCost}) - ${sk.description}` : `技能快捷栏 ${keyLabel}`}
                    className={`mir-slot w-9 h-9 sm:w-10 sm:h-10 relative flex items-center justify-center cursor-pointer overflow-hidden shrink-0 ${
                      lowMp ? 'opacity-60' : ''
                    }`}
                    style={
                      sk && learnedLv > 0
                        ? { borderColor: cdMs > 0 ? '#5a462c' : sk.iconColor }
                        : undefined
                    }
                  >
                    {sk && learnedLv > 0 ? (
                      <>
                        <div
                          className="w-7 h-7 flex items-center justify-center font-display font-bold text-sm border border-black/40"
                          style={{
                            background: `radial-gradient(circle, ${sk.iconColor}44 0%, #140f0a 85%)`,
                            color: sk.iconColor,
                          }}
                        >
                          {sk.iconSymbol}
                        </div>
                        {cdMs > 0 && (
                          <div
                            className="absolute inset-x-0 bottom-0 bg-black/72 flex items-center justify-center text-[10px] font-mono-num text-[#ffd43b]"
                            style={{ height: `${Math.max(25, cdPct)}%` }}
                          >
                            {(cdMs / 1000).toFixed(cdMs >= 1000 ? 0 : 1)}
                          </div>
                        )}
                      </>
                    ) : null}
                    <span className="absolute top-0 left-0.5 text-[9.5px] font-mono-num font-bold text-[#e6cfa0] mir-text-shadow">
                      {keyLabel}
                    </span>
                    {sk && learnedLv > 0 && (
                      <span className="absolute bottom-0 right-0.5 text-[9.5px] font-mono-num text-[#f5ebd6] mir-text-shadow">
                        {learnedLv}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Pickup Button (Space) */}
            <button
              type="button"
              onClick={() => engine.pickupNearest()}
              className="mir-btn w-9 h-9 sm:w-10 sm:h-10 flex flex-col items-center justify-center text-[10px] text-[#f2d694] cursor-pointer shrink-0"
              title={`拾取脚下物品 (${snap.player.settings.keyBindings.pickup})`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span>拾取</span>
            </button>
          </div>

          {/* Segmented EXP Progress Bar */}
          <div className="h-3.5 bg-[#0c0907] border border-[#5a452b] relative overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#6c4f1d] via-[#b8862d] to-[#f2c14e] transition-[width] duration-200"
              style={{ width: `${expPct}%` }}
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage: 'repeating-linear-gradient(90deg, transparent, transparent calc(10% - 1px), rgba(0,0,0,0.55) calc(10% - 1px), rgba(0,0,0,0.55) 10%)',
              }}
            />
            <div className="absolute inset-0 flex items-center justify-center text-[0.68rem] font-mono-num text-[#fff5dc] mir-text-shadow">
              EXP {snap.player.exp.toLocaleString()} / {snap.expNeeded.toLocaleString()} ({expPct.toFixed(1)}%)
            </div>
          </div>
        </div>

        {/* Bottom-Right: Blue MP Liquid Globe */}
        <div className="pointer-events-auto flex items-end gap-2 shrink-0">
          <div className="mir-globe-bezel">
            <div className="mir-globe-frame w-[88px] h-[88px] sm:w-[100px] sm:h-[100px] rounded-full relative overflow-hidden bg-[#050d1c]">
              <div
                className="absolute inset-x-0 bottom-0 transition-[height] duration-150"
                style={{
                  height: `${mpPct}%`,
                  background:
                    'radial-gradient(circle at 38% 35%, #3b82f6 0%, #1d4ed8 48%, #102a78 84%, #071440 100%)',
                  boxShadow: 'inset 0 6px 14px rgba(175,215,255,0.44), inset 0 -10px 18px rgba(0,8,36,0.75)',
                }}
              >
                {mpPct > 2 && mpPct < 99 && (
                  <div
                    className="mir-liquid-meniscus"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(165,212,255,0.18), rgba(220,240,255,0.85), rgba(130,190,255,0.22))',
                      animationDelay: '-1.3s',
                    }}
                  />
                )}
              </div>
              <div className="mir-globe-gloss" />
              <div className="absolute inset-0 flex flex-col items-center justify-center mir-text-shadow z-10">
                <span className="text-[9px] font-display text-[#cfe4ff] tracking-[0.18em] opacity-90">MP</span>
                <span className="text-[11px] sm:text-xs font-mono-num font-bold text-white leading-tight">
                  {Math.max(0, Math.floor(snap.player.mp))}
                </span>
                <span className="text-[10px] font-mono-num text-[#b5d4ff] leading-tight">
                  /{snap.stats.maxMp}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ==================== CENTER FLOATING PANELS ==================== */}
      {activePanel && !snap.activeNpc && (
        <div className="absolute inset-0 flex items-center justify-center p-3 pt-12 pb-[126px] pointer-events-none z-30">
          {activePanel === 'character' && (
            <CharacterPanel snap={snap} engine={engine} onClose={closeActivePanel} tt={tt} />
          )}
          {activePanel === 'bag' && (
            <InventoryPanel snap={snap} engine={engine} onClose={closeActivePanel} tt={tt} />
          )}
          {activePanel === 'skills' && (
            <SkillsPanel snap={snap} engine={engine} onClose={closeActivePanel} />
          )}
          {activePanel === 'guild' && (
            <GuildPanel
              snap={snap}
              engine={engine}
              onClose={closeActivePanel}
              onOpenSiege={() => openPanel('siege')}
            />
          )}
          {activePanel === 'siege' && (
            <SiegePanel
              key={siegeTab}
              snap={snap}
              engine={engine}
              onClose={closeActivePanel}
              initialTab={siegeTab}
            />
          )}
          {activePanel === 'market' && (
            <MarketAndEcoPanel
              key={marketInitialTab}
              snap={snap}
              engine={engine}
              onClose={closeActivePanel}
              tt={tt}
              initialTab={marketInitialTab}
            />
          )}
          {activePanel === 'guide' && (
            <WorldGuidePanel
              key={snap.player.level <= 10 || !snap.onboarding.completed ? 'guide-growth' : 'guide-boss'}
              snap={snap}
              engine={engine}
              onClose={closeActivePanel}
              initialTab={snap.player.level <= 10 || !snap.onboarding.completed ? 'growth' : 'boss'}
            />
          )}
          {activePanel === 'worldMap' && (
            <WorldMapPanel snap={snap} engine={engine} onClose={closeActivePanel} />
          )}
          {activePanel === 'party' && (
            <PartyPanel snap={snap} engine={engine} onClose={closeActivePanel} />
          )}
          {activePanel === 'friends' && (
            <FriendsPanel snap={snap} engine={engine} onClose={closeActivePanel} />
          )}
          {activePanel === 'quests' && (
            <QuestsPanel snap={snap} engine={engine} onClose={closeActivePanel} />
          )}
          {activePanel === 'settings' && (
            <SettingsPanel
              snap={snap}
              engine={engine}
              onClose={closeActivePanel}
              onReturnLogin={onReturnLogin}
              onOpenGm={() => openPanel('gm')}
            />
          )}
          {activePanel === 'gm' && isDevMode && (
            <GmPanel
              snap={snap}
              engine={engine}
              onClose={closeActivePanel}
              onResetComplete={onResetComplete}
            />
          )}
        </div>
      )}

      {/* ==================== NPC DIALOG ==================== */}
      {snap.activeNpc && (
        <div className="absolute inset-0 flex items-center justify-center p-3 pt-12 pb-[126px] pointer-events-none z-35">
          <NpcDialog
            snap={snap}
            engine={engine}
            tt={tt}
            onOpenGuild={() => openPanel('guild')}
          />
        </div>
      )}

      {/* ==================== DEATH / REVIVE OVERLAY ==================== */}
      {snap.isDead && (
        <div className="absolute inset-0 bg-black/68 flex items-center justify-center pointer-events-auto z-40">
          <div className="mir-panel w-[340px] p-6 text-center space-y-4 border-[#991b1b]">
            <Skull className="w-11 h-11 text-[#dc2626] mx-auto" />
            <div className="font-display font-bold text-2xl text-[#f87171] tracking-widest">你已阵亡</div>
            <p className="text-xs text-[#c7b698] leading-relaxed">
              {snap.siege.active
                ? '沙巴克激战正酣！可在己方前线复活营地立即重整再战，或返回城镇安全区。'
                : '胜败乃兵家常事。返回城镇安全区后可恢复生命与魔法，整顿补给再战玛法大陆。'}
            </p>
            <div className="space-y-2">
              {snap.siege.active && (
                <button
                  type="button"
                  onClick={() => engine.reviveAtSiegeCamp()}
                  className="mir-btn-primary w-full py-2.5 text-sm font-display font-bold cursor-pointer"
                >
                  前线营地复活 (沙巴克)
                </button>
              )}
              <button
                type="button"
                onClick={() => engine.reviveAtTown()}
                className={`${snap.siege.active ? 'mir-btn' : 'mir-btn-primary'} w-full py-2.5 text-sm font-display font-bold cursor-pointer`}
              >
                返回安全区复活
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SIEGE SETTLEMENT MODAL ==================== */}
      <SiegeSettlementModal
        snap={snap}
        engine={engine}
        onOpenHistory={() => {
          setSiegeTab('history');
          setActivePanel('siege');
        }}
      />

      {/* ==================== HOVER ITEM TOOLTIP ==================== */}
      {tooltip && (
        <ItemTooltip
          item={tooltip.item}
          configId={tooltip.configId}
          x={tooltip.x}
          y={tooltip.y}
          player={snap.player}
          stats={snap.stats}
          playerLevel={snap.player.level}
          playerClass={snap.player.playerClass}
          hoveredEquipSlot={tooltip.hoveredEquipSlot}
          priceHint={tooltip.priceHint}
          fairPrice={engine.getItemFairPrice(tooltip.item, tooltip.configId)}
          valuation={engine.getItemValuationInfo(tooltip.item, tooltip.configId)}
        />
      )}
    </div>
  );
};
