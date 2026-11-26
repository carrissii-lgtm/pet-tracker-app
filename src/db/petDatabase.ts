import { PetProfile, SearchHit } from '../types/pet';
import { SEED_PETS } from '../data/seedPets';

const DB_NAME = 'pawvault_local_db';
const DB_VERSION = 1;
const STORE_PETS = 'pets';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PETS)) {
        db.createObjectStore(STORE_PETS, { keyPath: 'id' });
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
    if (pets.length === 0) {
      await saveAllPets(SEED_PETS);
      return SEED_PETS;
    }
    return pets.sort((a, b) => a.id.localeCompare(b.id));
  } catch {
    // Fallback for restricted environments without IndexedDB
    const raw = localStorage.getItem(DB_NAME);
    if (raw) return JSON.parse(raw) as PetProfile[];
    localStorage.setItem(DB_NAME, JSON.stringify(SEED_PETS));
    return SEED_PETS;
  }
}

export async function savePet(pet: PetProfile): Promise<void> {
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

/** Merges incoming records from Bluetooth/Wi-Fi sync using newest updatedAt per pet. */
export async function mergeSyncedPets(incoming: PetProfile[]): Promise<PetProfile[]> {
  const current = await loadAllPets();
  const byId = new Map<string, PetProfile>(current.map((p) => [p.id, p]));
  for (const remote of incoming) {
    const local = byId.get(remote.id);
    if (!local || new Date(remote.updatedAt).getTime() >= new Date(local.updatedAt).getTime()) {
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

    if ([pet.name, pet.species, pet.breed, pet.microchipId].some((v) => v.toLowerCase().includes(q))) {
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
