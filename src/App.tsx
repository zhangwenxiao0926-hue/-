/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { Gender, HudSnapshot, PlayerClass, PlayerSaveData } from './game/types';
import {
  createNewCharacter,
  deleteCharacter,
  loadAllSaves,
  saveCharacter,
} from './game/systems/storage';
import { GameEngine } from './game/engine/GameEngine';
import { MarfaScene } from './game/engine/MarfaScene';
import { LoginScreen } from './components/LoginScreen';
import { GameHUD } from './components/GameHUD';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class GameErrorBoundary extends React.Component<
  { children: React.ReactNode; onRecover: () => void },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || '未知渲染错误' };
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#0b0907] flex items-center justify-center p-6 text-[#e6d5b8]">
          <div className="mir-panel max-w-md w-full p-6 text-center space-y-4">
            <h1 className="font-display text-xl font-bold text-[#f2d694]">玛法大陆连接中断</h1>
            <p className="text-xs text-[#bfb094] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onRecover();
              }}
              className="mir-btn-primary px-5 py-2 text-xs font-bold cursor-pointer"
            >
              返回角色选择界面
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const GameViewport: React.FC<{
  save: PlayerSaveData;
  onReturnLogin: () => void;
  onResetComplete: () => void;
}> = ({ save, onReturnLogin, onResetComplete }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<GameEngine | null>(null);
  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const eng = new GameEngine(save);
    setEngine(eng);

    const unsubscribe = eng.subscribe((nextSnap) => {
      setSnap({ ...nextSnap });
    });

    let game: Phaser.Game | null = null;
    try {
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent,
        width: window.innerWidth,
        height: window.innerHeight,
        backgroundColor: '#0b0907',
        pixelArt: false,
        antialias: true,
        roundPixels: false,
        scale: {
          mode: Phaser.Scale.RESIZE,
          autoCenter: Phaser.Scale.NO_CENTER,
          width: window.innerWidth,
          height: window.innerHeight,
        },
        scene: [],
      });

      game.scene.add('MarfaScene', MarfaScene, true, { engine: eng });
    } catch (err) {
      setInitError(err instanceof Error ? err.message : '游戏引擎初始化失败');
    }

    const handleBeforeUnload = () => {
      eng.saveNow();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        if (!game) return;
        const rect = entries[0]?.contentRect;
        const w = Math.max(320, Math.round(rect?.width || parent.clientWidth || window.innerWidth));
        const h = Math.max(240, Math.round(rect?.height || parent.clientHeight || window.innerHeight));
        if (game.scale.width !== w || game.scale.height !== h) {
          game.scale.resize(w, h);
        }
      });
      resizeObserver.observe(parent);
    }

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('beforeunload', handleBeforeUnload);
      unsubscribe();
      eng.attachScene(null);
      eng.destroy();
      if (game) {
        game.destroy(true);
      }
      setEngine(null);
      setSnap(null);
    };
  }, [save]);

  if (initError) {
    return (
      <div className="fixed inset-0 bg-[#0b0907] flex items-center justify-center p-6">
        <div className="mir-panel max-w-md w-full p-6 text-center space-y-4">
          <div className="font-display text-lg font-bold text-[#f2d694]">图形引擎启动失败</div>
          <div className="text-xs text-[#bfb094]">{initError}</div>
          <button
            type="button"
            onClick={onReturnLogin}
            className="mir-btn-primary px-5 py-2 text-xs font-bold cursor-pointer"
          >
            返回登录界面
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-[#0b0907] overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />
      {engine && snap && (
        <GameHUD
          snap={snap}
          engine={engine}
          onReturnLogin={onReturnLogin}
          onResetComplete={onResetComplete}
        />
      )}
    </div>
  );
};

export default function App() {
  const [saves, setSaves] = useState<PlayerSaveData[]>(() => loadAllSaves());
  const [activeSave, setActiveSave] = useState<PlayerSaveData | null>(null);

  const refreshSaves = useCallback(() => {
    setSaves(loadAllSaves());
  }, []);

  const handleEnterGame = useCallback((save: PlayerSaveData) => {
    setActiveSave(structuredClone(save));
  }, []);

  const handleCreateCharacter = useCallback(
    (name: string, playerClass: PlayerClass, gender: Gender) => {
      const fresh = createNewCharacter(name, playerClass, gender);
      saveCharacter(fresh);
      setSaves(loadAllSaves());
      setActiveSave(fresh);
    },
    []
  );

  const handleDeleteCharacter = useCallback((id: string) => {
    deleteCharacter(id);
    setSaves(loadAllSaves());
  }, []);

  const handleReturnLogin = useCallback(() => {
    setActiveSave(null);
    refreshSaves();
  }, [refreshSaves]);

  const handleResetComplete = useCallback(() => {
    setActiveSave(null);
    setSaves([]);
  }, []);

  return (
    <GameErrorBoundary onRecover={handleReturnLogin}>
      {activeSave ? (
        <GameViewport
          key={activeSave.id}
          save={activeSave}
          onReturnLogin={handleReturnLogin}
          onResetComplete={handleResetComplete}
        />
      ) : (
        <LoginScreen
          saves={saves}
          onEnterGame={handleEnterGame}
          onCreateCharacter={handleCreateCharacter}
          onDeleteCharacter={handleDeleteCharacter}
        />
      )}
    </GameErrorBoundary>
  );
}
