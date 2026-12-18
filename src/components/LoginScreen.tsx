import React, { useState } from 'react';
import { Gender, PlayerClass, PlayerSaveData } from '../game/types';
import { CLASS_NAMES } from '../game/config/quests';
import { MAPS } from '../game/config/maps';
import { audio } from '../game/systems/audio';
import { Sword, Sparkles, Shield, Trash2, Play, Plus } from 'lucide-react';

interface LoginScreenProps {
  saves: PlayerSaveData[];
  onEnterGame: (save: PlayerSaveData) => void;
  onCreateCharacter: (name: string, playerClass: PlayerClass, gender: Gender) => void;
  onDeleteCharacter: (id: string) => void;
}

const CLASS_META: Record<
  PlayerClass,
  {
    name: string;
    subtitle: string;
    portrait: string;
    desc: string;
    stats: { label: string; value: number }[];
    signature: string;
  }
> = {
  warrior: {
    name: '战士',
    subtitle: '近战狂暴 · 铁血先锋',
    portrait: '/src/assets/images/class_warrior_1796723714986.jpg',
    desc: '拥有雄厚的生命值与强横的物理爆发，攻城战中冲锋陷阵、破门斩将的绝对主力。',
    stats: [
      { label: '生命', value: 95 },
      { label: '攻击', value: 90 },
      { label: '防御', value: 85 },
      { label: '上手', value: 92 },
    ],
    signature: '基础剑术 · 攻杀 · 刺杀 · 半月弯刀 · 野蛮冲撞 · 烈火剑法',
  },
  mage: {
    name: '法师',
    subtitle: '元素毁灭 · 群攻清场',
    portrait: '/src/assets/images/class_mage_1796723716679.jpg',
    desc: '擅长掌控雷电、烈焰与暴雪，虽体魄脆弱，但火墙烧猪与皇宫冰咆哮无人能挡。',
    stats: [
      { label: '生命', value: 42 },
      { label: '魔法', value: 98 },
      { label: '群攻', value: 96 },
      { label: '魔御', value: 82 },
    ],
    signature: '火球术 · 抗拒火环 · 雷电术 · 火墙 · 疾光电影 · 魔法盾 · 冰咆哮',
  },
  taoist: {
    name: '道士',
    subtitle: '通灵御兽 · 毒疗兼修',
    portrait: '/src/assets/images/class_taoist_1796723715151.jpg',
    desc: '博采众长的玄门高人，能治愈队友、施放红绿双毒，并召唤喷火神兽单挑各大教主。',
    stats: [
      { label: '生命', value: 68 },
      { label: '道术', value: 84 },
      { label: '辅助', value: 96 },
      { label: '单挑', value: 94 },
    ],
    signature: '治愈术 · 施毒术 · 灵魂火符 · 隐身术 · 幽灵盾 · 召唤骷髅 · 召唤神兽',
  },
};

export const LoginScreen: React.FC<LoginScreenProps> = ({
  saves,
  onEnterGame,
  onCreateCharacter,
  onDeleteCharacter,
}) => {
  const [mode, setMode] = useState<'select' | 'create'>(saves.length > 0 ? 'select' : 'create');
  const [selectedSaveId, setSelectedSaveId] = useState<string>(saves[0]?.id || '');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [playerClass, setPlayerClass] = useState<PlayerClass>('warrior');
  const [gender, setGender] = useState<Gender>('male');
  const [imgError, setImgError] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState('');

  const selectedSave = saves.find((s) => s.id === selectedSaveId) || saves[0];
  const activeClassInfo = CLASS_META[playerClass];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) {
      setErrorMsg('请输入2至12个字符的角色名');
      return;
    }
    setErrorMsg('');
    audio.unlock();
    onCreateCharacter(cleaned, playerClass, gender);
  };

  const randomName = () => {
    const pre = ['沙城', '烈火', '裁决', '龙纹', '骨玉', '逍遥', '铁血', '风云', '苍月', '赤月', '比奇', '战魂'];
    const suf = ['霸主', '剑客', '法神', '道尊', '浪子', '无双', '行者', '狂刀', '天师', '散人'];
    setName(pre[Math.floor(Math.random() * pre.length)] + suf[Math.floor(Math.random() * suf.length)]);
    setErrorMsg('');
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0907] flex items-center justify-center">
      {/* Generated Sabuk Fortress Background */}
      {!imgError.bg && (
        <img
          src="/src/assets/images/sabuk_castle_bg_1796723712463.jpg"
          alt="沙巴克古城"
          referrerPolicy="no-referrer"
          onError={() => setImgError((p) => ({ ...p, bg: true }))}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55 scale-[1.01]"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0b0907]/85 via-[#0b0907]/45 to-[#0b0907]/95" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0b0907]/80 via-transparent to-[#0b0907]/80" />

      <div className="relative z-10 w-full max-w-[1060px] mx-4 flex flex-col items-center">
        {/* Title Emblem */}
        <div className="text-center mb-5">
          <div className="text-xs tracking-[0.28em] text-[#c4a265] mb-1 mir-text-shadow">
            经典 1.76 复古即时动作 MMORPG · 本地存档版
          </div>
          <h1
            className="font-display font-black tracking-[0.14em] text-[#f2d694] mir-text-shadow"
            style={{ fontSize: 'clamp(2.2rem, 4.4vw, 3.6rem)' }}
          >
            玛法·沙城争霸
          </h1>
          <div className="w-64 h-[1px] mx-auto mt-2 bg-gradient-to-r from-transparent via-[#b58a42] to-transparent" />
        </div>

        {/* Main Retro Stone Panel */}
        <div className="mir-panel w-full overflow-hidden">
          <div className="mir-panel-header px-5 py-3 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setMode('select')}
                disabled={saves.length === 0}
                className={`px-3 py-1.5 text-sm font-bold whitespace-nowrap cursor-pointer border-b-2 transition-colors ${
                  mode === 'select'
                    ? 'border-[#e0b263] text-[#f7e3b5]'
                    : 'border-transparent text-[#9c8c72] hover:text-[#e6d5b8] disabled:opacity-40'
                }`}
              >
                选择已有角色 ({saves.length})
              </button>
              <button
                type="button"
                onClick={() => setMode('create')}
                className={`px-3 py-1.5 text-sm font-bold whitespace-nowrap cursor-pointer border-b-2 transition-colors flex items-center gap-1.5 ${
                  mode === 'create'
                    ? 'border-[#e0b263] text-[#f7e3b5]'
                    : 'border-transparent text-[#9c8c72] hover:text-[#e6d5b8]'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                创建新角色
              </button>
            </div>
            <div className="text-xs text-[#a89578] whitespace-nowrap">
              无充值 · 无VIP · 纯粹装备掉落 · 百人沙城
            </div>
          </div>

          {mode === 'select' && saves.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 p-6">
              {/* Saved Character List */}
              <div className="md:col-span-7 flex flex-col gap-2.5 max-h-[390px] overflow-y-auto mir-scroll pr-1">
                {saves.map((s) => {
                  const active = selectedSave?.id === s.id;
                  const mapName = MAPS[s.mapId]?.name || '银杏山谷';
                  const gName = s.guilds?.find((g) => g.id === s.guildId)?.name;
                  return (
                    <div
                      key={s.id}
                      onClick={() => {
                        setSelectedSaveId(s.id);
                        setConfirmDeleteId(null);
                      }}
                      className={`p-3.5 cursor-pointer border transition-colors flex items-center justify-between gap-3 ${
                        active
                          ? 'bg-[#2a2016] border-[#c49a52]'
                          : 'bg-[#14100c] border-[#3d3020] hover:border-[#785e3a]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-display font-bold text-base text-[#f7e6c4] truncate">
                            {s.name}
                          </span>
                          <span className="text-xs text-[#c4a265] font-mono-num">
                            Lv.{s.level}
                          </span>
                          <span className="text-xs text-[#a89578]">·</span>
                          <span className="text-xs text-[#d6c3a3]">
                            {CLASS_NAMES[s.playerClass]} ({s.gender === 'male' ? '男' : '女'})
                          </span>
                        </div>
                        <div className="text-xs text-[#8f7e66] mt-1 flex items-center gap-2">
                          <span>位置：{mapName}</span>
                          <span>·</span>
                          <span className="font-mono-num">金币：{s.gold.toLocaleString()}</span>
                          {gName && (
                            <>
                              <span>·</span>
                              <span className="text-[#d9a648]">行会：{gName}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 flex items-center gap-2">
                        {confirmDeleteId === s.id ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteCharacter(s.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1 text-xs bg-[#6b1a14] border border-[#c94a38] text-[#ffd6d0] cursor-pointer whitespace-nowrap"
                          >
                            确认删除
                          </button>
                        ) : (
                          <button
                            type="button"
                            title="删除角色"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(s.id);
                            }}
                            className="p-1.5 text-[#7d6c55] hover:text-[#e86b5b] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Portrait Preview & Enter */}
              {selectedSave && (
                <div className="md:col-span-5 flex flex-col justify-between bg-[#120e0a] border border-[#453522] p-4">
                  <div className="relative h-[260px] w-full overflow-hidden border border-[#59442a] bg-[#0b0907]">
                    {!imgError[selectedSave.playerClass] ? (
                      <img
                        src={CLASS_META[selectedSave.playerClass].portrait}
                        alt={CLASS_NAMES[selectedSave.playerClass]}
                        referrerPolicy="no-referrer"
                        onError={() => setImgError((p) => ({ ...p, [selectedSave.playerClass]: true }))}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#8c7858]">
                        {CLASS_NAMES[selectedSave.playerClass]}
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 to-transparent flex flex-col justify-end p-3">
                      <div className="font-display font-bold text-lg text-[#f7e3b5]">
                        {selectedSave.name}
                      </div>
                      <div className="text-xs text-[#c9ae7a]">
                        {CLASS_NAMES[selectedSave.playerClass]} · 第 {selectedSave.level} 级 · 击杀 {selectedSave.kills}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      audio.unlock();
                      onEnterGame(selectedSave);
                    }}
                    className="mir-btn mir-btn-primary w-full py-3 mt-4 text-base font-display font-bold tracking-[0.2em] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    进入玛法大陆
                  </button>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-12 gap-5 p-6">
              {/* 3 Class Cards */}
              <div className="md:col-span-7 grid grid-cols-3 gap-3">
                {(['warrior', 'mage', 'taoist'] as PlayerClass[]).map((cls) => {
                  const info = CLASS_META[cls];
                  const active = playerClass === cls;
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => setPlayerClass(cls)}
                      className={`group relative text-left overflow-hidden border-2 transition-all cursor-pointer flex flex-col ${
                        active
                          ? 'border-[#d9ab57] shadow-[0_0_16px_rgba(217,171,87,0.28)]'
                          : 'border-[#3d3020] opacity-75 hover:opacity-100 hover:border-[#7a603b]'
                      }`}
                    >
                      <div className="relative h-[285px] w-full bg-[#120e0a] overflow-hidden">
                        {!imgError[cls] ? (
                          <img
                            src={info.portrait}
                            alt={info.name}
                            referrerPolicy="no-referrer"
                            onError={() => setImgError((p) => ({ ...p, [cls]: true }))}
                            className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#9c8662]">
                            {info.name}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/20 to-transparent" />
                        <div className="absolute inset-x-0 bottom-0 p-3">
                          <div className="flex items-center gap-1.5 text-[#f7e3b5] font-display font-bold text-lg">
                            {cls === 'warrior' && <Sword className="w-4 h-4 text-[#e87e48]" />}
                            {cls === 'mage' && <Sparkles className="w-4 h-4 text-[#6bb8ff]" />}
                            {cls === 'taoist' && <Shield className="w-4 h-4 text-[#52e0a3]" />}
                            {info.name}
                          </div>
                          <div className="text-[11px] text-[#bfa982] mt-0.5">{info.subtitle}</div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Creation Form & Class Detail */}
              <div className="md:col-span-5 flex flex-col justify-between bg-[#120e0a] border border-[#453522] p-4">
                <div>
                  <div className="flex items-baseline justify-between border-b border-[#3a2c1c] pb-2 mb-3">
                    <span className="font-display font-bold text-xl text-[#f2d694]">
                      {activeClassInfo.name}
                    </span>
                    <span className="text-xs text-[#a89578]">{activeClassInfo.subtitle}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#cfc0a5] mb-3">{activeClassInfo.desc}</p>

                  <div className="space-y-1.5 mb-3">
                    {activeClassInfo.stats.map((st) => (
                      <div key={st.label} className="flex items-center gap-2 text-xs">
                        <span className="w-8 text-[#a89578]">{st.label}</span>
                        <div className="flex-1 h-2 bg-[#0a0806] border border-[#3a2d1d]">
                          <div
                            className="h-full bg-gradient-to-r from-[#8f6528] to-[#e0b25c]"
                            style={{ width: `${st.value}%` }}
                          />
                        </div>
                        <span className="w-7 text-right font-mono-num text-[#d9c39c]">{st.value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="text-[11px] text-[#9e8d72] mb-4 leading-snug">
                    代表技能：{activeClassInfo.signature}
                  </div>

                  {/* Gender */}
                  <div className="mb-3">
                    <div className="text-xs text-[#b8a382] mb-1.5">选择性别</div>
                    <div className="grid grid-cols-2 gap-2">
                      {(['male', 'female'] as Gender[]).map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setGender(g)}
                          className={`py-1.5 text-xs font-bold border cursor-pointer transition-colors ${
                            gender === g
                              ? 'bg-[#3b2c1a] border-[#d9ab57] text-[#fff0cc]'
                              : 'bg-[#15110d] border-[#3d3020] text-[#9c8c72] hover:text-[#e6d5b8]'
                          }`}
                        >
                          {g === 'male' ? '男' : '女'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Name Input */}
                  <div>
                    <div className="text-xs text-[#b8a382] mb-1.5">角色名称</div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={12}
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          setErrorMsg('');
                        }}
                        placeholder="输入2-12字角色名"
                        className="flex-1 px-3 py-2 text-sm bg-[#0b0907] border border-[#59442a] text-[#f7ebd4] focus:outline-none focus:border-[#d9ab57]"
                      />
                      <button
                        type="button"
                        onClick={randomName}
                        className="mir-btn px-3 py-2 text-xs whitespace-nowrap cursor-pointer"
                      >
                        随机
                      </button>
                    </div>
                    {errorMsg && <div className="text-xs text-[#f26a5b] mt-1">{errorMsg}</div>}
                  </div>
                </div>

                <button
                  type="submit"
                  className="mir-btn mir-btn-primary w-full py-3 mt-4 text-base font-display font-bold tracking-[0.2em] cursor-pointer"
                >
                  踏入银杏山谷
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Concise Controls Guide */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-[#a8967a] mir-text-shadow">
          <span>左键：行走 / 攻击 / 对话 / 拾取</span>
          <span>·</span>
          <span>右键：快速奔跑</span>
          <span>·</span>
          <span>F1-F8：技能</span>
          <span>·</span>
          <span>1-6：药品</span>
          <span>·</span>
          <span>B背包 / C装备 / K技能 / G行会与攻沙 / M世界地图</span>
        </div>
      </div>
    </div>
  );
};
