import type * as THREE from 'three';
import type { SoundSynth } from '../../audio/SoundSynth';
import type { SolidCollider } from '../../core/Physics';

export interface InteriorInteractPoint {
  x: number;
  y: number;
  z: number;
  radius?: number;
  label: string;
  onInteract: (audio: SoundSynth) => void;
}

export interface BuiltInteriorRoom {
  group: THREE.Group;
  colliders: SolidCollider[];
  interactPoints: InteriorInteractPoint[];
  onUpdate?: (dt: number, elapsed: number) => void;
}

export interface InteriorDefinition {
  id: string;
  name: string;
  /** World-space return coordinate when exiting this pocket interior. */
  exitPosition: { x: number; y: number; z: number; yaw?: number };
  /** Spawn point inside the isolated room coordinate space. */
  spawnPosition: { x: number; y: number; z: number; yaw?: number };
  floorY: number;
  /** Builds the isolated interior room scene group with colliders & interactive stations. */
  buildRoom: () => BuiltInteriorRoom;
}

export interface InteriorTransitionCallbacks {
  onEnter?: (interior: InteriorDefinition, built: BuiltInteriorRoom) => void;
  onExit?: (interior: InteriorDefinition) => void;
}

/**
 * Manages instant pocket-interior room transitions (Player Home, Shops, Cafés)
 * with zero outdoor draw calls while inside.
 */
export class InteriorLoader {
  private readonly interiors = new Map<string, InteriorDefinition>();
  private readonly callbacks: InteriorTransitionCallbacks;
  private activeInteriorId: string | null = null;
  private activeBuilt: BuiltInteriorRoom | null = null;

  constructor(callbacks: InteriorTransitionCallbacks = {}) {
    this.callbacks = callbacks;
  }

  registerInterior(def: InteriorDefinition): void {
    this.interiors.set(def.id, def);
  }

  getRegisteredIds(): string[] {
    return Array.from(this.interiors.keys());
  }

  getActiveInteriorId(): string | null {
    return this.activeInteriorId;
  }

  getActiveBuilt(): BuiltInteriorRoom | null {
    return this.activeBuilt;
  }

  isInsideInterior(): boolean {
    return this.activeInteriorId !== null;
  }

  enterInterior(interiorId: string): BuiltInteriorRoom | null {
    const def = this.interiors.get(interiorId);
    if (!def) return null;
    const built = def.buildRoom();
    this.activeInteriorId = def.id;
    this.activeBuilt = built;
    this.callbacks.onEnter?.(def, built);
    return built;
  }

  exitInterior(): InteriorDefinition | null {
    if (!this.activeInteriorId) return null;
    const def = this.interiors.get(this.activeInteriorId) ?? null;
    this.activeInteriorId = null;
    this.activeBuilt = null;
    if (def) {
      this.callbacks.onExit?.(def);
    }
    return def;
  }
}
