import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  DEFAULT_HERO_APPEARANCE,
  HERO_APPEARANCE_STORAGE_KEY,
  type HeroAppearance,
} from '../entities/hero/HeroAppearance';

export type HoodStyle = 'pointed' | 'crown' | 'cowl';
export type TouchControlMode = 'auto' | 'always' | 'desktop';

/** Legacy-compatible visual/audio profile view derived from ProfileRecord. */
export interface HeroProfile {
  id: 'local-hero';
  name: string;
  cloakColor: string;
  tunicColor: string;
  glowColor: string;
  hoodStyle: HoodStyle;
  heroAppearance?: HeroAppearance;
  audioMuted: boolean;
  audioVolume?: number;
  touchMode: TouchControlMode;
  highQuality: boolean;
  createdAt: number;
}

export interface OwnedItems {
  vehicles: string[];
  jetpacks: string[];
  cosmetics: string[];
  emotes: string[];
  homeDecor: string[];
}

export interface EquippedItems {
  vehicleId: string;
  jetpackId: string;
}

export interface PlayerSettings {
  volume: number;
  muted: boolean;
  highQuality: boolean;
  cameraMode: 'third' | 'first';
}

export type BoardSkinId = 'sunbeam' | 'plasma' | 'prism';

export interface ArcadeUpgrades {
  magnet: number;
  jetpack: number;
  boots: number;
  multiplier: number;
}

export interface ArcadePerks {
  skyBoards: number;
  selectedBoardSkin: BoardSkinId;
  ownedBoardSkins: BoardSkinId[];
  upgrades: ArcadeUpgrades;
}

export interface ProfileRecord {
  playerId: string;
  heroAppearance: HeroAppearance;
  sunbits: number;
  ownedItems: OwnedItems;
  equipped: EquippedItems;
  settings: PlayerSettings;
  arcadePerks: ArcadePerks;
}

export interface CrewMemberRecord {
  playerId: string;
  displayName: string;
  lastSeen: number;
}

export interface ArcadeScoreEntry {
  score: number;
  holder: string;
  date: number;
}

export interface JourneyWorldState {
  currentPlanetId: string;
  unlockedPlanets: string[];
  badges: string[];
  souvenirs: string[];
  timeOfDay: number;
  arcadeHighScores: Record<string, ArcadeScoreEntry[]>;
}

export interface JourneyRecord {
  id: string;
  name: string;
  hostPlayerId: string;
  hostDisplayName: string;
  mode: 'solo' | 'crew';
  privateOffline: boolean;
  crewMembers: CrewMemberRecord[];
  createdAt: number;
  lastPlayedAt: number;
  worldState: JourneyWorldState;
}

export interface CreateJourneyInput {
  name: string;
  hostPlayerId: string;
  hostDisplayName: string;
  mode: 'solo' | 'crew';
  privateOffline?: boolean;
}

export interface ProfilePatch {
  heroAppearance?: HeroAppearance;
  sunbits?: number;
  ownedItems?: Partial<OwnedItems>;
  equipped?: Partial<EquippedItems>;
  settings?: Partial<PlayerSettings>;
  arcadePerks?: Partial<ArcadePerks>;
}

interface OddbitDBSchema extends DBSchema {
  profile: {
    key: 'me';
    value: ProfileRecord;
  };
  journeys: {
    key: string;
    value: JourneyRecord;
    indexes: { 'by-last-played': number };
  };
}

const DB_NAME = 'oddbit-db';
const DB_VERSION = 1;
const PROFILE_KEY = 'me' as const;
const ALPHANUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const URL_SAFE = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';

let dbPromise: Promise<IDBPDatabase<OddbitDBSchema>> | null = null;

function randomChars(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function generatePlayerId(): string {
  return randomChars(12, ALPHANUM);
}

export function generateJourneyId(): string {
  return randomChars(14, URL_SAFE);
}

export function createDefaultProfile(heroAppearance?: HeroAppearance): ProfileRecord {
  return {
    playerId: generatePlayerId(),
    heroAppearance: heroAppearance ? { ...heroAppearance } : { ...DEFAULT_HERO_APPEARANCE },
    sunbits: 0,
    ownedItems: {
      vehicles: ['sol-scoot-mini'],
      jetpacks: ['standard-jet'],
      cosmetics: [],
      emotes: ['wave', 'cheer', 'spin'],
      homeDecor: [],
    },
    equipped: {
      vehicleId: 'sol-scoot-mini',
      jetpackId: 'standard-jet',
    },
    settings: {
      volume: 0.7,
      muted: false,
      highQuality: true,
      cameraMode: 'third',
    },
    arcadePerks: {
      skyBoards: 2,
      selectedBoardSkin: 'sunbeam',
      ownedBoardSkins: ['sunbeam'],
      upgrades: {
        magnet: 1,
        jetpack: 1,
        boots: 1,
        multiplier: 1,
      },
    },
  };
}

export function createDefaultWorldState(): JourneyWorldState {
  return {
    currentPlanetId: '00_home_planet',
    unlockedPlanets: ['00_home_planet'],
    badges: [],
    souvenirs: [],
    timeOfDay: 10.5,
    arcadeHighScores: {},
  };
}

function readLegacyHeroAppearance(): HeroAppearance | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(HERO_APPEARANCE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<HeroAppearance>;
    const merged: HeroAppearance = {
      ...DEFAULT_HERO_APPEARANCE,
      ...parsed,
      displayName:
        typeof parsed.displayName === 'string' && parsed.displayName.trim()
          ? parsed.displayName.trim().slice(0, 18)
          : DEFAULT_HERO_APPEARANCE.displayName,
    };
    window.localStorage.removeItem(HERO_APPEARANCE_STORAGE_KEY);
    return merged;
  } catch {
    return null;
  }
}

async function openOddbitDB(): Promise<IDBPDatabase<OddbitDBSchema>> {
  const open = () =>
    openDB<OddbitDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('profile')) {
          db.createObjectStore('profile');
        }
        if (!db.objectStoreNames.contains('journeys')) {
          const store = db.createObjectStore('journeys', { keyPath: 'id' });
          store.createIndex('by-last-played', 'lastPlayedAt');
        }
      },
    });

  const db = await open();
  // Safely handle pre-Pass-2 oddbit-db v1 schema that used keyPath on 'profile'.
  let incompatible = false;
  try {
    const tx = db.transaction(['profile', 'journeys'], 'readonly');
    if (tx.objectStore('profile').keyPath !== null) incompatible = true;
    if (!tx.objectStore('journeys').indexNames.contains('by-last-played')) incompatible = true;
    await tx.done;
  } catch {
    incompatible = true;
  }
  if (!incompatible) return db;

  db.close();
  await deleteDB(DB_NAME);
  return open();
}

function getDb(): Promise<IDBPDatabase<OddbitDBSchema>> {
  if (!dbPromise) {
    dbPromise = openOddbitDB();
  }
  return dbPromise;
}

function normalizeProfile(record: ProfileRecord): ProfileRecord {
  const defaults = createDefaultProfile(record.heroAppearance);
  return {
    playerId: record.playerId || defaults.playerId,
    heroAppearance: { ...DEFAULT_HERO_APPEARANCE, ...record.heroAppearance },
    sunbits: typeof record.sunbits === 'number' && Number.isFinite(record.sunbits) ? Math.max(0, record.sunbits) : 0,
    ownedItems: {
      vehicles: record.ownedItems?.vehicles?.length ? [...record.ownedItems.vehicles] : defaults.ownedItems.vehicles,
      jetpacks: record.ownedItems?.jetpacks?.length ? [...record.ownedItems.jetpacks] : defaults.ownedItems.jetpacks,
      cosmetics: record.ownedItems?.cosmetics ? [...record.ownedItems.cosmetics] : [],
      emotes: record.ownedItems?.emotes?.length ? [...record.ownedItems.emotes] : defaults.ownedItems.emotes,
      homeDecor: record.ownedItems?.homeDecor ? [...record.ownedItems.homeDecor] : [],
    },
    equipped: {
      vehicleId: record.equipped?.vehicleId || defaults.equipped.vehicleId,
      jetpackId: record.equipped?.jetpackId || defaults.equipped.jetpackId,
    },
    settings: {
      volume: typeof record.settings?.volume === 'number' ? record.settings.volume : defaults.settings.volume,
      muted: Boolean(record.settings?.muted),
      highQuality: record.settings?.highQuality ?? defaults.settings.highQuality,
      cameraMode: record.settings?.cameraMode === 'first' ? 'first' : 'third',
    },
    arcadePerks: {
      skyBoards:
        typeof record.arcadePerks?.skyBoards === 'number' && Number.isFinite(record.arcadePerks.skyBoards)
          ? Math.max(0, Math.floor(record.arcadePerks.skyBoards))
          : defaults.arcadePerks.skyBoards,
      selectedBoardSkin:
        record.arcadePerks?.selectedBoardSkin === 'plasma' || record.arcadePerks?.selectedBoardSkin === 'prism'
          ? record.arcadePerks.selectedBoardSkin
          : 'sunbeam',
      ownedBoardSkins:
        Array.isArray(record.arcadePerks?.ownedBoardSkins) && record.arcadePerks.ownedBoardSkins.length > 0
          ? [...new Set(record.arcadePerks.ownedBoardSkins)]
          : ['sunbeam'],
      upgrades: {
        magnet: Math.max(1, Math.min(5, Math.floor(record.arcadePerks?.upgrades?.magnet ?? 1))),
        jetpack: Math.max(1, Math.min(5, Math.floor(record.arcadePerks?.upgrades?.jetpack ?? 1))),
        boots: Math.max(1, Math.min(5, Math.floor(record.arcadePerks?.upgrades?.boots ?? 1))),
        multiplier: Math.max(1, Math.min(5, Math.floor(record.arcadePerks?.upgrades?.multiplier ?? 1))),
      },
    },
  };
}

export async function loadOrInitProfile(): Promise<ProfileRecord> {
  const db = await getDb();
  const existing = await db.get('profile', PROFILE_KEY);
  const migratedAppearance = readLegacyHeroAppearance();

  if (existing) {
    const normalized = normalizeProfile(
      migratedAppearance ? { ...existing, heroAppearance: migratedAppearance } : existing,
    );
    if (migratedAppearance) {
      await db.put('profile', normalized, PROFILE_KEY);
    }
    return normalized;
  }

  const created = createDefaultProfile(migratedAppearance ?? undefined);
  await db.put('profile', created, PROFILE_KEY);
  return created;
}

export async function saveProfilePatch(patch: ProfilePatch): Promise<ProfileRecord> {
  const db = await getDb();
  const raw = await db.get('profile', PROFILE_KEY);
  const current = normalizeProfile(raw ?? createDefaultProfile());
  const next: ProfileRecord = normalizeProfile({
    ...current,
    heroAppearance: patch.heroAppearance ? { ...patch.heroAppearance } : current.heroAppearance,
    sunbits: patch.sunbits ?? current.sunbits,
    ownedItems: patch.ownedItems ? { ...current.ownedItems, ...patch.ownedItems } : current.ownedItems,
    equipped: patch.equipped ? { ...current.equipped, ...patch.equipped } : current.equipped,
    settings: patch.settings ? { ...current.settings, ...patch.settings } : current.settings,
    arcadePerks: patch.arcadePerks
      ? {
          ...current.arcadePerks,
          ...patch.arcadePerks,
          upgrades: patch.arcadePerks.upgrades
            ? { ...current.arcadePerks.upgrades, ...patch.arcadePerks.upgrades }
            : current.arcadePerks.upgrades,
        }
      : current.arcadePerks,
  });
  await db.put('profile', next, PROFILE_KEY);
  return next;
}

export async function listJourneysSorted(): Promise<JourneyRecord[]> {
  const db = await getDb();
  const list = await db.getAllFromIndex('journeys', 'by-last-played');
  return list.reverse();
}

export async function createJourney(input: CreateJourneyInput): Promise<JourneyRecord> {
  const now = Date.now();
  const journey: JourneyRecord = {
    id: generateJourneyId(),
    name: input.name.trim().slice(0, 32) || (input.mode === 'crew' ? 'Solterra Crew' : 'My Adventure'),
    hostPlayerId: input.hostPlayerId,
    hostDisplayName: input.hostDisplayName.trim().slice(0, 18) || 'Explorer',
    mode: input.mode,
    privateOffline: Boolean(input.privateOffline),
    crewMembers: [
      {
        playerId: input.hostPlayerId,
        displayName: input.hostDisplayName.trim().slice(0, 18) || 'Explorer',
        lastSeen: now,
      },
    ],
    createdAt: now,
    lastPlayedAt: now,
    worldState: createDefaultWorldState(),
  };
  await upsertJourney(journey);
  return journey;
}

export async function upsertJourney(journey: JourneyRecord): Promise<void> {
  const db = await getDb();
  await db.put('journeys', journey);
}

export async function deleteJourney(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('journeys', id);
}

export async function clearAllOddbitData(): Promise<void> {
  const db = await getDb();
  await db.clear('profile');
  await db.clear('journeys');
}
