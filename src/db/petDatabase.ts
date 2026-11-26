import { PetProfile, SearchHit, SongRecord } from '../types/pet';
import { SEED_PETS } from '../data/seedPets';
import { SONG_CATALOG } from '../data/songCatalog';

const DB_NAME = 'pawvault_local_db';
const DB_VERSION = 2;
const STORE_PETS = 'pets';
const STORE_SONGS = 'songs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PETS)) {
        db.createObjectStore(STORE_PETS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SONGS)) {
        db.createObjectStore(STORE_SONGS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAllPets(): Promise<PetProfile[]> {
  try {
    const db = await openDb();
    const pets = await new Promise<PetProfile[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PETS, 'readonly');
      const store = tx.objectStore(STORE_PETS);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result as PetProfile[]);
      req.onerror = () => reject(req.error);
    });
    if (pets.length === 0 || (needsLegacySeedCheck() && hasPlaceholderRoster(pets))) {
      await saveAllPets(SEED_PETS);
      markSeedChecked();
      return SEED_PETS;
    }
    markSeedChecked();
    return pets.sort((a, b) => a.id.localeCompare(b.id));
  } catch {
    // Fallback for restricted environments without IndexedDB
    const raw = localStorage.getItem(DB_NAME);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        const valid = Array.isArray(parsed) ? parsed.filter(isValidPet) : [];
        if (valid.length > 0) return valid;
      } catch {
        // Corrupt fallback data: fall through to the seed roster
      }
    }
    localStorage.setItem(DB_NAME, JSON.stringify(SEED_PETS));
    return SEED_PETS;
  }
}

const SEED_CHECK_KEY = 'pawvault_seed_checked_v7';

function needsLegacySeedCheck(): boolean {
  try {
    return localStorage.getItem(SEED_CHECK_KEY) !== '1';
  } catch {
    return false;
  }
}

function markSeedChecked(): void {
  try {
    localStorage.setItem(SEED_CHECK_KEY, '1');
  } catch {
    // Storage unavailable: the check simply runs again next time
  }
}

/**
 * One-time upgrade from the original placeholder roster to the real pets.
 * Only matches names and values that existed in the old placeholder data,
 * never values a user could reach by editing, so real records are never reset.
 */
function hasPlaceholderRoster(pets: PetProfile[]): boolean {
  return pets.some(
    (p) =>
      (p.id === 'pet-1' &&
        (p.name === 'Barnaby' ||
          p.name === 'Harley' ||
          p.breed === 'Large Vocal Dog' ||
          !p.vetClinic ||
          p.avatarUrl.startsWith('data:image/svg+xml') ||
          p.microchipId === '985-1120-4481-001')) ||
      (p.id === 'pet-2' && p.avatarUrl.startsWith('data:image/svg+xml')) ||
      (p.id === 'pet-3' && p.avatarUrl.startsWith('data:image/svg+xml')) ||
      (p.id === 'pet-4' && p.avatarUrl.startsWith('data:image/svg+xml')) ||
      (p.id === 'pet-6' && p.name === 'Todd') ||
      (p.id === 'pet-7' && (p.name === 'Wombat' || p.avatarUrl.startsWith('data:image/svg+xml'))) ||
      (p.id === 'pet-8' && p.profileSong?.title === "Rowena's Spellbook")
  );
}

/** Checks that a record from a sync file or another tab has the shape the app needs. */
export function isValidPet(value: unknown): value is PetProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  const isStr = (v: unknown) => typeof v === 'string';
  const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const diet = p.diet as Record<string, unknown> | undefined;
  const song = p.profileSong as Record<string, unknown> | undefined;
  return (
    isStr(p.id) && (p.id as string).length > 0 &&
    isStr(p.name) && isStr(p.species) && isStr(p.breed) && isStr(p.microchipId) &&
    isStr(p.avatarUrl) && isStr(p.accentColor) && isStr(p.updatedAt) &&
    !Number.isNaN(new Date(p.updatedAt as string).getTime()) &&
    isNum(p.ageYears) && isNum(p.weightLbs) &&
    ['medicalHistory', 'careSchedule', 'gpsLogs', 'symptoms', 'paperRecords'].every((k) => Array.isArray(p[k])) &&
    !!diet && ['foodBrand', 'portion', 'schedule', 'allergies', 'supplements', 'notes'].every((k) => isStr(diet[k])) &&
    !!song && isStr(song.title) && isStr(song.presetId)
  );
}

export async function savePet(pet: PetProfile): Promise<PetProfile> {
  const stamped: PetProfile = { ...pet, updatedAt: new Date().toISOString() };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PETS, 'readwrite');
      tx.objectStore(STORE_PETS).put(stamped);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const all = await loadAllPets();
    const next = all.map((p) => (p.id === stamped.id ? stamped : p));
    localStorage.setItem(DB_NAME, JSON.stringify(next));
  }
  return stamped;
}

export async function saveAllPets(pets: PetProfile[]): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PETS, 'readwrite');
      const store = tx.objectStore(STORE_PETS);
      for (const pet of pets) {
        store.put(pet);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.setItem(DB_NAME, JSON.stringify(pets));
  }
}

export async function loadAllSongs(): Promise<SongRecord[]> {
  const seedRecords: SongRecord[] = SONG_CATALOG.map((s) => ({
    ...s,
    createdAt: new Date().toISOString(),
  }));
  try {
    const db = await openDb();
    const songs = await new Promise<SongRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SONGS, 'readonly');
      const req = tx.objectStore(STORE_SONGS).getAll();
      req.onsuccess = () => resolve(req.result as SongRecord[]);
      req.onerror = () => reject(req.error);
    });
    const byId = new Map(songs.map((s) => [s.id, s]));
    const toUpsert = seedRecords.filter((s) => {
      const existing = byId.get(s.id);
      return !existing || (s.audioUrl && existing.audioUrl !== s.audioUrl);
    });
    if (toUpsert.length > 0) {
      await Promise.all(toUpsert.map((s) => saveSongRecord(s)));
      for (const s of toUpsert) byId.set(s.id, s);
      return Array.from(byId.values());
    }
    return songs;
  } catch {
    return seedRecords;
  }
}

export async function saveSongRecord(song: SongRecord): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SONGS, 'readwrite');
      tx.objectStore(STORE_SONGS).put(song);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore in environments without IndexedDB
  }
}

/** Merges incoming records from Bluetooth/Wi-Fi sync using newest updatedAt per pet. */
export async function mergeSyncedPets(incoming: unknown[]): Promise<PetProfile[]> {
  const valid = incoming.filter(isValidPet);
  if (valid.length === 0) {
    throw new Error('No valid PawVault pet profiles found in the sync data. Nothing was changed.');
  }
  const current = await loadAllPets();
  const byId = new Map<string, PetProfile>(current.map((p) => [p.id, p]));
  for (const remote of valid) {
    const local = byId.get(remote.id);
    if (!local || new Date(remote.updatedAt).getTime() > new Date(local.updatedAt).getTime()) {
      byId.set(remote.id, remote);
    }
  }
  const merged = Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
  await saveAllPets(merged);
  return merged;
}

/** Full-text search across all 8 pets and every recorded field. */
export function searchAllPetData(pets: PetProfile[], query: string): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: SearchHit[] = [];

  for (const pet of pets) {
    const base = { petId: pet.id, petName: pet.name, petAvatar: pet.avatarUrl };

    if (
      [
        pet.name,
        pet.nickname ?? '',
        pet.species,
        pet.breed,
        pet.coatColor ?? '',
        pet.housing ?? '',
        pet.vetClinic ?? '',
        pet.microchipId,
      ].some((v) => v.toLowerCase().includes(q))
    ) {
      hits.push({
        ...base,
        section: 'Profile',
        title: `${pet.name} (${pet.breed})`,
        snippet: `${pet.species} • ${pet.ageYears} yrs • ${pet.weightLbs} lbs • Chip: ${pet.microchipId}`,
      });
    }

    for (const m of pet.medicalHistory) {
      if (`${m.title} ${m.clinic} ${m.notes} ${m.category} ${m.date}`.toLowerCase().includes(q)) {
        hits.push({ ...base, section: 'Medical', title: m.title, snippet: `${m.clinic} — ${m.notes}`, date: m.date });
      }
    }

    for (const c of pet.careSchedule) {
      if (`${c.title} ${c.category} ${c.dueDate}`.toLowerCase().includes(q)) {
        hits.push({ ...base, section: 'Care', title: c.title, snippet: `${c.category} • Due ${c.dueDate}`, date: c.dueDate });
      }
    }

    const d = pet.diet;
    if (`${d.foodBrand} ${d.allergies} ${d.supplements} ${d.notes}`.toLowerCase().includes(q)) {
      hits.push({ ...base, section: 'Diet', title: d.foodBrand, snippet: `Allergies: ${d.allergies} • ${d.portion}` });
    }

    for (const g of pet.gpsLogs) {
      if (`${g.label} ${g.notes} ${g.lat} ${g.lng}`.toLowerCase().includes(q)) {
        hits.push({
          ...base,
          section: 'GPS',
          title: g.label,
          snippet: `${g.lat.toFixed(4)}, ${g.lng.toFixed(4)} — ${g.notes}`,
          date: g.timestamp.slice(0, 10),
        });
      }
    }

    for (const s of pet.symptoms) {
      const customText = Object.entries(s.customFields).map(([k, v]) => `${k}: ${v}`).join(', ');
      if (`${s.symptom} ${s.notes} ${customText} ${s.date}`.toLowerCase().includes(q)) {
        hits.push({
          ...base,
          section: 'Symptom',
          title: `${s.symptom} (Severity ${s.severity}/5)`,
          snippet: `${s.notes}${customText ? ` • ${customText}` : ''}`,
          date: s.date,
        });
      }
    }

    for (const r of pet.paperRecords) {
      if (`${r.title} ${r.category} ${r.notes}`.toLowerCase().includes(q)) {
        hits.push({ ...base, section: 'Paper Record', title: r.title, snippet: `${r.category} — ${r.notes}`, date: r.uploadedAt.slice(0, 10) });
      }
    }
  }

  return hits;
}
