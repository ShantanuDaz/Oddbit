import * as THREE from 'three';
import { AudioSynth } from '../../../audio/SoundSynth';
import { buildHeroRig, type SculptedHeroRig } from '../../../entities/hero/HeroRig';
import { buildJetpackGroup, type JetpackRig } from '../../../entities/hero/HeroJetpack';
import { useGameStore } from '../../../state/useGameStore';
import { SkyRailCoop } from './SkyRailCoop';
import { SkyRailFX } from './SkyRailFX';
import {
  TRACK_SEGMENT_COUNT,
  TRACK_SEGMENT_LEN,
  createFinishArch,
  createSkyBackdrop,
  createSkyStation,
  createTrackSegment,
} from './SkyRailEnvironment';
import { SkyRailInput, type SkyRailAction } from './SkyRailInput';
import {
  BOARD_SKINS,
  SKYBOARD_DURATION_S,
  getActiveMission,
  getUpgradeDuration,
  type MiniMission,
} from './SkyRailPerks';
import {
  CHUNK_LENGTH,
  JETPACK_CRUISE_Y,
  LANE_POSITIONS,
  LAUNCH_RUNWAY_M,
  TRAIN_ROOF_Y,
  generateChunkPattern,
  mulberry32,
  speedAtDistance,
  type SkyRailObstacleKind,
  type SkyRailPowerupKind,
} from './SkyRailPRNG';
import {
  createObstacleMesh,
  createPowerupMesh,
  createSkyBoardMesh,
} from './SkyRailTrackFactory';

export type SkyRailMode = 'solo' | 'coop';

export interface SkyRailCallout {
  id: number;
  text: string;
  tone: 'gold' | 'teal' | 'coral';
}

export interface SkyRailHudSnapshot {
  mode: SkyRailMode;
  distance: number;
  score: number;
  coins: number;
  hearts: number;
  maxHearts: number;
  timeLeft: number;
  rank: number;
  totalPlayers: number;
  combo: number;
  speed: number;
  speedFactor: number;
  multiplier: number;
  skyBoardsLeft: number;
  boardTimer: number;
  magnetTimer: number;
  jetpackTimer: number;
  bootsTimer: number;
  multTimer: number;
  callout: SkyRailCallout | null;
  missionLabel: string;
  missionProgress: number;
  missionTarget: number;
  missionDone: boolean;
}

export interface SkyRailFinishSummary {
  mode: SkyRailMode;
  distance: number;
  score: number;
  coins: number;
  bonusSunbits: number;
  missionBonus: number;
  totalSunbits: number;
  rank: number;
  totalPlayers: number;
  medal: 'bronze' | 'silver' | 'gold';
  placements: Array<{ name: string; score: number; coins: number; isLocal: boolean }>;
}

interface PooledObstacle {
  active: boolean;
  hit: boolean;
  nearMissed: boolean;
  roofed: boolean;
  kind: SkyRailObstacleKind;
  lane: number;
  z: number;
  length: number;
  oncomingSpeed: number;
  mesh: THREE.Group;
}

interface PooledCoin {
  active: boolean;
  lane: number;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Mesh;
}

interface PooledPowerup {
  active: boolean;
  kind: SkyRailPowerupKind;
  lane: number;
  z: number;
  mesh: THREE.Group;
}

const COOP_DURATION_S = 60;
const GRAVITY = -34;
const JUMP_VY = 12.6;
const BOOTS_JUMP_VY = 17.8;
const INPUT_BUFFER_S = 0.14;
const COYOTE_S = 0.09;

export class SkyRailRunner {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly container: HTMLElement;
  private readonly audio = new AudioSynth();
  private readonly input: SkyRailInput;
  private readonly coop: SkyRailCoop;
  private readonly fx = new SkyRailFX();
  private readonly onHudUpdate: (snap: SkyRailHudSnapshot) => void;
  private readonly onFinish: (summary: SkyRailFinishSummary) => void;

  private readonly trackSegments: THREE.Group[] = [];
  private readonly station: THREE.Group;
  private readonly blimps: THREE.Group[];
  private readonly clouds: THREE.Group[];
  private readonly finishArch: THREE.Group;
  private readonly obstaclePool: PooledObstacle[] = [];
  private readonly coinPool: PooledCoin[] = [];
  private readonly powerupPool: PooledPowerup[] = [];
  private readonly heroRig: SculptedHeroRig;
  private readonly jetpackRig: JetpackRig;
  private readonly recoveryRing: THREE.Mesh;
  private readonly heroHolder = new THREE.Group();
  private readonly boardRig: ReturnType<typeof createSkyBoardMesh>;
  private readonly remoteRigs = new Map<number, { holder: THREE.Group; rig: SculptedHeroRig }>();

  private mode: SkyRailMode = 'solo';
  private rand = mulberry32(1337);
  private running = false;
  private paused = false;
  private disposed = false;
  private rafId = 0;
  private lastTs = 0;
  private hudEmitTimer = 0;
  private elapsed = 0;
  private nextChunkZ = -CHUNK_LENGTH;
  private nextChunkIdx = 0;

  // Player kinematics & game feel
  private lane = 1;
  private prevLane = 1;
  private lastLaneSwitchAt = -10;
  private lastCloseCallAt = -10;
  private wasJetpacking = false;
  private heroX = 0;
  private heroY = 0;
  private heroVy = 0;
  private groundY = 0;
  private coyoteTimer = 0;
  private onRoof = false;
  private rollTimer = 0;
  private slidePose = 0;
  private bankAngle = 0;
  private camRoll = 0;
  private invulnTimer = 0;
  private boostTimer = 0;
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private skidFxTimer = 0;
  private jetStreamTimer = 0;

  // Input buffer
  private bufferedAction: SkyRailAction | null = null;
  private bufferTimer = 0;

  // Power-ups & Sky-Board
  private boardTimer = 0;
  private magnetTimer = 0;
  private jetpackTimer = 0;
  private bootsTimer = 0;
  private multTimer = 0;

  // Scoring & mission
  private distance = 0;
  private score = 0;
  private coins = 0;
  private combo = 0;
  private hearts = 3;
  private timeLeft = COOP_DURATION_S;
  private speed = 13.5;
  private callout: SkyRailCallout | null = null;
  private calloutSeq = 0;
  private calloutTimer = 0;
  private mission: MiniMission = getActiveMission(0);
  private boardsUsed = 0;
  private roofsVisited = 0;
  private closeCalls = 0;
  private missionDone = false;

  constructor(
    container: HTMLElement,
    coop: SkyRailCoop,
    onHudUpdate: (snap: SkyRailHudSnapshot) => void,
    onFinish: (summary: SkyRailFinishSummary) => void,
  ) {
    this.container = container;
    this.coop = coop;
    this.onHudUpdate = onHudUpdate;
    this.onFinish = onFinish;

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(200, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;';
    container.appendChild(this.renderer.domElement);

    // Bright sunlit Solterra sky with golden-cyan exponential fog
    this.scene.background = new THREE.Color(0x6bd3ef);
    this.scene.fog = new THREE.FogExp2(0xa5e4f5, 0.0085);

    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.2, 240);
    this.camera.position.set(2.4, 3.8, 7.2);
    this.camera.lookAt(0, 1.5, -14);

    this.scene.add(new THREE.HemisphereLight(0xfffdf5, 0x3fa9c9, 1.35));
    const sun = new THREE.DirectionalLight(0xfff4d4, 1.65);
    sun.position.set(18, 34, 16);
    this.scene.add(sun);

    const backdrop = createSkyBackdrop();
    this.blimps = backdrop.blimps;
    this.clouds = backdrop.clouds;
    this.scene.add(backdrop.group);

    this.station = createSkyStation();
    this.scene.add(this.station);

    for (let i = 0; i < TRACK_SEGMENT_COUNT; i++) {
      const seg = createTrackSegment(i);
      seg.position.z = -i * TRACK_SEGMENT_LEN;
      this.scene.add(seg);
      this.trackSegments.push(seg);
    }

    this.finishArch = createFinishArch();
    this.scene.add(this.finishArch);
    this.scene.add(this.fx.group);

    // Pre-allocate obstacle pools
    const counts: Array<[SkyRailObstacleKind, number]> = [
      ['train_parked', 6], ['train_ramp', 5], ['train_oncoming', 5],
      ['hurdle', 8], ['gantry', 6], ['boost', 4],
    ];
    for (const [kind, n] of counts) {
      for (let i = 0; i < n; i++) {
        const mesh = createObstacleMesh(kind);
        mesh.visible = false;
        this.scene.add(mesh);
        this.obstaclePool.push({
          active: false, hit: false, nearMissed: false, roofed: false,
          kind, lane: 1, z: 0, length: 11, oncomingSpeed: 0, mesh,
        });
      }
    }

    // Pre-allocate 84 Sunbit coins
    const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.13, 14);
    coinGeo.rotateZ(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xffd23f, emissive: 0xd97706, emissiveIntensity: 0.45, metalness: 0.65, roughness: 0.22,
    });
    for (let i = 0; i < 84; i++) {
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.coinPool.push({ active: false, lane: 1, x: 0, y: 0.95, z: 0, mesh });
    }

    // Pre-allocate power-up pools
    const pKinds: SkyRailPowerupKind[] = ['magnet', 'jetpack', 'boots', 'multiplier'];
    for (const kind of pKinds) {
      for (let i = 0; i < 3; i++) {
        const mesh = createPowerupMesh(kind);
        mesh.visible = false;
        this.scene.add(mesh);
        this.powerupPool.push({ active: false, kind, lane: 1, z: 0, mesh });
      }
    }

    const store = useGameStore.getState();
    this.heroRig = buildHeroRig(store.heroAppearance);
    this.heroRig.root.rotation.y = Math.PI;
    this.jetpackRig = buildJetpackGroup();
    this.jetpackRig.group.visible = false;
    this.heroRig.torso.add(this.jetpackRig.group);
    this.heroHolder.add(this.heroRig.root);

    const safePerks = store.personalProfile?.arcadePerks;
    this.boardRig = createSkyBoardMesh(safePerks?.selectedBoardSkin ?? 'sunbeam');
    this.boardRig.group.position.y = 0.08;
    this.heroHolder.add(this.boardRig.group);

    // Translucent golden recovery shield ring around hero feet during invulnerability
    this.recoveryRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.075, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 }),
    );
    this.recoveryRing.rotation.x = Math.PI / 2;
    this.recoveryRing.position.y = 0.14;
    this.recoveryRing.visible = false;
    this.heroHolder.add(this.recoveryRing);

    this.scene.add(this.heroHolder);

    this.input = new SkyRailInput(this.renderer.domElement, (action) => this.queueAction(action));
    window.addEventListener('resize', this.handleResize);
    this.frameChaseCamera(0);
    this.renderer.render(this.scene, this.camera);
  }

  private frameChaseCamera(dt: number): void {
    const targetFov = 60 + Math.min(1, Math.max(0, (this.speed - 13.5) / 18)) * 14;
    if (dt > 0) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
    } else {
      this.camera.fov = targetFov;
    }
    this.camera.updateProjectionMatrix();
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 0.42 : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 0.34 : 0;
    const isFlying = this.jetpackTimer > 0;
    this.camera.position.set(
      this.heroX * 0.35 + shakeX,
      4.1 + this.heroY * (isFlying ? 0.85 : 0.55) + shakeY,
      7.6,
    );
    this.camera.lookAt(this.heroX * 0.16, isFlying ? this.heroY + 2.6 : 1.5 + this.heroY * 0.42, -14);
    this.camera.rotation.z += this.camRoll;
  }

  private resetPools(): void {
    for (let i = 0; i < this.trackSegments.length; i++) {
      this.trackSegments[i].position.z = -i * TRACK_SEGMENT_LEN;
    }
    for (const o of this.obstaclePool) {
      o.active = false;
      o.hit = false;
      o.nearMissed = false;
      o.roofed = false;
      o.mesh.visible = false;
    }
    for (const c of this.coinPool) {
      c.active = false;
      c.mesh.visible = false;
    }
    for (const p of this.powerupPool) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  private spawnLaunchRunwayCoins(): void {
    // Welcoming line of starter Sunbit coins down center lane (z = -10 to -38)
    for (let i = 0; i < 8; i++) {
      const c = this.coinPool.find((x) => !x.active);
      if (!c) break;
      c.active = true;
      c.lane = 1;
      c.x = LANE_POSITIONS[1];
      c.y = 0.95;
      c.z = -10 - i * 4;
      c.mesh.position.set(c.x, c.y, c.z);
      c.mesh.visible = true;
    }
  }

  /** Positions Hero centered on lane 0 with 45m obstacle-free runway during 3-2-1 countdown. */
  public prepareCountdown(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.lane = 1;
    this.prevLane = 1;
    this.heroX = 0;
    this.heroY = 0;
    this.heroVy = 0;
    this.groundY = 0;
    this.bankAngle = 0;
    this.camRoll = 0;
    this.invulnTimer = 0;
    this.jetpackTimer = 0;
    this.boardTimer = 0;
    this.shakeTimer = 0;
    this.speed = 13.5;
    this.heroHolder.position.set(0, 0, 0);
    this.heroHolder.rotation.set(0, 0, 0);
    this.heroRig.root.scale.set(1, 1, 1);
    this.heroRig.root.position.set(0, 0, 0);
    this.heroRig.root.rotation.set(0, Math.PI, 0);
    this.heroRig.root.visible = true;
    this.heroRig.torso.rotation.x = 0;
    this.recoveryRing.visible = false;
    this.jetpackRig.group.visible = false;
    this.boardRig.group.visible = false;
    this.station.position.z = 0;
    this.station.visible = true;
    this.finishArch.visible = false;
    this.resetPools();
    this.spawnLaunchRunwayCoins();
    this.frameChaseCamera(0);
    this.renderer.render(this.scene, this.camera);
  }

  public start(mode: SkyRailMode, seed = Math.floor(Math.random() * 1_000_000), missionIndex = 0): void {
    this.audio.unlock();
    this.mode = mode;
    this.rand = mulberry32(seed);
    this.mission = getActiveMission(missionIndex);
    this.boardsUsed = 0;
    this.roofsVisited = 0;
    this.closeCalls = 0;
    this.missionDone = false;

    const skinId = useGameStore.getState().personalProfile?.arcadePerks?.selectedBoardSkin ?? 'sunbeam';
    const skin = BOARD_SKINS.find((s) => s.id === skinId) ?? BOARD_SKINS[0];
    this.boardRig.deckMat.color.setHex(skin.deckHex);
    this.boardRig.deckMat.emissive.setHex(skin.deckHex);
    this.boardRig.trimMat.color.setHex(skin.trimHex);
    this.boardRig.trailMat.color.setHex(skin.trailHex);

    this.running = true;
    this.paused = false;
    this.elapsed = 0;
    this.distance = 0;
    this.score = 0;
    this.coins = 0;
    this.combo = 0;
    this.hearts = 3;
    this.timeLeft = COOP_DURATION_S;
    this.speed = 13.5;
    this.lane = 1;
    this.prevLane = 1;
    this.heroX = 0;
    this.heroY = 0;
    this.heroVy = 0;
    this.groundY = 0;
    this.coyoteTimer = 0;
    this.onRoof = false;
    this.rollTimer = 0;
    this.slidePose = 0;
    this.bankAngle = 0;
    this.camRoll = 0;
    this.invulnTimer = 0;
    this.boostTimer = 0;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.boardTimer = 0;
    this.magnetTimer = 0;
    this.jetpackTimer = 0;
    this.bootsTimer = 0;
    this.multTimer = 0;
    this.callout = null;
    this.calloutTimer = 0;
    this.station.position.z = 0;
    this.station.visible = true;
    this.finishArch.visible = false;
    this.wasJetpacking = false;
    this.lastLaneSwitchAt = -10;
    this.lastCloseCallAt = -10;
    this.fx.reset();
    this.resetPools();
    this.spawnLaunchRunwayCoins();

    // Enforce 45m obstacle-free launch runway
    this.nextChunkZ = -(LAUNCH_RUNWAY_M + 3);
    this.nextChunkIdx = 0;
    for (let i = 0; i < 8; i++) this.spawnNextChunk();

    this.coop.resetRun();
    this.syncRemoteRigs();
    this.lastTs = performance.now();
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(this.loop);
  }

  public triggerAction(action: SkyRailAction): void {
    this.queueAction(action);
  }

  private queueAction(action: SkyRailAction): void {
    if (!this.running || this.paused) return;
    this.audio.unlock();
    if (action === 'board') {
      this.activateSkyBoard();
      return;
    }
    this.bufferedAction = action;
    this.bufferTimer = INPUT_BUFFER_S;
    this.consumeBuffer();
  }

  private consumeBuffer(): void {
    if (!this.bufferedAction) return;
    const act = this.bufferedAction;
    if (act === 'left' && this.lane > 0) {
      this.prevLane = this.lane;
      this.lane -= 1;
      this.lastLaneSwitchAt = this.elapsed;
      this.bankAngle = 0.32;
      this.camRoll = 0.056;
      this.bufferedAction = null;
      this.audio.playWhoosh(false);
    } else if (act === 'right' && this.lane < 2) {
      this.prevLane = this.lane;
      this.lane += 1;
      this.lastLaneSwitchAt = this.elapsed;
      this.bankAngle = -0.32;
      this.camRoll = -0.056;
      this.bufferedAction = null;
      this.audio.playWhoosh(false);
    } else if (act === 'jump') {
      if (this.jetpackTimer <= 0 && (this.heroY <= this.groundY + 0.1 || this.coyoteTimer > 0)) {
        this.heroVy = this.bootsTimer > 0 ? BOOTS_JUMP_VY : JUMP_VY;
        this.coyoteTimer = 0;
        this.rollTimer = 0;
        this.bufferedAction = null;
        this.audio.playWhoosh(true);
        this.fx.spawnBurst(this.heroX, this.heroY + 0.1, 0, 5, 2.4, 0xfef08a);
      }
    } else if (act === 'roll') {
      if (this.jetpackTimer <= 0) {
        if (this.heroY > this.groundY + 0.18) {
          this.heroVy = -26; // crisp air fast-slam straight into power-slide!
        }
        this.rollTimer = 0.58;
        this.bufferedAction = null;
        this.audio.playWhoosh(false);
      }
    }
  }

  private activateSkyBoard(): void {
    if (this.boardTimer > 0) return;
    const store = useGameStore.getState();
    const avail = store.personalProfile?.arcadePerks?.skyBoards ?? 0;
    if (avail <= 0) {
      this.showCallout('NO SKY-BOARDS!', 'coral');
      return;
    }
    store.updateArcadePerks({ skyBoards: avail - 1 });
    this.boardTimer = SKYBOARD_DURATION_S;
    this.boardsUsed += 1;
    this.audio.playSunbitChime(6);
    this.fx.spawnShockwave(this.heroX, this.heroY, 0);
    this.showCallout('SKY-BOARD ON!', 'teal');
  }

  private showCallout(text: string, tone: SkyRailCallout['tone']): void {
    this.calloutSeq += 1;
    this.callout = { id: this.calloutSeq, text, tone };
    this.calloutTimer = 1.25;
  }

  private spawnNextChunk(): void {
    const pattern = generateChunkPattern(this.rand, this.nextChunkIdx++);
    const baseZ = this.nextChunkZ;
    this.nextChunkZ -= CHUNK_LENGTH;

    for (const def of pattern.obstacles) {
      const slot = this.obstaclePool.find((o) => !o.active && o.kind === def.kind);
      if (!slot) continue;
      slot.active = true;
      slot.hit = false;
      slot.nearMissed = false;
      slot.roofed = false;
      slot.lane = def.lane;
      slot.length = def.length;
      slot.oncomingSpeed = def.oncomingSpeed ?? 0;
      slot.z = baseZ - def.zOffset;
      slot.mesh.position.set(LANE_POSITIONS[def.lane], 0, slot.z);
      slot.mesh.visible = true;
    }

    for (const def of pattern.coins) {
      const slot = this.coinPool.find((c) => !c.active);
      if (!slot) continue;
      slot.active = true;
      slot.lane = def.lane;
      slot.x = LANE_POSITIONS[def.lane];
      slot.y = def.y;
      slot.z = baseZ - def.zOffset;
      slot.mesh.position.set(slot.x, slot.y, slot.z);
      slot.mesh.visible = true;
    }

    for (const def of pattern.powerups) {
      const slot = this.powerupPool.find((p) => !p.active && p.kind === def.kind);
      if (!slot) continue;
      slot.active = true;
      slot.lane = def.lane;
      slot.z = baseZ - def.zOffset;
      slot.mesh.position.set(LANE_POSITIONS[def.lane], 1.15, slot.z);
      slot.mesh.visible = true;
    }
  }

  private syncRemoteRigs(): void {
    for (const [slot, r] of this.coop.remotes) {
      if (!this.remoteRigs.has(slot)) {
        const holder = new THREE.Group();
        const rig = buildHeroRig(r.appearance);
        rig.root.rotation.y = Math.PI;
        holder.add(rig.root);
        this.scene.add(holder);
        this.remoteRigs.set(slot, { holder, rig });
      }
    }
  }

  private readonly loop = (ts: number): void => {
    if (this.disposed || !this.running) return;
    if (this.paused) {
      this.lastTs = ts;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.tick(dt, ts);
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.loop);
  };

  private tick(dt: number, nowMs: number): void {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.fx.update(dt);
      return;
    }
    this.elapsed += dt;
    if (this.bufferTimer > 0) {
      this.bufferTimer -= dt;
      this.consumeBuffer();
      if (this.bufferTimer <= 0) this.bufferedAction = null;
    }
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.boostTimer > 0) this.boostTimer -= dt;
    if (this.boardTimer > 0) this.boardTimer = Math.max(0, this.boardTimer - dt);
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.jetpackTimer > 0) this.jetpackTimer = Math.max(0, this.jetpackTimer - dt);
    if (this.bootsTimer > 0) this.bootsTimer = Math.max(0, this.bootsTimer - dt);
    if (this.multTimer > 0) this.multTimer = Math.max(0, this.multTimer - dt);
    if (this.rollTimer > 0) this.rollTimer = Math.max(0, this.rollTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer -= dt;
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.callout = null;
    }

    // Smooth asymptotic speed curve
    const baseSpeed = speedAtDistance(this.distance);
    const mod = this.jetpackTimer > 0 ? 1.38 : this.boostTimer > 0 ? 1.28 : 1.0;
    this.speed += (baseSpeed * mod - this.speed) * Math.min(1, dt * 6);
    const dz = this.speed * dt;
    this.distance += dz;
    const mult = this.multTimer > 0 ? 2 : 1;
    this.score = Math.round(this.distance * mult) + this.coins * 10 * mult;

    if (this.mode === 'coop') {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 6) {
        this.finishArch.visible = true;
        this.finishArch.position.z = -this.timeLeft * this.speed;
      }
      if (this.timeLeft <= 0) {
        this.finishRun();
        return;
      }
    }

    // Scroll track segments & launch station
    if (this.station.visible) {
      this.station.position.z += dz;
      if (this.station.position.z > 20) this.station.visible = false;
    }
    for (let i = 0; i < this.trackSegments.length; i++) {
      const seg = this.trackSegments[i];
      seg.position.z += dz;
      if (seg.position.z > TRACK_SEGMENT_LEN) {
        seg.position.z -= TRACK_SEGMENT_COUNT * TRACK_SEGMENT_LEN;
      }
    }
    this.nextChunkZ += dz;
    if (this.nextChunkZ > -CHUNK_LENGTH * 7) this.spawnNextChunk();

    // Gentle living sky animations
    for (let i = 0; i < this.blimps.length; i++) {
      const b = this.blimps[i];
      b.position.x += (i === 0 ? 1 : -1) * 1.6 * dt;
      if (Math.abs(b.position.x) > 58) b.position.x *= -0.95;
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const cl = this.clouds[i];
      cl.position.z += dz * 0.35;
      if (cl.position.z > 24) {
        cl.position.z -= 230;
      }
    }

    // Lateral lane glide + banking
    const targetX = LANE_POSITIONS[this.lane];
    this.heroX += (targetX - this.heroX) * Math.min(1, dt * 18);
    this.bankAngle *= Math.pow(0.06, dt);
    this.camRoll *= Math.pow(0.06, dt);

    // Update obstacles & compute walkable train-roof groundY
    let nextGroundY = 0;
    let onAnyRoof = false;
    const isSliding = this.rollTimer > 0 && this.heroY <= this.groundY + 0.2 && this.jetpackTimer <= 0;

    for (let i = 0; i < this.obstaclePool.length; i++) {
      const o = this.obstaclePool[i];
      if (!o.active) continue;
      o.z += dz + o.oncomingSpeed * dt;
      o.mesh.position.z = o.z;
      if (o.kind === 'train_oncoming') {
        const warn = o.mesh.getObjectByName('warn_strip');
        if (warn) {
          ((warn as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity =
            0.3 + Math.sin(this.elapsed * 18) * 0.25;
        }
      }
      if (o.z > 18) { o.active = false; o.mesh.visible = false; continue; }

      const halfLen = o.length * 0.5;
      const inLaneX = Math.abs(this.heroX - LANE_POSITIONS[o.lane]) < 1.1;

      // Parked train ramp & walkable roof support
      // Hero sits at z = 0; train moves toward +Z so ramp (+localZ) hits hero at NEGATIVE o.z!
      let ridingThisRamp = false;
      if ((o.kind === 'train_parked' || o.kind === 'train_ramp') && inLaneX) {
        const rampBottomZ = -(halfLen + 5.4);
        const rampTopZ = -halfLen + 0.6;
        if (o.kind === 'train_ramp' && o.z >= rampBottomZ && o.z <= rampTopZ) {
          const t = Math.min(1, Math.max(0, (o.z + halfLen + 5.4) / 5.4));
          nextGroundY = Math.max(nextGroundY, t * TRAIN_ROOF_Y);
          ridingThisRamp = true;
        }
        if (Math.abs(o.z) <= halfLen + 0.65 && (this.heroY >= TRAIN_ROOF_Y - 0.85 || ridingThisRamp)) {
          nextGroundY = Math.max(nextGroundY, TRAIN_ROOF_Y);
          onAnyRoof = true;
          if (!o.roofed) {
            o.roofed = true;
            this.roofsVisited += 1;
            if (this.onRoof === false && this.roofsVisited > 1) {
              this.score += 30;
              this.showCallout('ROOFTOP HOP! +30', 'teal');
            }
          }
        }
      }

      // Strict Near-Miss detection: never during jetpack/invuln, requires recent lane dodge or jump, 1.2s cooldown
      if (
        !o.nearMissed &&
        !o.hit &&
        this.jetpackTimer <= 0 &&
        this.invulnTimer <= 0 &&
        this.elapsed - this.lastCloseCallAt >= 1.2 &&
        Math.abs(o.z) < 2.2 &&
        (o.kind === 'train_oncoming' || o.kind === 'train_parked' || o.kind === 'hurdle') &&
        ((!inLaneX && Math.abs(this.heroX - LANE_POSITIONS[o.lane]) < 2.8 && this.elapsed - this.lastLaneSwitchAt < 0.85) ||
          (o.kind === 'hurdle' && inLaneX && this.heroY > 0.75))
      ) {
        o.nearMissed = true;
        this.lastCloseCallAt = this.elapsed;
        this.closeCalls += 1;
        this.score += 25;
        this.showCallout('CLOSE CALL! +25', 'gold');
        this.audio.playSunbitChime(4);
      }

      // Collision check (skipped while Jetpack soaring or riding a boarding ramp!)
      if (
        this.jetpackTimer <= 0 &&
        !ridingThisRamp &&
        !o.hit &&
        inLaneX &&
        Math.abs(o.z) < (o.kind.startsWith('train') ? halfLen - 0.25 : 0.95)
      ) {
        if (o.kind === 'boost') {
          o.hit = true;
          this.boostTimer = 2.0;
          this.audio.playSunbitChime(5);
        } else if (o.kind === 'hurdle' && this.heroY > 0.72) {
          continue;
        } else if (o.kind === 'gantry' && isSliding) {
          continue;
        } else if ((o.kind === 'train_parked' || o.kind === 'train_ramp') && this.heroY >= TRAIN_ROOF_Y - 0.65) {
          continue;
        } else if (o.kind.startsWith('train') && Math.abs(this.heroX - LANE_POSITIONS[this.prevLane]) > 0.6 && o.z < halfLen - 1.2) {
          // Forgiving side-bump scrape back to previous lane!
          this.lane = this.prevLane;
          this.shakeTimer = 0.16;
          this.fx.spawnBurst(this.heroX, this.heroY + 0.9, 0, 5, 3.2, 0xfde047);
          this.audio.playBonk();
        } else {
          o.hit = true;
          this.onImpact(o);
        }
      }
    }

    // Coyote time off train roofs
    if (this.onRoof && !onAnyRoof && this.heroY > 0.2 && this.heroVy <= 0) {
      this.coyoteTimer = COYOTE_S;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer -= dt;
    }
    this.onRoof = onAnyRoof;
    this.groundY = nextGroundY;

    // Vertical physics (or Jetpack cloud cruise!)
    if (this.jetpackTimer > 0) {
      this.heroY += (JETPACK_CRUISE_Y - this.heroY) * Math.min(1, dt * 6);
      this.heroVy = 0;
      this.jetStreamTimer += dt;
      if (this.jetStreamTimer >= 0.08) {
        this.jetStreamTimer = 0;
        for (let l = 0; l < 3; l++) {
          const c = this.coinPool.find((x) => !x.active);
          if (c) {
            c.active = true;
            c.lane = l;
            c.x = LANE_POSITIONS[l];
            c.y = JETPACK_CRUISE_Y + 0.8;
            c.z = -46;
            c.mesh.visible = true;
          }
        }
      }
    } else if (this.heroY > this.groundY || this.heroVy > 0) {
      this.heroVy += GRAVITY * dt;
      this.heroY += this.heroVy * dt;
      if (this.heroY <= this.groundY) {
        this.heroY = this.groundY;
        if (this.heroVy < -18) this.shakeTimer = 0.12;
        this.heroVy = 0;
      }
    } else if (this.heroY < this.groundY && this.heroVy <= 0) {
      // Climbing a boarding ramp lifts the hero smoothly up the slope
      this.heroY = this.groundY;
      this.heroVy = 0;
    } else {
      this.heroY = this.groundY;
    }

    // Real Athletic Parkour Power-Slide Pose (NO scale.y squash!)
    const targetSlide = isSliding ? 1 : 0;
    this.slidePose += (targetSlide - this.slidePose) * Math.min(1, dt * (isSliding ? 16 : 12));
    this.heroRig.root.scale.set(1, 1, 1);

    const onBoard = this.boardTimer > 0;
    const isFlying = this.jetpackTimer > 0;
    this.boardRig.group.visible = onBoard && !isFlying;
    this.jetpackRig.group.visible = isFlying;
    if (isFlying) {
      const flicker = Math.sin(this.elapsed * 38) * 0.5 + 0.5;
      this.jetpackRig.leftFlame.visible = true;
      this.jetpackRig.rightFlame.visible = true;
      this.jetpackRig.leftFlame.scale.set(1.0 + flicker * 0.14, 1.35 + flicker * 0.48, 1.0 + flicker * 0.14);
      this.jetpackRig.rightFlame.scale.set(1.0 + (1 - flicker) * 0.14, 1.35 + (1 - flicker) * 0.48, 1.0 + (1 - flicker) * 0.14);
      this.jetpackRig.nozzleMat.emissiveIntensity = 1.6 + flicker * 0.6;
      this.skidFxTimer += dt;
      if (this.skidFxTimer > 0.045) {
        this.skidFxTimer = 0;
        this.fx.spawnBurst(this.heroX - 0.15, this.heroY + 0.3, 0.28, 1, 2.4, 0xff9f43);
        this.fx.spawnBurst(this.heroX + 0.15, this.heroY + 0.3, 0.28, 1, 2.4, 0xffe066);
      }
    } else {
      this.jetpackRig.leftFlame.visible = false;
      this.jetpackRig.rightFlame.visible = false;
    }
    this.heroHolder.position.set(this.heroX, this.heroY + (onBoard && !isFlying ? 0.16 : 0), 0);
    this.heroHolder.rotation.z = this.bankAngle;
    this.heroRig.root.rotation.y = onBoard && !isFlying ? Math.PI + 0.55 : Math.PI;

    if (isFlying) {
      this.heroRig.root.position.y = Math.sin(this.elapsed * 8) * 0.06;
      this.heroRig.torso.rotation.x = 0.52;
      this.heroRig.leftLegPivot.rotation.x = -0.35;
      this.heroRig.rightLegPivot.rotation.x = -0.22;
      this.heroRig.leftArmPivot.rotation.x = -0.55;
      this.heroRig.rightArmPivot.rotation.x = -0.55;
      this.heroRig.leftArmPivot.rotation.z = 0.28;
      this.heroRig.rightArmPivot.rotation.z = -0.28;
    } else if (this.slidePose > 0.04) {
      this.heroRig.root.position.y = -0.42 * this.slidePose;
      this.heroRig.torso.rotation.x = -0.9 * this.slidePose;
      this.heroRig.leftLegPivot.rotation.x = -1.22 * this.slidePose;
      this.heroRig.rightLegPivot.rotation.x = 1.3 * this.slidePose;
      this.heroRig.leftArmPivot.rotation.z = 0.8 * this.slidePose;
      this.heroRig.rightArmPivot.rotation.z = -0.8 * this.slidePose;
      this.skidFxTimer += dt;
      if (this.skidFxTimer > 0.06) {
        this.skidFxTimer = 0;
        this.fx.spawnBurst(this.heroX, this.heroY + 0.08, 0.3, 1, 2.2, 0xfef08a);
      }
    } else {
      const stride = this.heroY <= this.groundY + 0.1 && !onBoard ? Math.sin(this.elapsed * 16) * 0.65 : 0.25;
      this.heroRig.root.position.y = Math.abs(Math.sin(this.elapsed * 14)) * (this.heroY <= this.groundY + 0.1 && !onBoard ? 0.07 : 0);
      this.heroRig.torso.rotation.x = onBoard ? 0.12 : 0.18;
      this.heroRig.leftLegPivot.rotation.x = stride;
      this.heroRig.rightLegPivot.rotation.x = -stride;
      this.heroRig.leftArmPivot.rotation.x = -stride * 0.8;
      this.heroRig.rightArmPivot.rotation.x = stride * 0.8;
      this.heroRig.leftArmPivot.rotation.z = 0;
      this.heroRig.rightArmPivot.rotation.z = 0;
    }
    // Jetpack safe landing zone & high-altitude sky-coin cleanup
    const isNowJetpacking = this.jetpackTimer > 0;
    if (this.wasJetpacking && !isNowJetpacking) {
      this.invulnTimer = Math.max(this.invulnTimer, 1.6);
      for (let i = 0; i < this.obstaclePool.length; i++) {
        const o = this.obstaclePool[i];
        if (o.active && o.z > -50 && o.z < 8) {
          o.active = false;
          o.mesh.visible = false;
        }
      }
      for (let i = 0; i < this.coinPool.length; i++) {
        const c = this.coinPool[i];
        if (c.active && c.y > 4.5) {
          c.active = false;
          c.mesh.visible = false;
        }
      }
    }
    this.wasJetpacking = isNowJetpacking;

    // Never hide hero during invulnerability — rapid 14Hz emissive flash + golden recovery ring!
    this.heroRig.root.visible = true;
    if (this.invulnTimer > 0) {
      const pulse = Math.sin(this.elapsed * Math.PI * 28) > 0;
      this.heroRig.tunicMat.emissive.setHex(pulse ? 0xffffff : 0xff6b6b);
      this.heroRig.tunicMat.emissiveIntensity = pulse ? 0.65 : 0.3;
      this.recoveryRing.visible = true;
      this.recoveryRing.scale.setScalar(0.95 + Math.sin(this.elapsed * 12) * 0.1);
    } else {
      this.heroRig.tunicMat.emissive.setHex(0x000000);
      this.heroRig.tunicMat.emissiveIntensity = 0;
      this.recoveryRing.visible = false;
    }

    // Update coins (+ Sun-Magnet pull across all lanes & rooftops!)
    for (let i = 0; i < this.coinPool.length; i++) {
      const c = this.coinPool[i];
      if (!c.active) continue;
      c.z += dz;
      if (this.magnetTimer > 0 && c.z > -16 && c.z < 3) {
        c.x += (this.heroX - c.x) * Math.min(1, dt * 14);
        c.y += (this.heroY + 0.9 - c.y) * Math.min(1, dt * 14);
      }
      c.mesh.position.set(c.x, c.y, c.z);
      c.mesh.rotation.y = this.elapsed * 4.0;
      if (c.z > 8) { c.active = false; c.mesh.visible = false; continue; }
      const dx = this.heroX - c.x;
      const dy = this.heroY + 0.9 - c.y;
      if (Math.abs(c.z) < 1.35 && dx * dx + dy * dy < 1.75 * 1.75) {
        c.active = false;
        c.mesh.visible = false;
        this.coins += 1;
        this.combo += 1;
        this.fx.spawnBurst(c.x, c.y, c.z, 3, 2.8, 0xfde047);
        this.audio.playSunbitChime(this.combo);
      }
    }

    // Update power-ups
    const perks = useGameStore.getState().personalProfile?.arcadePerks ?? {
      skyBoards: 0,
      selectedBoardSkin: 'sunbeam' as const,
      ownedBoardSkins: ['sunbeam' as const],
      upgrades: { magnet: 1, jetpack: 1, boots: 1, multiplier: 1 },
    };
    for (let i = 0; i < this.powerupPool.length; i++) {
      const p = this.powerupPool[i];
      if (!p.active) continue;
      p.z += dz;
      p.mesh.position.set(LANE_POSITIONS[p.lane], 1.15 + Math.sin(this.elapsed * 4) * 0.18, p.z);
      p.mesh.rotation.y = this.elapsed * 2.6;
      if (p.z > 8) { p.active = false; p.mesh.visible = false; continue; }
      if (Math.abs(p.z) < 1.35 && Math.abs(this.heroX - LANE_POSITIONS[p.lane]) < 1.25 && Math.abs(this.heroY - 0.5) < 2.2) {
        p.active = false;
        p.mesh.visible = false;
        const dur = getUpgradeDuration(p.kind, perks);
        if (p.kind === 'magnet') this.magnetTimer = dur;
        else if (p.kind === 'jetpack') this.jetpackTimer = dur;
        else if (p.kind === 'boots') this.bootsTimer = dur;
        else this.multTimer = dur;
        this.audio.playSunbitChime(6);
        this.showCallout(p.kind.toUpperCase() + '!', 'teal');
      }
    }

    // Mini-mission live check
    if (!this.missionDone) {
      const prog = this.getMissionProgress();
      if (prog >= this.mission.target) {
        this.missionDone = true;
        this.showCallout(`MISSION! +${this.mission.reward}`, 'gold');
        this.audio.playSunbitChime(6);
      }
    }

    this.fx.update(dt);
    this.frameChaseCamera(dt);

    // Co-op sync
    this.coop.sendLocalMove(nowMs, this.lane, this.heroY, this.distance, this.heroY > this.groundY + 0.15, isSliding, this.invulnTimer > 0, false, this.coins);
    for (const [slot, r] of this.coop.remotes) {
      const entry = this.remoteRigs.get(slot);
      if (!entry) continue;
      entry.holder.position.set(LANE_POSITIONS[r.lane] ?? 0, r.y, -(r.distance - this.distance));
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      const { rank, total } = this.coop.getRank(this.distance);
      const speedFactor = Math.min(1, Math.max(0, (this.speed - 13.5) / 18));
      this.onHudUpdate({
        mode: this.mode,
        distance: Math.round(this.distance),
        score: this.score,
        coins: this.coins,
        hearts: this.hearts,
        maxHearts: 3,
        timeLeft: Math.ceil(this.timeLeft),
        rank,
        totalPlayers: total,
        combo: this.combo,
        speed: Math.round(this.speed),
        speedFactor,
        multiplier: mult,
        skyBoardsLeft: useGameStore.getState().personalProfile?.arcadePerks?.skyBoards ?? 0,
        boardTimer: this.boardTimer,
        magnetTimer: this.magnetTimer,
        jetpackTimer: this.jetpackTimer,
        bootsTimer: this.bootsTimer,
        multTimer: this.multTimer,
        callout: this.callout,
        missionLabel: this.mission.label,
        missionProgress: Math.min(this.mission.target, this.getMissionProgress()),
        missionTarget: this.mission.target,
        missionDone: this.missionDone,
      });
    }
  }

  private getMissionProgress(): number {
    switch (this.mission.metric) {
      case 'coins': return this.coins;
      case 'boards': return this.boardsUsed;
      case 'roofs': return this.roofsVisited;
      case 'closeCalls': return this.closeCalls;
      case 'distance': return Math.round(this.distance);
    }
  }

  private onImpact(hitObs: PooledObstacle): void {
    if (this.invulnTimer > 0) return;
    if (this.boardTimer > 0) {
      // Sky-Board Crash Shield Blast! Zero damage, clears nearby obstacles!
      this.boardTimer = 0;
      this.invulnTimer = 1.6;
      this.hitstopTimer = 0.12;
      this.shakeTimer = 0.35;
      this.fx.spawnShockwave(this.heroX, this.heroY, 0);
      this.fx.spawnBurst(this.heroX, this.heroY + 0.9, 0, 14, 6.0, 0x22d3ee);
      for (let i = 0; i < this.obstaclePool.length; i++) {
        const o = this.obstaclePool[i];
        if (o.active && o.z > -18 && o.z < 6) {
          o.active = false;
          o.mesh.visible = false;
        }
      }
      this.showCallout('SKY-BOARD BLAST!', 'teal');
      this.audio.playWhoosh(true);
      return;
    }
    hitObs.hit = true;
    this.audio.playBonk();
    this.combo = 0;
    this.hitstopTimer = 0.06;
    this.shakeTimer = 0.32;
    this.invulnTimer = 1.25;
    if (this.mode === 'coop') {
      this.coins = Math.max(0, this.coins - 3);
      return;
    }
    this.hearts -= 1;
    if (this.hearts <= 0) this.finishRun();
  }

  private finishRun(): void {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.rafId);

    const store = useGameStore.getState();
    const { rank, total } = this.coop.getRank(this.distance);
    const coinsEarned = Math.floor(this.coins);
    const bonusSunbits = Math.floor(
      this.mode === 'coop'
        ? rank === 1 ? 50 : rank === 2 ? 35 : 25
        : Math.max(5, Math.floor(this.distance / 35)),
    );
    const missionBonus = Math.floor(this.missionDone ? this.mission.reward : 0);
    const totalSunbits = coinsEarned + bonusSunbits + missionBonus;
    store.addSunbits(totalSunbits);

    this.coop.sendFinish(this.score, coinsEarned, Math.round(this.distance));

    const placements: SkyRailFinishSummary['placements'] = [
      { name: store.heroAppearance.displayName, score: this.score, coins: coinsEarned, isLocal: true },
    ];
    for (const r of this.coop.remotes.values()) {
      placements.push({ name: r.displayName, score: r.finishScore || Math.round(r.distance) + r.coins * 10, coins: r.coins, isLocal: false });
    }
    placements.sort((a, b) => b.score - a.score);

    const medal: SkyRailFinishSummary['medal'] =
      this.score >= 1200 ? 'gold' : this.score >= 500 ? 'silver' : 'bronze';

    this.onFinish({
      mode: this.mode,
      distance: Math.round(this.distance),
      score: this.score,
      coins: coinsEarned,
      bonusSunbits,
      missionBonus,
      totalSunbits,
      rank,
      totalPlayers: total,
      medal,
      placements,
    });
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.lastTs = performance.now();
    }
  }

  public stop(): void {
    this.running = false;
    this.paused = false;
    cancelAnimationFrame(this.rafId);
  }

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(200, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public dispose(): void {
    this.disposed = true;
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.input.dispose();
    this.jetpackRig.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
