import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Bluetooth, Search, WifiOff, Wifi } from 'lucide-react';
import { PetProfile, SearchHit } from './types/pet';
import { loadAllPets, mergeSyncedPets, savePet, searchAllPetData } from './db/petDatabase';
import { broadcastLocalWifiSync, subscribeLocalWifiSync } from './utils/syncEngine';
import { PetProfilePage } from './components/PetProfilePage';
import { SyncModal } from './components/SyncModal';

type ProfileSection = 'overview' | 'medical' | 'tracking' | 'records';

function sectionToTab(section: SearchHit['section']): ProfileSection {
  if (section === 'Medical' || section === 'Care') return 'medical';
  if (section === 'GPS' || section === 'Symptom') return 'tracking';
  if (section === 'Paper Record') return 'records';
  return 'overview';
}

export const App: React.FC = () => {
  const [pets, setPets] = useState<PetProfile[]>([]);
  const [selectedPetId, setSelectedPetId] = useState<string | null>(null);
  const [initialSection, setInitialSection] = useState<ProfileSection>('overview');
  const [query, setQuery] = useState('');
  const [showSync, setShowSync] = useState(false);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    void loadAllPets().then(setPets);
    const unsub = subscribeLocalWifiSync((incoming) => {
      mergeSyncedPets(incoming).then(setPets).catch(() => {
        // Ignore malformed messages from other tabs
      });
    });
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const selectedPet = useMemo(
    () => pets.find((p) => p.id === selectedPetId) ?? null,
    [pets, selectedPetId]
  );

  const searchHits = useMemo(() => searchAllPetData(pets, query), [pets, query]);

  const upcomingReminders = useMemo(() => {
    const items: Array<{ pet: PetProfile; title: string; dueDate: string; category: string }> = [];
    for (const pet of pets) {
      for (const r of pet.careSchedule) {
        if (!r.completed) {
          items.push({ pet, title: r.title, dueDate: r.dueDate, category: r.category });
        }
      }
    }
    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 6);
  }, [pets]);

  const handleUpdatePet = async (updated: PetProfile) => {
    const saved = await savePet(updated);
    const next = pets.map((p) => (p.id === saved.id ? saved : p));
    setPets(next);
    broadcastLocalWifiSync(next);
  };

  const handleMergeIncoming = async (incoming: PetProfile[]) => {
    const merged = await mergeSyncedPets(incoming);
    setPets(merged);
    broadcastLocalWifiSync(merged);
  };

  const openPet = (petId: string, section: ProfileSection = 'overview') => {
    setInitialSection(section);
    setSelectedPetId(petId);
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand" onClick={() => setSelectedPetId(null)} role="button" tabIndex={0}>
          <span className="brand-mark">🐾</span>
          <div>
            <strong>PawVault</strong>
            <span className="brand-sub">8-Pet Offline Health Hub</span>
          </div>
        </div>

        <div className="search-wrap">
          <Search size={16} className="search-icon" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pets, vaccines, symptoms, allergies, GPS, records..."
            aria-label="Global search across all pet records"
          />
        </div>

        <div className="top-actions">
          <span className={`net-pill ${isOnline ? 'online' : 'offline'}`}>
            {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
            {isOnline ? 'Online' : 'Offline Ready'}
          </span>
          <button className="btn btn-secondary" onClick={() => setShowSync(true)}>
            <Bluetooth size={15} /> Sync
          </button>
        </div>
      </header>

      <main className="main-content">
        {query.trim() && (
          <section className="card search-results">
            <div className="row-between">
              <h3>Search Results ({searchHits.length})</h3>
              <button className="btn btn-sm btn-secondary" onClick={() => setQuery('')}>
                Clear
              </button>
            </div>
            {searchHits.length === 0 ? (
              <p className="muted">No matching records across your 8 pets.</p>
            ) : (
              <ul className="item-list">
                {searchHits.map((hit, i) => (
                  <li
                    key={`${hit.petId}-${hit.section}-${i}`}
                    className="list-row clickable"
                    onClick={() => {
                      openPet(hit.petId, sectionToTab(hit.section));
                      setQuery('');
                    }}
                  >
                    <div className="hit-left">
                      <img src={hit.petAvatar} alt={hit.petName} className="hit-avatar" />
                      <div>
                        <strong>{hit.title}</strong>
                        <div className="muted small">
                          {hit.petName} • {hit.section}
                          {hit.date ? ` • ${hit.date}` : ''} — {hit.snippet}
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {selectedPet ? (
          <PetProfilePage
            pet={selectedPet}
            initialSection={initialSection}
            onBack={() => setSelectedPetId(null)}
            onUpdatePet={handleUpdatePet}
          />
        ) : (
          <>
            <section className="dashboard-header">
              <div>
                <h1>Your 8 Pets</h1>
                <p className="muted">
                  Select a pet to view medical history, preventative care, diet, GPS & symptom logs, paper records, and vet PDF export.
                </p>
              </div>
            </section>

            <section className="pet-grid" aria-label="Pet dashboard grid">
              {pets.map((pet) => {
                const nextCare = pet.careSchedule
                  .filter((c) => !c.completed)
                  .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
                return (
                  <button
                    key={pet.id}
                    className="pet-card"
                    style={{ borderTopColor: pet.accentColor }}
                    onClick={() => openPet(pet.id, 'overview')}
                  >
                    <img src={pet.avatarUrl} alt={pet.name} className="pet-avatar" />
                    <div className="pet-card-name">{pet.name}</div>
                    <div className="pet-card-meta">
                      {pet.species} • {pet.breed}
                    </div>
                    {nextCare && (
                      <div className="pet-card-pill">
                        <Bell size={12} /> {nextCare.title} ({nextCare.dueDate})
                      </div>
                    )}
                    {pet.id === 'pet-8' && pet.diet.notes && (
                      <div className="pet-card-note">{pet.diet.notes}</div>
                    )}
                  </button>
                );
              })}
            </section>

            <section className="card reminders-panel">
              <h3>
                <Bell size={16} /> Upcoming Preventative Care & Vaccination Reminders
              </h3>
              <div className="reminders-strip">
                {upcomingReminders.map((item, idx) => (
                  <button
                    key={`${item.pet.id}-${idx}`}
                    className="reminder-chip"
                    onClick={() => openPet(item.pet.id, 'medical')}
                  >
                    <img src={item.pet.avatarUrl} alt={item.pet.name} className="hit-avatar" />
                    <div>
                      <strong>{item.pet.name}: {item.title}</strong>
                      <div className="muted small">
                        {item.category} • Due {item.dueDate}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      {showSync && (
        <SyncModal
          pets={pets}
          onMergeIncoming={handleMergeIncoming}
          onClose={() => setShowSync(false)}
        />
      )}
    </div>
  );
};

export default App;
