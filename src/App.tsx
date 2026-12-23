import { useEffect, useRef, useState } from 'react';
import { CatalogUI } from './catalog/CatalogUI';
import { EventBus } from './core/EventBus';
import type { InputController, InputDeviceKind } from './controls/InputController';
import { Game } from './core/Game';
import { homePlanetConfig } from './game/planets/home-planet/planet.config';
import { homePlanetHooks } from './game/planets/home-planet/planet.hooks';
import { CampaignState } from './state/CampaignState';
import { useGameStore } from './state/useGameStore';
import { HUDController } from './ui/HUDController';
import { LobbyUI } from './ui/LobbyUI';
import { MobileControls } from './ui/MobileControls';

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

  const screen = useGameStore((s) => s.screen);
  const setScreen = useGameStore((s) => s.setScreen);
  const bootstrap = useGameStore((s) => s.bootstrap);
  const isTouchDevice = useGameStore((s) => s.isTouchDevice);
  const touchMode = useGameStore((s) => s.profile.touchMode);
  const showTouchControls =
    touchMode === 'always' || (touchMode === 'auto' && inputDevice === 'touch');

  const isLive3D = screen === 'lobby' || screen === 'playing';

  useEffect(() => {
    void bootstrap();
    return EventBus.on('INPUT_DEVICE_CHANGED', ({ device }) => setInputDevice(device));
  }, [bootstrap]);

  useEffect(() => {
    if (!isLive3D) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const game = new Game(canvas);
    gameRef.current = game;
    game.setLobbyMode(screen === 'lobby');
    game.loadLevel(homePlanetConfig, homePlanetHooks);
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
      gameRef.current.loadLevel(homePlanetConfig, homePlanetHooks);
    }
  }, [screen]);

  const handleReturnToLobby = () => {
    useGameStore.setState({
      levelCompleted: false,
      activeTablet: null,
      nearbyInteractLabel: null,
    });
    setScreen('lobby');
  };

  const handleBeginJourney = (continueSave: boolean) => {
    const game = gameRef.current;
    if (!game) return;
    if (isTouchDevice && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      const orientation = window.screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      orientation?.lock?.('landscape').catch(() => {});
    }
    if (continueSave && CampaignState.load().tutorialCompleted) {
      game.setLobbyMode(false);
      game.loadLevel(homePlanetConfig, homePlanetHooks);
    } else {
      game.beginJourney();
    }
    setScreen('playing');
  };

  if (screen === 'loading') {
    return (
      <div className="screen-backdrop">
        <div className="loading-pill">Awakening Sanctuary...</div>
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
          onGuestJoined={(peerId, cfg) => gameRef.current?.spawnLobbyGuest(peerId, cfg)}
          onGuestLeft={(peerId) => gameRef.current?.removeLobbyGuest(peerId)}
        />
      )}

      {screen === 'playing' && (
        <>
          <HUDController
            getCurrentLevelDef={() => gameRef.current?.getCurrentLevelDef() ?? null}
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

          {showTouchControls && inputManager && <MobileControls inputManager={inputManager} />}
        </>
      )}
    </div>
  );
}

export default App;
