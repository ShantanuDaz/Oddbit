import { useEffect, useRef, useState } from 'react';
import { CatalogUI } from './catalog/CatalogUI';
import { EventBus } from './core/EventBus';
import type { InputController, InputDeviceKind } from './controls/InputController';
import { Game } from './core/Game';
import { CoopService } from './network/CoopService';
import { PLANET_REGISTRY } from './game/planets/planet-registry';
import { useGameStore } from './state/useGameStore';
import { CharacterStudioModal } from './ui/CharacterStudioModal';
import { HUDController } from './ui/HUDController';
import { LobbyUI } from './ui/LobbyUI';
import { SkyRailHUD } from './ui/minigames/SkyRailHUD';
import { TouchControlsUI } from './ui/TouchControlsUI';
import { useIsTouchLayout } from './ui/useIsTouchLayout';

export function App() {
  const isCatalogMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('catalog') === '1';

  if (isCatalogMode) {
    return <CatalogUI />;
  }

  return <GameApp />;
}

function GameApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const [inputManager, setInputManager] = useState<InputController | null>(null);
  const [inputDevice, setInputDevice] = useState<InputDeviceKind>('keyboard_mouse');
  const [skyRailOpen, setSkyRailOpen] = useState(false);

  const screen = useGameStore((s) => s.screen);
  const setScreen = useGameStore((s) => s.setScreen);
  const characterStudioOpen = useGameStore((s) => s.characterStudioOpen);
  const setCharacterStudioOpen = useGameStore((s) => s.setCharacterStudioOpen);
  const bootstrap = useGameStore((s) => s.bootstrap);
  const isTouchLayout = useIsTouchLayout();
  const touchMode = useGameStore((s) => s.profile.touchMode);
  const showTouchControls =
    touchMode === 'always' || (touchMode === 'auto' && (isTouchLayout || inputDevice === 'touch'));

  const isLive3D = screen === 'lobby' || screen === 'playing';

  useEffect(() => {
    void bootstrap();
    const u1 = EventBus.on('INPUT_DEVICE_CHANGED', ({ device }) => setInputDevice(device));
    const u2 = EventBus.on('SKYRAIL_OPEN', () => setSkyRailOpen(true));
    const u3 = EventBus.on('SKYRAIL_CLOSE', () => setSkyRailOpen(false));
    return () => {
      u1();
      u2();
      u3();
    };
  }, [bootstrap]);

  useEffect(() => {
    if (!isLive3D) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const game = new Game(canvas);
    gameRef.current = game;
    game.setLobbyMode(screen === 'lobby');
    const entry = PLANET_REGISTRY['00_home_planet'];
    game.loadLevel(entry.config, entry.hooks);
    game.start();
    setInputManager(game.inputManager);

    const onResize = () => {
      game.resize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      game.dispose();
      gameRef.current = null;
      setInputManager(null);
    };
    // Mount once when entering live 3D ('lobby' or 'playing') so lobby -> playing has zero cut!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLive3D]);

  useEffect(() => {
    if (screen === 'lobby' && gameRef.current) {
      useGameStore.setState({
        levelCompleted: false,
        activeTablet: null,
        nearbyInteractLabel: null,
      });
      gameRef.current.setLobbyMode(true);
      const entry = PLANET_REGISTRY['00_home_planet'];
      gameRef.current.loadLevel(entry.config, entry.hooks);
    }
  }, [screen]);

  const handleReturnToLobby = () => {
    const store = useGameStore.getState();
    if (store.activeJourney && store.coopIsHost) {
      void store.saveActiveJourney({ ...store.activeJourney, lastPlayedAt: Date.now() });
    }
    CoopService.notifyHostClosingAndDisconnect();
    gameRef.current?.quitToTitle();
    useGameStore.setState({
      levelCompleted: false,
      activeTablet: null,
      nearbyInteractLabel: null,
      hostEndedModal: false,
      activeJourney: null,
      activeJourneyId: null,
    });
    setScreen('lobby');
  };

  const handleBeginJourney = (_continueSave: boolean) => {
    const game = gameRef.current;
    if (!game) return;
    if (showTouchControls && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      const orientation = window.screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      orientation?.lock?.('landscape').catch(() => {});
    }
    game.beginJourney();
    setScreen('playing');
  };

  if (screen === 'loading') {
    return (
      <div className="screen-backdrop">
        <div className="loading-pill">Warming up thrusters...</div>
      </div>
    );
  }

  return (
    <div className="game-shell">
      <canvas ref={canvasRef} className="game-canvas" />

      {screen === 'lobby' && (
        <LobbyUI
          onBeginJourney={handleBeginJourney}
          onProfileChanged={() => gameRef.current?.refreshHeroProfile()}
        />
      )}

      {screen === 'playing' && !skyRailOpen && (
        <>
          <HUDController
            getCurrentLevelDef={() => gameRef.current?.getCurrentLevelDef() ?? null}
            isTouchLayout={showTouchControls}
            onRestart={() => gameRef.current?.restartLevel()}
            onContinueNext={() => gameRef.current?.continueToNextLevel()}
            onReturnToLobby={handleReturnToLobby}
            onProfileChanged={() => gameRef.current?.refreshHeroProfile()}
          />

          {!showTouchControls && (
            <div className="controls-footer">
              {inputDevice === 'gamepad'
                ? 'L-Stick Move · R-Stick Aim · LT ADS · RT Fire/Sword · X Sword · A Jump · B Dash · R3 Cam'
                : 'WASD Move · Mouse Look · Click Sword · R-Click ADS + Click Fire · Q/1/2 Weapon · V Cam'}
            </div>
          )}

          {showTouchControls && inputManager && <TouchControlsUI inputManager={inputManager} />}
        </>
      )}

      {skyRailOpen && (
        <SkyRailHUD
          onExit={() => {
            setSkyRailOpen(false);
            EventBus.emit('SKYRAIL_CLOSE');
          }}
        />
      )}

      {characterStudioOpen && (
        <CharacterStudioModal
          onClose={() => {
            setCharacterStudioOpen(false);
            if (screen === 'playing') {
              EventBus.emit('GAME_PAUSED', { paused: false });
            }
          }}
          onSaved={() => gameRef.current?.refreshHeroProfile()}
        />
      )}
    </div>
  );
}

export default App;
