import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type HoodStyle = 'pointed' | 'crown' | 'cowl';
export type TouchControlMode = 'auto' | 'always' | 'desktop';

export interface HeroProfile {
  id: 'local-hero';
  name: string;
  cloakColor: string;
  tunicColor: string;
  glowColor: string;
  hoodStyle: HoodStyle;
  audioMuted: boolean;
  audioVolume?: number;
  touchMode: TouchControlMode;
  highQuality: boolean;
  createdAt: number;
}

export interface TimelineEntry {
  timestamp: number;
  region: string;
  level: string;
  summary: string;
}

export interface JourneyRecord {
  id: string;
  name: string;
  hostName: string;
  partyMembers: string[];
  currentRegion: string;
  unlockedRegions: string[];
  completedLevels: string[];
  acquiredSkills: string[];
  shardsTotal: number;
  botsCalmedTotal: number;
  animalsFreedTotal: number;
  hasSeenIntro: boolean;
  timeline: TimelineEntry[];
  createdAt: number;
  updatedAt: number;
}

interface GameDB extends DBSchema {
  profile: {
    key: string;
    value: HeroProfile;
  };
  journeys: {
    key: string;
    value: JourneyRecord;
    indexes: { 'by-updated': number };
  };
}

let dbPromise: Promise<IDBPDatabase<GameDB>> | null = null;

function getDb(): Promise<IDBPDatabase<GameDB>> {
  if (!dbPromise) {
    dbPromise = openDB<GameDB>('oddbit-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('profile')) {
          db.createObjectStore('profile', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('journeys')) {
          const store = db.createObjectStore('journeys', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
      },
    });
  }
  return dbPromise;
}

export async function loadProfile(): Promise<HeroProfile | null> {
  const db = await getDb();
  return (await db.get('profile', 'local-hero')) ?? null;
}

export async function saveProfile(profile: HeroProfile): Promise<void> {
  const db = await getDb();
  await db.put('profile', profile);
}

export async function loadAllJourneys(): Promise<JourneyRecord[]> {
  const db = await getDb();
  const list = await db.getAllFromIndex('journeys', 'by-updated');
  return list.reverse();
}

export async function saveJourney(journey: JourneyRecord): Promise<void> {
  const db = await getDb();
  await db.put('journeys', journey);
}

export async function deleteJourney(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('journeys', id);
}

export async function clearAllData(): Promise<void> {
  const db = await getDb();
  await db.clear('profile');
  await db.clear('journeys');
}
