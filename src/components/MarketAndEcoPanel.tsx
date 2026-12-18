import React, { useMemo, useState } from 'react';
import { HudSnapshot, MarketListing, TradeRecord } from '../game/types';
import {
  getDisplayItemName,
  getExtremePoints,
  getExtremeTierMeta,
  isEquipmentCategory,
  ITEMS,
  RARITY_COLORS,
  RARITY_LABELS,
} from '../game/config/items';
import {
  ECONOMY_CONFIG,
  evaluateStallPriceAppeal,
  TRACKED_MARKET_ITEM_IDS,
} from '../game/config/balance';
import { evaluateEquipRestrictions, getItemValuationInfo } from '../game/systems/equipmentEval';
import { getItemIconUrl } from '../game/systems/textures';
import { GameEngine } from '../game/engine/GameEngine';
import { TooltipCallbacks } from './CorePanels';
import {
  X,
  Store,
  ShoppingBag,
  TrendingUp,
  TrendingDown,
  Minus,
  ReceiptText,
  Search,
  Coins,
  Tag,
  Lock,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';

type MarketTab = 'market' | 'stall' | 'prices' | 'ledger';
type MarketFilter = 'all' | 'extreme' | 'woma_plus' | 'zuma_plus' | 'top' | 'book' | 'supply';
type MarketSort = 'newest' | 'price_asc' | 'price_desc' | 'extreme' | 'value';
type LedgerFilter = 'all' | 'mine' | 'market_buy' | 'stall_sell' | 'ai_trade' | 'npc_sell';

const TRADE_KIND_META: Record<TradeRecord['kind'], { label: string; color: string }> = {
  market_buy: { label: '市场购入', color: '#8fd3ff' },
  stall_sell: { label: '摆摊售出', color: '#66f0a8' },
  ai_trade: { label: 'AI互交', color: '#c9ae7a' },
  npc_buy: { label: '商店购买', color: '#a8967a' },
  npc_sell: { label: 'NPC回收', color: '#d4b26a' },
};

const PriceSparkline: React.FC<{ values: number[]; trendColor: string }> = ({ values, trendColor }) => {
  const pts = values.length >= 2 ? values : [values[0] ?? 1, values[0] ?? 1];
  const w = 88;
  const h = 24;
  const min = Math.min(...pts, 0.85);
  const max = Math.max(...pts, 1.15);
  const span = Math.max(0.05, max - min);
  const baseY = h - 2 - ((1.0 - min) / span) * (h - 4);
  const poly = pts
    .map((v, i) => {
      const x = 2 + (i / Math.max(1, pts.length - 1)) * (w - 4);
      const y = h - 2 - ((v - min) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="block shrink-0 bg-[#0b0806] border border-[#2d2217]">
      <line x1={2} y1={baseY} x2={w - 2} y2={baseY} stroke="#4a3a26" strokeWidth={0.8} strokeDasharray="2 2" />
      <polyline fill="none" stroke={trendColor} strokeWidth={1.5} points={poly} />
    </svg>
  );
};

export const MarketAndEcoPanel: React.FC<{
  snap: HudSnapshot;
  engine: GameEngine;
  onClose: () => void;
  tt: TooltipCallbacks;
  initialTab?: MarketTab;
}> = ({ snap, engine, onClose, tt, initialTab = 'market' }) => {
  const [tab, setTab] = useState<MarketTab>(initialTab);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<MarketFilter>('all');
  const [sortBy, setSortBy] = useState<MarketSort>('newest');
  const [onlyMyClass, setOnlyMyClass] = useState(false);
  const [onlyWearableNow, setOnlyWearableNow] = useState(false);
  const [onlyAffordable, setOnlyAffordable] = useState(false);
  const [marketFeedback, setMarketFeedback] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
  const [pendingBuyId, setPendingBuyId] = useState<string | null>(null);
  const [priceFilter, setPriceFilter] = useState<'all' | 'up' | 'down' | 'hot'>('all');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');

  // Stall states
  const [stallTitleInput, setStallTitleInput] = useState(snap.economy.stallTitle);
  const [selectedBagIdx, setSelectedBagIdx] = useState<number | null>(null);
  const [askPriceInput, setAskPriceInput] = useState('');
  const [stallNotice, setStallNotice] = useState<string | null>(null);

  const eco = snap.economy;
  const hasActiveMarketFilters =
    Boolean(search.trim()) ||
    filter !== 'all' ||
    sortBy !== 'newest' ||
    onlyMyClass ||
    onlyWearableNow ||
    onlyAffordable;

  const resetMarketFilters = () => {
    setSearch('');
    setFilter('all');
    setSortBy('newest');
    setOnlyMyClass(false);
    setOnlyWearableNow(false);
    setOnlyAffordable(false);
    setMarketFeedback(null);
  };

  const filteredListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = eco.marketListings.filter((l) => {
      const cfg = ITEMS[l.item.configId];
      if (!cfg) return false;
      if (q) {
        const nm = getDisplayItemName(l.item).toLowerCase();
        const sn = l.sellerName.toLowerCase();
        if (!nm.includes(q) && !sn.includes(q) && !cfg.name.toLowerCase().includes(q)) return false;
      }
      const pts = getExtremePoints(l.item);
      if (filter === 'extreme' && pts <= 0) return false;
      if (filter === 'woma_plus' && !['woma', 'zuma', 'chiyue', 'legendary'].includes(cfg.rarity)) return false;
      if (filter === 'zuma_plus' && !['zuma', 'chiyue', 'legendary'].includes(cfg.rarity)) return false;
      if (filter === 'top' && !['chiyue', 'legendary'].includes(cfg.rarity)) return false;
      if (filter === 'book' && cfg.category !== 'book') return false;
      if (filter === 'supply' && !['potion', 'scroll', 'special'].includes(cfg.category)) return false;
      if (onlyMyClass && cfg.reqClass && cfg.reqClass !== snap.player.playerClass) return false;
      if (onlyWearableNow) {
        if (!isEquipmentCategory(cfg.category)) return false;
        const restr = evaluateEquipRestrictions(snap.player, snap.stats, l.item);
        if (!restr.canEquip) return false;
      }
      if (onlyAffordable && snap.player.gold < l.totalPrice) return false;
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') sorted.sort((a, b) => a.totalPrice - b.totalPrice);
    else if (sortBy === 'price_desc') sorted.sort((a, b) => b.totalPrice - a.totalPrice);
    else if (sortBy === 'extreme') {
      sorted.sort((a, b) => getExtremePoints(b.item) - getExtremePoints(a.item) || b.totalPrice - a.totalPrice);
    } else if (sortBy === 'value') {
      sorted.sort((a, b) => a.totalPrice / Math.max(1, a.fairPrice) - b.totalPrice / Math.max(1, b.fairPrice));
    } else {
      sorted.sort((a, b) => b.listedAt - a.listedAt);
    }
    return sorted;
  }, [
    eco.marketListings,
    search,
    filter,
    sortBy,
    onlyMyClass,
    onlyWearableNow,
    onlyAffordable,
    snap.player,
    snap.stats,
  ]);

  const trackedRows = useMemo(() => {
    return TRACKED_MARKET_ITEM_IDS.map((id) => {
      const cfg = ITEMS[id];
      const entry = eco.priceIndex[id];
      if (!cfg || !entry) return null;
      const deltaPct =
        entry.prevMultiplier > 0
          ? ((entry.multiplier - entry.prevMultiplier) / entry.prevMultiplier) * 100
          : 0;
      const valInfo = getItemValuationInfo(eco, null, id);
      return { id, cfg, entry, deltaPct, valInfo };
    })
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .filter((r) => {
        if (priceFilter === 'up') return r.entry.multiplier > 1.01;
        if (priceFilter === 'down') return r.entry.multiplier < 0.99;
        if (priceFilter === 'hot') return r.entry.tradedVolume > 0 || r.entry.demandScore > 0.2;
        return true;
      });
  }, [eco, priceFilter]);

  const filteredTrades = useMemo(() => {
    return eco.tradeHistory.filter((tr) => {
      if (ledgerFilter === 'mine') return tr.involvesPlayer;
      if (ledgerFilter === 'all') return true;
      return tr.kind === ledgerFilter;
    });
  }, [eco.tradeHistory, ledgerFilter]);

  const selectedBagItem = selectedBagIdx !== null ? snap.player.inventory[selectedBagIdx] : null;
  const selectedBagFair = selectedBagItem ? engine.getItemFairPrice(selectedBagItem) : 0;
  const selectedBagValuation = selectedBagItem ? getItemValuationInfo(eco, selectedBagItem) : null;
  const askPriceNum = Math.max(0, Math.floor(Number(askPriceInput) || 0));
  const askTaxNum = askPriceNum > 0 ? Math.max(1, Math.floor(askPriceNum * ECONOMY_CONFIG.marketTaxRate)) : 0;
  const askNetProceeds = Math.max(0, askPriceNum - askTaxNum);
  const askUnitNum =
    selectedBagItem && selectedBagItem.count > 1 && askPriceNum > 0
      ? Math.max(1, Math.round(askPriceNum / selectedBagItem.count))
      : askPriceNum;
  const askAppeal = selectedBagItem && askPriceNum > 0 ? evaluateStallPriceAppeal(askPriceNum, selectedBagFair) : null;

  const handleSelectBagSlot = (idx: number) => {
    const it = snap.player.inventory[idx];
    if (!it) return;
    setSelectedBagIdx(idx);
    const fair = engine.getItemFairPrice(it);
    setAskPriceInput(String(fair));
    if (it.locked) {
      setStallNotice(`【${getDisplayItemName(it)}】已锁定（🔒），不可上架摆摊，请先在背包中解锁。`);
    } else {
      setStallNotice(null);
    }
  };

  const handleListSelected = () => {
    if (selectedBagIdx === null || !selectedBagItem) return;
    if (selectedBagItem.locked) {
      setStallNotice(`【${getDisplayItemName(selectedBagItem)}】已锁定（🔒），禁止上架出售！`);
      return;
    }
    const price = Math.max(10, Math.floor(Number(askPriceInput) || selectedBagFair || 10));
    if (engine.listPlayerStallItem(selectedBagIdx, price)) {
      setSelectedBagIdx(null);
      setAskPriceInput('');
      setStallNotice(null);
    } else {
      setStallNotice('上架失败，请检查摊位空位或物品状态。');
    }
  };

  const handleBuyListing = (l: MarketListing) => {
    if (pendingBuyId) return;
    setPendingBuyId(l.id);
    try {
      const res = engine.buyMarketListing(l.id);
      if (res.ok) {
        const nm = getDisplayItemName(l.item);
        const qty = l.item.count > 1 ? ` ×${l.item.count}` : '';
        setMarketFeedback({
          text: `购入成功：【${nm}${qty}】，实付 ${l.totalPrice.toLocaleString()} 金币。`,
          tone: 'ok',
        });
      } else {
        setMarketFeedback({
          text: res.reason || '购买失败，请确认背包空间与金币余额后重试。',
          tone: 'error',
        });
      }
    } finally {
      setPendingBuyId(null);
    }
  };

  const renderPriceBadge = (l: MarketListing) => {
    const ratio = l.fairPrice > 0 ? l.totalPrice / l.fairPrice : 1;
    const pct = Math.round((ratio - 1) * 100);
    if (ratio <= 0.85) return <span className="text-[#4ade80] font-mono-num text-[10px]">低估 {pct}%</span>;
    if (ratio <= 0.96) return <span className="text-[#66f0a8] font-mono-num text-[10px]">实惠 {pct}%</span>;
    if (ratio <= 1.1) return <span className="text-[#b8a78c] font-mono-num text-[10px]">公允</span>;
    return <span className="text-[#fb923c] font-mono-num text-[10px]">溢价 +{pct}%</span>;
  };

  const netCirculation = eco.metrics.totalGoldMinted - eco.metrics.totalGoldSunk;

  return (
    <div className="mir-panel w-[min(780px,calc(100vw-24px))] max-h-[calc(100vh-138px)] flex flex-col overflow-hidden pointer-events-auto">
      {/* Header */}
      <div className="mir-panel-header px-3.5 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-[#f2d694]">
          <Store className="w-4 h-4 text-[#ffd43b]" />
          玛法交易所与摆摊市场 (T)
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="font-mono-num text-[#ffd43b] flex items-center gap-1 whitespace-nowrap">
            <Coins className="w-3.5 h-3.5 text-[#e6b84d]" />
            {snap.player.gold.toLocaleString()} 金
          </span>
          <button type="button" onClick={onClose} className="text-[#a8967a] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between border-b border-[#403220] bg-[#16110c] px-2.5 pt-1.5 gap-2 shrink-0 overflow-x-auto">
        <div className="flex gap-1">
          {(
            [
              { id: 'market', label: `AI交易市场 (${eco.marketListings.length})`, icon: <ShoppingBag className="w-3.5 h-3.5" /> },
              {
                id: 'stall',
                label: `我的摆摊 (${eco.playerStall.length}/${ECONOMY_CONFIG.maxPlayerStallSlots})`,
                icon: <Tag className="w-3.5 h-3.5" />,
              },
              { id: 'prices', label: '行情波动', icon: <TrendingUp className="w-3.5 h-3.5" /> },
              { id: 'ledger', label: `交易记录 (${eco.tradeHistory.length})`, icon: <ReceiptText className="w-3.5 h-3.5" /> },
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
        <div className="hidden md:block text-[10px] text-[#9c8c72] font-mono-num whitespace-nowrap pb-1">
          交易税 5%（3% 沙城国库 · 2% 系统回收）
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col p-3 text-xs">
        {/* ==================== TAB 1: AI TRADING MARKET ==================== */}
        {tab === 'market' && (
          <div className="flex flex-col h-full gap-2 min-h-0">
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-[#8c7b63] absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="搜索装备名、极品前缀或卖家..."
                  className="w-full bg-[#0c0907] border border-[#4a3a26] pl-7 pr-2 py-1 text-xs text-[#f0e6d2] focus:outline-none focus:border-[#b08846]"
                />
              </div>
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value as MarketFilter)}
                className="bg-[#0c0907] border border-[#4a3a26] px-2 py-1 text-xs text-[#f0e6d2]"
              >
                <option value="all">全部商品</option>
                <option value="extreme">仅看极品装备</option>
                <option value="woma_plus">沃玛级及以上</option>
                <option value="zuma_plus">祖玛级及以上</option>
                <option value="top">赤月 / 神器</option>
                <option value="book">职业技能书</option>
                <option value="supply">祝福油 / 补给 / 特殊</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as MarketSort)}
                className="bg-[#0c0907] border border-[#4a3a26] px-2 py-1 text-xs text-[#f0e6d2]"
              >
                <option value="newest">最新上架</option>
                <option value="value">性价比优先</option>
                <option value="extreme">极品点数降序</option>
                <option value="price_asc">价格从低到高</option>
                <option value="price_desc">价格从高到低</option>
              </select>
            </div>

            {/* Quick Filters & Clear */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0 bg-[#14100b] border border-[#3a2d1d] px-2.5 py-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="market-filter-my-class"
                  onClick={() => setOnlyMyClass((v) => !v)}
                  className={`px-2 py-0.5 text-[11px] cursor-pointer whitespace-nowrap border ${
                    onlyMyClass
                      ? 'mir-btn-primary font-bold border-[#d9a64a]'
                      : 'mir-btn text-[#d6c3a3] border-[#4a3a26]'
                  }`}
                >
                  本职业
                </button>
                <button
                  type="button"
                  data-testid="market-filter-wearable"
                  onClick={() => setOnlyWearableNow((v) => !v)}
                  className={`px-2 py-0.5 text-[11px] cursor-pointer whitespace-nowrap border ${
                    onlyWearableNow
                      ? 'mir-btn-primary font-bold border-[#d9a64a]'
                      : 'mir-btn text-[#d6c3a3] border-[#4a3a26]'
                  }`}
                >
                  当前可穿戴
                </button>
                <button
                  type="button"
                  data-testid="market-filter-affordable"
                  onClick={() => setOnlyAffordable((v) => !v)}
                  className={`px-2 py-0.5 text-[11px] cursor-pointer whitespace-nowrap border ${
                    onlyAffordable
                      ? 'mir-btn-primary font-bold border-[#d9a64a]'
                      : 'mir-btn text-[#d6c3a3] border-[#4a3a26]'
                  }`}
                >
                  买得起
                </button>
                {hasActiveMarketFilters && (
                  <button
                    type="button"
                    data-testid="market-clear-filters"
                    onClick={resetMarketFilters}
                    className="mir-btn px-2 py-0.5 text-[11px] text-[#f2c88b] hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    清空筛选
                  </button>
                )}
              </div>
              <div className="text-[10px] text-[#a8967a] font-mono-num">
                显示 {filteredListings.length} / {eco.marketListings.length} 件 · 估值标明成交样本
              </div>
            </div>

            {marketFeedback && (
              <div
                data-testid="market-feedback"
                className={`px-2.5 py-1.5 text-[11px] border flex items-center justify-between gap-2 shrink-0 ${
                  marketFeedback.tone === 'ok'
                    ? 'bg-[#112116] border-[#3d7a4f] text-[#7ce8a8]'
                    : 'bg-[#2a1212] border-[#9b3d3d] text-[#f6b1a8]'
                }`}
              >
                <span>{marketFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setMarketFeedback(null)}
                  className="text-[10px] opacity-80 hover:opacity-100 cursor-pointer shrink-0"
                >
                  关闭
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto mir-scroll border border-[#3a2d1d] bg-[#0e0b08]">
              {filteredListings.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-[#7d6e58] py-12 px-4 text-center">
                  <div>当前筛选条件下暂无符合的交易行商品</div>
                  <div className="text-[11px] mt-1">
                    {hasActiveMarketFilters
                      ? '可点击上方“清空筛选”查看全部挂单商品。'
                      : 'AI 冒险者正于各大地图打宝，获得多余装备后将自动上架交易行。'}
                  </div>
                  {hasActiveMarketFilters && (
                    <button
                      type="button"
                      onClick={resetMarketFilters}
                      className="mir-btn-primary mt-2.5 px-3 py-1 text-[11px] font-bold cursor-pointer"
                    >
                      清空筛选条件
                    </button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-[#291f15]">
                  {filteredListings.map((l) => {
                    const cfg = ITEMS[l.item.configId];
                    if (!cfg) return null;
                    const pts = getExtremePoints(l.item);
                    const exMeta = getExtremeTierMeta(pts);
                    const nameColor = pts > 0 ? exMeta.color : RARITY_COLORS[cfg.rarity];
                    const canAfford = snap.player.gold >= l.totalPrice;
                    const spaceCheck = engine.canAddItem(l.item);
                    const valInfo = getItemValuationInfo(eco, l.item, cfg.id);
                    const isEquipItem = isEquipmentCategory(cfg.category);
                    const equipCheck = isEquipItem ? evaluateEquipRestrictions(snap.player, snap.stats, l.item) : null;
                    const unitPrice = l.unitPrice || Math.max(1, Math.round(l.totalPrice / Math.max(1, l.item.count)));

                    return (
                      <div
                        key={l.id}
                        data-testid={`market-listing-${l.id}`}
                        className="px-3 py-2 flex items-center justify-between gap-3 hover:bg-[#1a140e] transition-colors"
                      >
                        <div
                          className="flex items-center gap-2.5 min-w-0 flex-1"
                          onMouseEnter={(e) =>
                            tt.onHoverItem(l.item, e, cfg.id, {
                              label: '挂牌总价',
                              value: l.totalPrice,
                              unitPrice,
                              count: l.item.count,
                            })
                          }
                          onMouseMove={(e) =>
                            tt.onHoverItem(l.item, e, cfg.id, {
                              label: '挂牌总价',
                              value: l.totalPrice,
                              unitPrice,
                              count: l.item.count,
                            })
                          }
                          onMouseLeave={tt.onLeaveItem}
                        >
                          <div
                            className="mir-slot w-9 h-9 flex items-center justify-center shrink-0 relative"
                            style={pts >= 4 ? { borderColor: exMeta.color } : undefined}
                          >
                            <img src={getItemIconUrl(cfg.iconKey, cfg.iconColor)} alt={cfg.name} className="w-7 h-7" />
                            {l.item.count > 1 && (
                              <span className="absolute bottom-0 right-0.5 text-[9px] font-mono-num text-white font-bold mir-text-shadow">
                                {l.item.count}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs truncate">
                              <span className="font-bold truncate" style={{ color: nameColor }}>
                                {getDisplayItemName(l.item)}
                              </span>
                              {l.item.count > 1 && (
                                <span className="text-[10px] font-mono-num text-[#e6c47a] shrink-0">
                                  数量 ×{l.item.count}
                                </span>
                              )}
                              {pts > 0 && (
                                <span className="text-[10px] font-mono-num shrink-0" style={{ color: exMeta.color }}>
                                  {exMeta.label}
                                </span>
                              )}
                              {isEquipItem && equipCheck && (
                                <span
                                  className={`text-[10px] shrink-0 ${
                                    equipCheck.canEquip ? 'text-[#7ce8a8]' : 'text-[#e0988c]'
                                  }`}
                                >
                                  {equipCheck.canEquip ? '可穿戴' : equipCheck.reasons[0]?.split('（')[0]}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#9c8c72] truncate mt-0.5">
                              {RARITY_LABELS[cfg.rarity]} · Lv.{cfg.reqLevel} · 卖家：{l.sellerName}
                              {l.sellerGuild ? ` [${l.sellerGuild}]` : ' [散人]'} · {l.mapName}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0 w-[184px]">
                          <div className="font-mono-num font-bold text-[#ffd43b]">
                            {l.item.count > 1 ? `总价 ${l.totalPrice.toLocaleString()} 金` : `${l.totalPrice.toLocaleString()} 金`}
                          </div>
                          {l.item.count > 1 && (
                            <div className="text-[10px] font-mono-num text-[#d6c3a3]">
                              数量 ×{l.item.count} · 单价 {unitPrice.toLocaleString()} 金
                            </div>
                          )}
                          <div className="flex items-center justify-end gap-1.5 mt-0.5">
                            {renderPriceBadge(l)}
                            <span
                              className="text-[10px] text-[#9c8c72] font-mono-num"
                              title={valInfo?.sampleLine}
                            >
                              公式估 {l.fairPrice.toLocaleString()}
                            </span>
                          </div>
                          <div
                            className={`text-[9px] font-mono-num truncate ${
                              valInfo?.hasSufficientSamples ? 'text-[#7ce8a8]' : 'text-[#caa36a]'
                            }`}
                            title={valInfo?.sampleLine}
                          >
                            {valInfo?.shortTag}
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleBuyListing(l)}
                            disabled={pendingBuyId === l.id}
                            className={`px-3 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                              canAfford && spaceCheck.ok
                                ? 'mir-btn-primary'
                                : 'mir-btn text-[#e0b899] border-[#6b4632]'
                            }`}
                            title={
                              !canAfford
                                ? '金币不足，点击查看详细差额提示'
                                : !spaceCheck.ok
                                ? spaceCheck.reason
                                : '复核余额、背包空间与挂单状态后购入'
                            }
                          >
                            购买
                          </button>
                          {(!canAfford || !spaceCheck.ok) && (
                            <span className="text-[9px] text-[#f28b82] whitespace-nowrap">
                              {!canAfford ? '金币不足' : '背包已满'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: PLAYER STALL ==================== */}
        {tab === 'stall' && (
          <div className="flex flex-col h-full gap-2.5 min-h-0">
            {/* Stall header bar */}
            <div className="bg-[#14100b] border border-[#4a3925] p-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 flex-1 min-w-[220px]">
                <span className="text-[#c9ae7a] whitespace-nowrap">摊位招牌</span>
                <input
                  type="text"
                  value={stallTitleInput}
                  onChange={(e) => setStallTitleInput(e.target.value)}
                  maxLength={16}
                  className="flex-1 min-w-0 bg-[#0c0907] border border-[#4a3a26] px-2 py-1 text-xs text-[#fff1cc] focus:outline-none focus:border-[#b08846]"
                />
                <button
                  type="button"
                  onClick={() => engine.setStallTitle(stallTitleInput)}
                  className="mir-btn px-2.5 py-1 text-[11px] cursor-pointer whitespace-nowrap"
                >
                  改名
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                <span className={`text-[11px] font-bold whitespace-nowrap ${eco.stallOpen ? 'text-[#66f0a8]' : 'text-[#9c8c72]'}`}>
                  {eco.stallOpen ? (snap.inSafeZone ? '营业中 · 安全区挂牌' : '营业中 · 寄售模式') : '已收摊'}
                </span>
                <button
                  type="button"
                  onClick={() => engine.togglePlayerStall()}
                  className={`px-3 py-1 text-xs font-bold cursor-pointer whitespace-nowrap ${
                    eco.stallOpen ? 'mir-btn text-[#f2c88b]' : 'mir-btn-primary'
                  }`}
                >
                  {eco.stallOpen ? '收摊暂停' : '开摊营业'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 flex-1 min-h-0">
              {/* Left: Active Stall Shelf */}
              <div className="flex flex-col border border-[#3a2d1d] bg-[#0e0b08] min-h-0">
                <div className="px-2.5 py-1.5 border-b border-[#2e2318] bg-[#16110c] flex items-center justify-between text-[11px]">
                  <span className="text-[#f2d694] font-bold">
                    在售货架 ({eco.playerStall.length}/{ECONOMY_CONFIG.maxPlayerStallSlots})
                  </span>
                  <span className="text-[#9c8c72] font-mono-num">
                    累计售出 {eco.metrics.playerTradeEarned.toLocaleString()} 金
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto mir-scroll divide-y divide-[#261d14]">
                  {eco.playerStall.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-center text-[#7d6e58] p-6 text-[11px]">
                      右侧点击背包物品定价上架。定价越贴近或低于实时市价，AI 冒险者购买意愿越高。
                    </div>
                  ) : (
                    eco.playerStall.map((l) => {
                      const cfg = ITEMS[l.item.configId];
                      if (!cfg) return null;
                      const pts = getExtremePoints(l.item);
                      const ap = evaluateStallPriceAppeal(l.totalPrice, l.fairPrice);
                      const unitPrice = l.unitPrice || Math.max(1, Math.round(l.totalPrice / Math.max(1, l.item.count)));
                      const estTax = Math.max(1, Math.floor(l.totalPrice * ECONOMY_CONFIG.marketTaxRate));
                      const estNet = Math.max(0, l.totalPrice - estTax);
                      return (
                        <div key={l.id} className="px-2.5 py-2 flex items-center justify-between gap-2">
                          <div
                            className="flex items-center gap-2 min-w-0 flex-1"
                            onMouseEnter={(e) =>
                              tt.onHoverItem(l.item, e, cfg.id, {
                                label: '我的标价',
                                value: l.totalPrice,
                                unitPrice,
                                count: l.item.count,
                              })
                            }
                            onMouseMove={(e) =>
                              tt.onHoverItem(l.item, e, cfg.id, {
                                label: '我的标价',
                                value: l.totalPrice,
                                unitPrice,
                                count: l.item.count,
                              })
                            }
                            onMouseLeave={tt.onLeaveItem}
                          >
                            <div className="mir-slot w-8 h-8 flex items-center justify-center shrink-0 relative">
                              <img src={getItemIconUrl(cfg.iconKey, cfg.iconColor)} alt={cfg.name} className="w-6 h-6" />
                              {l.item.count > 1 && (
                                <span className="absolute bottom-0 right-0.5 text-[8px] font-mono-num text-white mir-text-shadow">
                                  {l.item.count}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div
                                className="text-[11px] font-bold truncate"
                                style={{ color: pts > 0 ? getExtremeTierMeta(pts).color : RARITY_COLORS[cfg.rarity] }}
                              >
                                {getDisplayItemName(l.item)}
                                {l.item.count > 1 ? ` ×${l.item.count}` : ''}
                              </div>
                              <div className="text-[10px] font-mono-num flex flex-wrap items-center gap-1.5">
                                <span className="text-[#ffd43b]">
                                  {l.item.count > 1
                                    ? `总${l.totalPrice.toLocaleString()}金 (单${unitPrice.toLocaleString()})`
                                    : `${l.totalPrice.toLocaleString()}金`}
                                </span>
                                <span className="text-[#7ce8a8]">实收{estNet.toLocaleString()}</span>
                                <span style={{ color: ap.color }}>{ap.label.split(' · ')[0]}</span>
                                <span className="text-[#7d6e58]">浏览{l.views}</span>
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => engine.cancelPlayerStallItem(l.id)}
                            className="mir-btn px-2 py-1 text-[10px] text-[#f2c88b] cursor-pointer whitespace-nowrap shrink-0"
                          >
                            下架
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right: Bag Picker + Pricing */}
              <div className="flex flex-col border border-[#3a2d1d] bg-[#0e0b08] min-h-0">
                <div className="px-2.5 py-1.5 border-b border-[#2e2318] bg-[#16110c] flex items-center justify-between text-[11px]">
                  <span className="text-[#f2d694] font-bold">选择背包物品上架（点击选中）</span>
                  <span className="text-[10px] text-[#9c8c72]">🔒 已锁物品不可上架</span>
                </div>
                {stallNotice && (
                  <div
                    data-testid="stall-lock-notice"
                    className="mx-2 mt-2 px-2 py-1 text-[10px] bg-[#2a1212] border border-[#9b3d3d] text-[#f6b1a8] flex items-center gap-1.5"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#fb923c]" />
                    <span>{stallNotice}</span>
                  </div>
                )}
                <div className="p-2 grid grid-cols-8 gap-1 overflow-y-auto mir-scroll flex-1 content-start">
                  {snap.player.inventory.map((it, idx) => {
                    const cfg = it ? ITEMS[it.configId] : null;
                    const pts = it ? getExtremePoints(it) : 0;
                    const selected = selectedBagIdx === idx && Boolean(it);
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={!it}
                        onClick={() => handleSelectBagSlot(idx)}
                        onMouseEnter={(e) => it && cfg && tt.onHoverItem(it, e, cfg.id)}
                        onMouseMove={(e) => it && cfg && tt.onHoverItem(it, e, cfg.id)}
                        onMouseLeave={tt.onLeaveItem}
                        className={`mir-slot aspect-square relative flex items-center justify-center ${
                          it ? 'cursor-pointer' : 'opacity-40 cursor-default'
                        }`}
                        style={
                          selected
                            ? { borderColor: '#ffd43b', boxShadow: 'inset 0 0 8px rgba(255,212,59,0.45)' }
                            : pts >= 1
                            ? { borderColor: getExtremeTierMeta(pts).color }
                            : undefined
                        }
                      >
                        {cfg && (
                          <img
                            src={getItemIconUrl(cfg.iconKey, cfg.iconColor)}
                            alt={cfg.name}
                            className={`w-6 h-6 ${it?.locked ? 'opacity-70' : ''}`}
                          />
                        )}
                        {it?.locked && (
                          <span className="absolute top-0 left-0 bg-[#120d08]/90 border-r border-b border-[#8c6b3a] p-[1px] text-[#ffd43b]">
                            <Lock className="w-2.5 h-2.5" />
                          </span>
                        )}
                        {it && it.count > 1 && (
                          <span className="absolute bottom-0 right-0.5 text-[8px] font-mono-num text-white font-bold mir-text-shadow">
                            {it.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Pricing form */}
                <div className="border-t border-[#3a2d1d] bg-[#15110c] p-2.5 space-y-1.5 shrink-0">
                  {selectedBagItem ? (
                    <>
                      <div className="flex items-center justify-between text-[11px] gap-2">
                        <span className="font-bold text-[#f7e3b5] truncate flex items-center gap-1">
                          {selectedBagItem.locked && <Lock className="w-3 h-3 text-[#ffd43b] shrink-0" />}
                          {getDisplayItemName(selectedBagItem)}
                          {selectedBagItem.count > 1 ? ` ×${selectedBagItem.count}` : ''}
                        </span>
                        <span className="font-mono-num text-[#c9ae7a] shrink-0">
                          公式参考：{selectedBagFair.toLocaleString()} 金
                        </span>
                      </div>
                      {selectedBagValuation && (
                        <div className="text-[10px] text-[#a8967a] truncate">
                          {selectedBagValuation.sampleLine}
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={10}
                          max={99999999}
                          value={askPriceInput}
                          onChange={(e) => setAskPriceInput(e.target.value)}
                          disabled={Boolean(selectedBagItem.locked)}
                          className="flex-1 min-w-0 bg-[#0c0907] border border-[#4a3a26] px-2 py-1 font-mono-num text-[#ffd43b] text-xs disabled:opacity-50"
                        />
                        <button
                          type="button"
                          onClick={handleListSelected}
                          disabled={Boolean(selectedBagItem.locked)}
                          className={`px-3 py-1 text-xs font-bold whitespace-nowrap ${
                            selectedBagItem.locked
                              ? 'mir-btn opacity-45 cursor-not-allowed'
                              : 'mir-btn-primary cursor-pointer'
                          }`}
                        >
                          {selectedBagItem.locked ? '已锁定' : '上架出售'}
                        </button>
                      </div>
                      {askPriceNum > 0 && (
                        <div
                          data-testid="stall-tax-breakdown"
                          className="bg-[#0e0b08] border border-[#3a2d1d] px-2 py-1 text-[10px] font-mono-num flex flex-wrap items-center justify-between gap-2"
                        >
                          {selectedBagItem.count > 1 && (
                            <span className="text-[#d6c3a3]">
                              数量 ×{selectedBagItem.count} · 单价 {askUnitNum.toLocaleString()} 金
                            </span>
                          )}
                          <span className="text-[#f28b82]">
                            5% 交易税：-{askTaxNum.toLocaleString()} 金
                          </span>
                          <span className="text-[#66f0a8] font-bold">
                            预计实收：{askNetProceeds.toLocaleString()} 金
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <div className="flex gap-1">
                          {[
                            { label: '8折', mult: 0.8 },
                            { label: '9.5折', mult: 0.95 },
                            { label: '市价', mult: 1.0 },
                            { label: '1.15×', mult: 1.15 },
                          ].map((q) => (
                            <button
                              key={q.label}
                              type="button"
                              disabled={Boolean(selectedBagItem.locked)}
                              onClick={() =>
                                setAskPriceInput(String(Math.max(10, Math.round((selectedBagFair * q.mult) / 10) * 10)))
                              }
                              className="mir-btn px-1.5 py-0.5 text-[10px] font-mono-num cursor-pointer whitespace-nowrap disabled:opacity-45"
                            >
                              {q.label}
                            </button>
                          ))}
                        </div>
                        {askAppeal && (
                          <span className="truncate font-bold" style={{ color: askAppeal.color }}>
                            {askAppeal.label}
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="text-[11px] text-[#8c7b63] text-center py-2">
                      请先在上方背包格子点击一件物品进行定价（成交扣 5% 交易税）
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: DYNAMIC PRICE INDEX ==================== */}
        {tab === 'prices' && (
          <div className="flex flex-col h-full gap-2 min-h-0">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#14100b] border border-[#3a2d1d] px-3 py-2 shrink-0 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="text-[#c9ae7a]">
                  下次行情波动：<span className="font-mono-num text-[#ffd43b] font-bold">{eco.nextPriceTickSec}s</span>
                </span>
                {snap.siege.active && (
                  <span className="text-[#ff8a65] font-bold">· 攻城期间补给品与祝福油需求激增</span>
                )}
              </div>
              <div className="flex gap-1">
                {(
                  [
                    { id: 'all', label: '全部 (25)' },
                    { id: 'up', label: '上涨' },
                    { id: 'down', label: '下跌' },
                    { id: 'hot', label: '高需求' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPriceFilter(f.id)}
                    className={`px-2 py-0.5 text-[10px] cursor-pointer whitespace-nowrap ${
                      priceFilter === f.id ? 'mir-btn-primary font-bold' : 'mir-btn text-[#bfb094]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto mir-scroll border border-[#3a2d1d] bg-[#0e0b08]">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="sticky top-0 bg-[#17120d] border-b border-[#3f3120] text-[#b8a78c] text-[10px]">
                  <tr>
                    <th className="py-1.5 px-2.5 font-normal">追踪商品</th>
                    <th className="py-1.5 px-2 font-normal">走势</th>
                    <th className="py-1.5 px-2 font-normal text-right">实时市价</th>
                    <th className="py-1.5 px-2 font-normal text-right">指数 / 涨跌</th>
                    <th className="py-1.5 px-2 font-normal text-right">在售</th>
                    <th className="py-1.5 px-2.5 font-normal text-right">成交量</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#241b13] font-mono-num">
                  {trackedRows.map(({ id, cfg, entry, deltaPct, valInfo }) => {
                    const isUp = entry.multiplier > 1.01;
                    const isDown = entry.multiplier < 0.99;
                    const trendColor = isUp ? '#f87171' : isDown ? '#4ade80' : '#c9ae7a';
                    return (
                      <tr key={id} className="hover:bg-[#19130d]">
                        <td
                          className="py-1.5 px-2.5 font-sans"
                          onMouseEnter={(e) => tt.onHoverItem(null, e, cfg.id, { label: '系统公式估值', value: entry.currentPrice })}
                          onMouseMove={(e) => tt.onHoverItem(null, e, cfg.id, { label: '系统公式估值', value: entry.currentPrice })}
                          onMouseLeave={tt.onLeaveItem}
                        >
                          <div className="flex items-center gap-2">
                            <img src={getItemIconUrl(cfg.iconKey, cfg.iconColor)} alt={cfg.name} className="w-5 h-5 shrink-0" />
                            <div>
                              <div className="font-bold" style={{ color: RARITY_COLORS[cfg.rarity] }}>
                                {cfg.name}
                              </div>
                              <div className="text-[9px] text-[#8c7b63]">
                                {RARITY_LABELS[cfg.rarity]} · 基准 {entry.basePrice.toLocaleString()} · {valInfo?.shortTag}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-1.5 px-2">
                          <PriceSparkline values={entry.history} trendColor={trendColor} />
                        </td>
                        <td className="py-1.5 px-2 text-right font-bold text-[#ffd43b]">
                          {entry.currentPrice.toLocaleString()}
                        </td>
                        <td className="py-1.5 px-2 text-right" style={{ color: trendColor }}>
                          <div className="inline-flex items-center gap-0.5 justify-end">
                            {isUp ? <TrendingUp className="w-3 h-3" /> : isDown ? <TrendingDown className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
                            <span>×{entry.multiplier.toFixed(2)}</span>
                          </div>
                          <div className="text-[9px]">
                            {deltaPct > 0.05 ? `+${deltaPct.toFixed(1)}%` : deltaPct < -0.05 ? `${deltaPct.toFixed(1)}%` : '0.0%'}
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-right text-[#d6c3a3]">{entry.supplyCount}</td>
                        <td className="py-1.5 px-2.5 text-right text-[#8fd3ff]">{entry.tradedVolume}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: TRADE LEDGER & GOLD CIRCULATION ==================== */}
        {tab === 'ledger' && (
          <div className="flex flex-col h-full gap-2.5 min-h-0">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0 font-mono-num">
              <div className="bg-[#120e0a] border border-[#3a2d1d] p-2">
                <div className="text-[10px] text-[#9c8c72] font-sans">全服产出金币</div>
                <div className="text-sm font-bold text-[#ffd43b] mt-0.5">
                  {eco.metrics.totalGoldMinted.toLocaleString()}
                </div>
                <div className="text-[9px] text-[#7d6e58] font-sans">打怪 · 任务 · 回收</div>
              </div>
              <div className="bg-[#120e0a] border border-[#3a2d1d] p-2">
                <div className="text-[10px] text-[#9c8c72] font-sans">系统回收销毁</div>
                <div className="text-sm font-bold text-[#f87171] mt-0.5">
                  {eco.metrics.totalGoldSunk.toLocaleString()}
                </div>
                <div className="text-[9px] text-[#7d6e58] font-sans">
                  净流通 {netCirculation >= 0 ? `+${netCirculation.toLocaleString()}` : netCirculation.toLocaleString()}
                </div>
              </div>
              <div className="bg-[#120e0a] border border-[#3a2d1d] p-2">
                <div className="text-[10px] text-[#9c8c72] font-sans">累计交易税 / 沙城库</div>
                <div className="text-sm font-bold text-[#66f0a8] mt-0.5">
                  {eco.metrics.totalTaxCollected.toLocaleString()}
                </div>
                <div className="text-[9px] text-[#7d6e58] font-sans">
                  国库余额 {snap.siege.taxPool.toLocaleString()}
                </div>
              </div>
              <div className="bg-[#120e0a] border border-[#3a2d1d] p-2">
                <div className="text-[10px] text-[#9c8c72] font-sans">AI江湖总资产</div>
                <div className="text-sm font-bold text-[#8fd3ff] mt-0.5">
                  {eco.metrics.aiTotalGold.toLocaleString()}
                </div>
                <div className="text-[9px] text-[#7d6e58] font-sans">
                  成交 {eco.metrics.totalMarketTrades} 笔
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0">
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: 'all', label: '全部记录' },
                    { id: 'mine', label: '与我相关' },
                    { id: 'market_buy', label: '市场购入' },
                    { id: 'stall_sell', label: '摆摊售出' },
                    { id: 'ai_trade', label: 'AI互交' },
                    { id: 'npc_sell', label: 'NPC回收' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setLedgerFilter(f.id)}
                    className={`px-2 py-0.5 text-[10px] cursor-pointer whitespace-nowrap ${
                      ledgerFilter === f.id ? 'mir-btn-primary font-bold' : 'mir-btn text-[#bfb094]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-[#9c8c72] font-mono-num">
                我的收支：+{eco.metrics.playerTradeEarned.toLocaleString()} / -{eco.metrics.playerTradeSpent.toLocaleString()} 金
              </span>
            </div>

            <div className="flex-1 overflow-y-auto mir-scroll border border-[#3a2d1d] bg-[#0e0b08]">
              {filteredTrades.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-[#7d6e58] py-12 px-4 text-center text-[11px]">
                  <div>暂无真实成交记录</div>
                  <div className="mt-1">所有记录均由实时交易产生（不含静态假数据）：在市场购入、摆摊售出或等待 AI 冒险者撮合成交后自动入账。</div>
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="sticky top-0 bg-[#17120d] border-b border-[#3f3120] text-[#b8a78c] text-[10px]">
                    <tr>
                      <th className="py-1.5 px-2 font-normal">时间</th>
                      <th className="py-1.5 px-2 font-normal">类型</th>
                      <th className="py-1.5 px-2 font-normal">物品</th>
                      <th className="py-1.5 px-2 font-normal">交易双方</th>
                      <th className="py-1.5 px-2 font-normal text-right">成交额</th>
                      <th className="py-1.5 px-2 font-normal text-right">税/销毁</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#241b13]">
                    {filteredTrades.map((tr) => {
                      const km = TRADE_KIND_META[tr.kind];
                      const itemCol = tr.extremePoints
                        ? getExtremeTierMeta(tr.extremePoints).color
                        : RARITY_COLORS[tr.rarity];
                      return (
                        <tr key={tr.id} className={tr.involvesPlayer ? 'bg-[#1a150c]' : 'hover:bg-[#17120c]'}>
                          <td className="py-1.5 px-2 font-mono-num text-[10px] text-[#8c7b63] whitespace-nowrap">
                            {tr.timeLabel}
                          </td>
                          <td className="py-1.5 px-2 whitespace-nowrap font-bold text-[10px]" style={{ color: km.color }}>
                            {km.label}
                          </td>
                          <td className="py-1.5 px-2 truncate max-w-[160px]" style={{ color: itemCol }}>
                            {tr.itemName}
                            {tr.extremePoints ? ` (+${tr.extremePoints})` : ''}
                            {tr.count > 1 ? ` ×${tr.count}` : ''}
                          </td>
                          <td className="py-1.5 px-2 text-[10px] text-[#c7b698] truncate max-w-[155px]">
                            {tr.sellerName} → {tr.buyerName}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-num text-[#ffd43b] whitespace-nowrap">
                            {tr.totalPrice.toLocaleString()}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-num text-[10px] text-[#9c8c72] whitespace-nowrap">
                            {tr.taxPaid > 0 ? `${tr.taxPaid.toLocaleString()} (${tr.goldSunk})` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
