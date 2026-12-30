export type GameEventMap = {
  KEY_UNLOCKED: { levelId: string };
  SHARD_COLLECTED: { id: string; collected: number; total: number };
  TABLET_OPEN: { id: string; title: string; lines: string[] };
  TABLET_CLOSE: undefined;
  NPC_DIALOGUE_OPEN: {
    id: string;
    name: string;
    role: string;
    lines: string[];
    actions?: Array<{ id: string; label: string; targetPlanetId?: string }>;
  };
  NPC_DIALOGUE_CLOSE: undefined;
  TRAVEL_TO_PLANET: { planetId: string };
  MAP_TOGGLE: undefined;
  PLAYER_POS_UPDATE: { x: number; z: number; yaw: number };
  HERO_DAMAGED: { hp: number; maxHp: number };
  LEVEL_COMPLETE: { levelId: string; levelName: string };
  INTERACT_PROMPT: { label: string | null };
  CAPTION_SHOW: { text: string; durationMs?: number };
  TOAST_SHOW: { text: string; durationMs?: number };
  PLAYER_INPUT_LOCKED: { locked: boolean };
  GAME_PAUSED: { paused: boolean };
  INPUT_ACTION: { action: 'W' | 'A' | 'S' | 'D' | 'JUMP' | 'DASH' | 'SEVER' };
  INPUT_DEVICE_CHANGED: {
    device: 'keyboard_mouse' | 'touch' | 'gamepad';
  };
  TOUCH_AIM_CHANGED: { active: boolean };
  PARTY_SIZE_CHANGED: { partySize: number };
  GAMEPLAY_STARTED: undefined;
  FPS_UPDATE: { fps: number };
  LEVEL_STATS: {
    levelId: string;
    levelName: string;
    levelSubtitle: string;
    shardsTotal: number;
  };
  CAMERA_MODE_TOGGLE: undefined;
  CAMERA_MODE_CHANGED: { mode: 'third_person' | 'first_person' };
  STANCE_CHANGED: { stance: 'EXPLORE_MELEE' | 'RANGED_AIM' | 'FIRST_PERSON' };
  HIT_CONFIRM: { kind: 'sword' | 'gun'; kill: boolean };
  CROSSHAIR_BLOOM: { amount: number };
  GUN_HEAT_UPDATE: { heat: number; overheated: boolean };
  WEAPON_SET: { weapon: 'gun' | 'sword' };
  WEAPON_CHANGED: { weapon: 'gun' | 'sword' };
  JETPACK_UPDATE: { fuel: number; active: boolean };
  TIME_OF_DAY_CYCLE: undefined;
  TIME_OF_DAY_UPDATE: { hour: number; label: string };
  SCREEN_FADE: { active: boolean };
  OPEN_CUSTOMIZER: undefined;
  ENTER_INTERIOR: { interiorId: string };
  EXIT_INTERIOR: undefined;
  EMOTE_TRIGGER: { emote: 'wave' | 'cheer' | 'spin' };
  SUNBIT_COLLECTED: { amount: number; combo: number };
  SKYRAIL_OPEN: undefined;
  SKYRAIL_CLOSE: undefined;
};

type Listener<T> = (payload: T) => void;

class EventBusImpl {
  private readonly listeners = new Map<keyof GameEventMap, Set<Listener<never>>>();

  public on<K extends keyof GameEventMap>(
    event: K,
    listener: Listener<GameEventMap[K]>
  ): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<never>);
    return () => {
      set?.delete(listener as Listener<never>);
    };
  }

  public emit<K extends keyof GameEventMap>(
    event: K,
    ...args: GameEventMap[K] extends undefined ? [] : [GameEventMap[K]]
  ): void {
    const set = this.listeners.get(event);
    if (!set) return;
    const payload = args[0] as GameEventMap[K];
    for (const fn of set) {
      (fn as Listener<GameEventMap[K]>)(payload);
    }
  }

  public clear(): void {
    this.listeners.clear();
  }
}

export const EventBus = new EventBusImpl();
