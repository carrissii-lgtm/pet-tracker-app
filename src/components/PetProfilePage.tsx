import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Camera,
  Check,
  FileDown,
  MapPin,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  Stethoscope,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  CareReminder,
  DietaryProfile,
  GpsLog,
  MedicalEntry,
  PaperRecord,
  PetProfile,
  ReminderCategory,
  SongRecord,
  SymptomEntry,
} from '../types/pet';
import { exportPetVetPdf } from '../utils/pdfExport';
import {
  ItunesSongHit,
  searchItunesSongs,
  songPlayer,
} from '../utils/songPlayer';
import { loadAllSongs, saveSongRecord } from '../db/petDatabase';

interface PetProfilePageProps {
  pet: PetProfile;
  initialSection?: 'overview' | 'medical' | 'tracking' | 'records';
  onBack: () => void;
  onUpdatePet: (updated: PetProfile) => Promise<void>;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function daysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today.getTime()) / (1000 * 60 * 60 * 24));
}

export const PetProfilePage: React.FC<PetProfilePageProps> = ({
  pet,
  initialSection = 'overview',
  onBack,
  onUpdatePet,
}) => {
  const [tab, setTab] = useState<'overview' | 'medical' | 'tracking' | 'records'>(initialSection);
  const [playingSong, setPlayingSong] = useState(false);
  const [songs, setSongs] = useState<SongRecord[]>([]);
  const [showSongSearch, setShowSongSearch] = useState(false);
  const [songQuery, setSongQuery] = useState('');
  const [songResults, setSongResults] = useState<ItunesSongHit[]>([]);
  const [songBusy, setSongBusy] = useState<string | null>(null);

  // Diet editor state
  const [diet, setDiet] = useState<DietaryProfile>(pet.diet);
  const [dietSaved, setDietSaved] = useState(false);

  // Medical entry form
  const [medTitle, setMedTitle] = useState('');
  const [medClinic, setMedClinic] = useState('');
  const [medDate, setMedDate] = useState(new Date().toISOString().slice(0, 10));
  const [medCategory, setMedCategory] = useState<MedicalEntry['category']>('exam');
  const [medNotes, setMedNotes] = useState('');

  // Care reminder form
  const [careTitle, setCareTitle] = useState('');
  const [careCategory, setCareCategory] = useState<ReminderCategory>('vaccination');
  const [careDue, setCareDue] = useState(new Date().toISOString().slice(0, 10));
  const [careInterval, setCareInterval] = useState(30);

  // Symptom logger with customizable fields
  const [symDate, setSymDate] = useState(new Date().toISOString().slice(0, 10));
  const [symText, setSymText] = useState('');
  const [symSeverity, setSymSeverity] = useState<1 | 2 | 3 | 4 | 5>(2);
  const [symNotes, setSymNotes] = useState('');
  const [customPairs, setCustomPairs] = useState<Array<{ key: string; value: string }>>([
    { key: 'Appetite', value: '' },
  ]);

  // GPS logger
  const [gpsLabel, setGpsLabel] = useState('');
  const [gpsNotes, setGpsNotes] = useState('');
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  // Paper record upload
  const [recTitle, setRecTitle] = useState('');
  const [recCategory, setRecCategory] = useState<PaperRecord['category']>('shot-record');
  const [recNotes, setRecNotes] = useState('');

  useEffect(() => {
    setDiet(pet.diet);
  }, [pet]);

  useEffect(() => {
    void loadAllSongs().then(setSongs);
    return () => songPlayer.stop();
  }, []);

  const togglePlaySong = () => {
    if (playingSong) {
      songPlayer.stop();
      setPlayingSong(false);
    } else {
      setPlayingSong(true);
      setSongBusy(null);
      void songPlayer.play(
        pet.profileSong,
        () => setPlayingSong(false),
        (errMsg) => setSongBusy(errMsg)
      );
    }
  };

  const handleSearchSongs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!songQuery.trim()) return;
    setSongBusy('Searching songs...');
    try {
      const hits = await searchItunesSongs(songQuery);
      setSongResults(hits);
      setSongBusy(hits.length === 0 ? 'No matching songs found.' : null);
    } catch (err) {
      setSongBusy(err instanceof Error ? err.message : 'Song search failed.');
    }
  };

  const handleSaveSearchedSong = async (hit: ItunesSongHit) => {
    setSongBusy(`Adding "${hit.trackName}"...`);
    try {
      // Apple previews are streamed from Apple (needs internet), not downloaded and stored.
      const record: SongRecord = {
        id: `itunes-${hit.trackId}`,
        title: hit.trackName,
        artist: hit.artistName,
        presetId: pet.profileSong.presetId,
        audioUrl: hit.previewUrl,
        createdAt: new Date().toISOString(),
      };
      await saveSongRecord(record);
      setSongs((prev) => [record, ...prev.filter((s) => s.id !== record.id)]);
      await onUpdatePet({
        ...pet,
        profileSong: {
          mode: 'custom',
          catalogId: record.id,
          presetId: pet.profileSong.presetId,
          title: `${hit.trackName} — ${hit.artistName}`,
          audioUrl: hit.previewUrl,
        },
      });
      setShowSongSearch(false);
      setSongResults([]);
      setSongQuery('');
      setSongBusy(null);
    } catch (err) {
      setSongBusy(err instanceof Error ? err.message : 'Could not save song.');
    }
  };

  const handleSongSelect = async (catalogId: string) => {
    const entry = songs.find((s) => s.id === catalogId);
    if (!entry) return;
    await onUpdatePet({
      ...pet,
      profileSong: {
        mode: entry.audioDataUrl || entry.audioUrl ? 'custom' : 'preset',
        catalogId: entry.id,
        presetId: entry.presetId,
        audioUrl: entry.audioUrl,
        audioDataUrl: entry.audioDataUrl,
        title: entry.artist === 'PawVault Synth' ? entry.title : `${entry.title} — ${entry.artist}`,
      },
    });
  };

  const handleSongUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    const cleanTitle = file.name.replace(/\.[^.]+$/, '');
    const record: SongRecord = {
      id: uid('song'),
      title: cleanTitle,
      artist: 'Custom Upload',
      presetId: pet.profileSong.presetId,
      audioDataUrl: dataUrl,
      createdAt: new Date().toISOString(),
    };
    await saveSongRecord(record);
    setSongs((prev) => [record, ...prev]);
    await onUpdatePet({
      ...pet,
      profileSong: {
        mode: 'custom',
        catalogId: record.id,
        presetId: pet.profileSong.presetId,
        title: cleanTitle,
        audioDataUrl: dataUrl,
      },
    });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    await onUpdatePet({ ...pet, avatarUrl: dataUrl });
  };

  const handleSaveDiet = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdatePet({ ...pet, diet });
    setDietSaved(true);
    setTimeout(() => setDietSaved(false), 1800);
  };

  const handleAddMedical = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medTitle.trim()) return;
    const entry: MedicalEntry = {
      id: uid('med'),
      date: medDate,
      title: medTitle.trim(),
      clinic: medClinic.trim() || 'Primary Vet Clinic',
      category: medCategory,
      notes: medNotes.trim(),
    };
    await onUpdatePet({ ...pet, medicalHistory: [entry, ...pet.medicalHistory] });
    setMedTitle('');
    setMedClinic('');
    setMedNotes('');
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!careTitle.trim()) return;
    const item: CareReminder = {
      id: uid('care'),
      title: careTitle.trim(),
      category: careCategory,
      dueDate: careDue,
      intervalDays: Math.max(1, Number(careInterval) || 30),
      completed: false,
    };
    await onUpdatePet({ ...pet, careSchedule: [item, ...pet.careSchedule] });
    setCareTitle('');
  };

  const handleCompleteReminder = async (rem: CareReminder) => {
    const nextDue = new Date();
    nextDue.setDate(nextDue.getDate() + rem.intervalDays);
    const updatedSchedule = pet.careSchedule.map((item) =>
      item.id === rem.id
        ? {
            ...item,
            lastCompletedDate: new Date().toISOString().slice(0, 10),
            dueDate: nextDue.toISOString().slice(0, 10),
            completed: false,
          }
        : item
    );
    await onUpdatePet({ ...pet, careSchedule: updatedSchedule });
  };

  const handleAddSymptom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symText.trim()) return;
    const customFields: Record<string, string> = {};
    for (const pair of customPairs) {
      if (pair.key.trim() && pair.value.trim()) {
        customFields[pair.key.trim()] = pair.value.trim();
      }
    }
    const entry: SymptomEntry = {
      id: uid('sym'),
      date: symDate,
      symptom: symText.trim(),
      severity: symSeverity,
      notes: symNotes.trim(),
      customFields,
    };
    await onUpdatePet({ ...pet, symptoms: [entry, ...pet.symptoms] });
    setSymText('');
    setSymNotes('');
    setCustomPairs([{ key: 'Appetite', value: '' }]);
  };

  const handleLogGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is unavailable in this browser.');
      return;
    }
    setGpsStatus('Acquiring GPS fix...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const log: GpsLog = {
          id: uid('gps'),
          timestamp: new Date().toISOString(),
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: Math.round(pos.coords.accuracy),
          label: gpsLabel.trim() || `${pet.name} Check-In`,
          notes: gpsNotes.trim(),
        };
        await onUpdatePet({ ...pet, gpsLogs: [log, ...pet.gpsLogs] });
        setGpsLabel('');
        setGpsNotes('');
        setGpsStatus(`Saved GPS pin (${log.lat.toFixed(4)}, ${log.lng.toFixed(4)}).`);
      },
      (err) => setGpsStatus(`GPS error: ${err.message}`),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleUploadRecord = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const imageDataUrl = await readFileAsDataUrl(file);
    const record: PaperRecord = {
      id: uid('rec'),
      title: recTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
      category: recCategory,
      uploadedAt: new Date().toISOString(),
      imageDataUrl,
      notes: recNotes.trim(),
    };
    await onUpdatePet({ ...pet, paperRecords: [record, ...pet.paperRecords] });
    setRecTitle('');
    setRecNotes('');
  };

  const handleDeleteRecord = async (id: string) => {
    await onUpdatePet({ ...pet, paperRecords: pet.paperRecords.filter((r) => r.id !== id) });
  };

  return (
    <section className="profile-shell">
      <div className="profile-top-bar">
        <button className="btn btn-secondary" onClick={onBack}>
          <ArrowLeft size={16} /> All 8 Pets
        </button>
        <button className="btn btn-primary" onClick={() => exportPetVetPdf(pet)}>
          <FileDown size={16} /> Export Vet PDF
        </button>
      </div>

      <div className="profile-hero" style={{ borderTopColor: pet.accentColor }}>
        <div className="hero-avatar-wrap">
          <img src={pet.avatarUrl} alt={pet.name} className="hero-avatar" />
          <label className="avatar-upload-pill" title="Change photo icon">
            <Camera size={13} />
            <input type="file" accept="image/*" onChange={handleAvatarUpload} hidden />
          </label>
        </div>

        <div className="hero-meta">
          <h1>
            {pet.name}
            {pet.nickname ? <span className="muted" style={{ fontSize: '0.6em', fontWeight: 500 }}> ({pet.nickname})</span> : null}
          </h1>
          <p className="muted">
            {pet.species} • {pet.breed}
            {pet.coatColor ? ` • ${pet.coatColor}` : ''} • {pet.ageYears} yrs • {pet.weightLbs} lbs
          </p>
          {(pet.vetClinic || pet.housing || pet.grooming) ? (
            <p className="muted" style={{ fontSize: '0.85rem', marginTop: '0.2rem' }}>
              {[
                pet.vetClinic ? `Vet: ${pet.vetClinic}` : null,
                pet.housing ? `Housing: ${pet.housing}` : null,
                pet.grooming ? `Grooming: ${pet.grooming}` : null,
              ]
                .filter(Boolean)
                .join(' • ')}
            </p>
          ) : null}
          {pet.microchipId ? <p className="chip-id">Microchip / ID: {pet.microchipId}</p> : null}
        </div>

        <div className="song-widget">
          <div className="song-row">
            <Music size={16} />
            <span className="song-title">{pet.profileSong.title}</span>
            <button className="btn btn-sm btn-primary" onClick={togglePlaySong}>
              {playingSong ? <Pause size={14} /> : <Play size={14} />}
              {playingSong ? 'Stop' : 'Play'}
            </button>
          </div>
          <div className="song-controls">
            <select
              aria-label="Song library"
              value={pet.profileSong.catalogId ?? pet.profileSong.presetId}
              onChange={(e) => handleSongSelect(e.target.value)}
            >
              {songs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.artist === 'PawVault Synth' || s.artist === 'Custom Upload'
                    ? s.title
                    : `${s.title} — ${s.artist}`}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => setShowSongSearch((v) => !v)}
            >
              <Search size={13} /> Find Song
            </button>
            <label className="btn btn-sm btn-secondary file-label">
              Upload File
              <input type="file" accept="audio/*" onChange={handleSongUpload} hidden />
            </label>
          </div>
          {songBusy && <div className="muted small">{songBusy}</div>}
          {showSongSearch && (
            <div className="song-search-panel">
              <form className="row-inputs" onSubmit={handleSearchSongs}>
                <input
                  placeholder="Type song & artist..."
                  value={songQuery}
                  onChange={(e) => setSongQuery(e.target.value)}
                />
                <button type="submit" className="btn btn-sm btn-primary">
                  Search
                </button>
              </form>
              {songResults.length > 0 && (
                <ul className="song-hit-list">
                  {songResults.map((hit) => (
                    <li key={hit.trackId} className="song-hit-row">
                      {hit.artworkUrl60 && <img src={hit.artworkUrl60} alt="" className="song-art" />}
                      <div className="song-hit-meta">
                        <strong>{hit.trackName}</strong>
                        <span className="muted small">{hit.artistName}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => handleSaveSearchedSong(hit)}
                      >
                        Use
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="subtab-bar" role="tablist">
        <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>
          <Utensils size={15} /> Diet & Overview
        </button>
        <button className={tab === 'medical' ? 'active' : ''} onClick={() => setTab('medical')}>
          <Stethoscope size={15} /> Medical & Care ({pet.careSchedule.length})
        </button>
        <button className={tab === 'tracking' ? 'active' : ''} onClick={() => setTab('tracking')}>
          <MapPin size={15} /> Symptoms & GPS ({pet.symptoms.length + pet.gpsLogs.length})
        </button>
        <button className={tab === 'records' ? 'active' : ''} onClick={() => setTab('records')}>
          <Camera size={15} /> Paper Records ({pet.paperRecords.length})
        </button>
      </div>

      {tab === 'overview' && (
        <form className="card form-card" onSubmit={handleSaveDiet}>
          <h3>Dietary Details</h3>
          <div className="form-grid">
            <label>
              Food Brand / Formula
              <input value={diet.foodBrand} onChange={(e) => setDiet({ ...diet, foodBrand: e.target.value })} />
            </label>
            <label>
              Portion Size
              <input value={diet.portion} onChange={(e) => setDiet({ ...diet, portion: e.target.value })} />
            </label>
            <label>
              Feeding Schedule
              <input value={diet.schedule} onChange={(e) => setDiet({ ...diet, schedule: e.target.value })} />
            </label>
            <label>
              Allergies / Restrictions
              <input value={diet.allergies} onChange={(e) => setDiet({ ...diet, allergies: e.target.value })} />
            </label>
            <label>
              Supplements
              <input value={diet.supplements} onChange={(e) => setDiet({ ...diet, supplements: e.target.value })} />
            </label>
            <label>
              Feeding Notes
              <input value={diet.notes} onChange={(e) => setDiet({ ...diet, notes: e.target.value })} />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              {dietSaved ? <Check size={15} /> : null}
              {dietSaved ? 'Saved Locally' : 'Save Diet Profile'}
            </button>
          </div>
        </form>
      )}

      {tab === 'medical' && (
        <div className="two-col">
          <div className="card">
            <h3>
              <Bell size={16} /> Preventative Care & Reminders
            </h3>
            <form className="inline-form" onSubmit={handleAddReminder}>
              <input
                placeholder="Vaccine or maintenance task..."
                value={careTitle}
                onChange={(e) => setCareTitle(e.target.value)}
                required
              />
              <div className="row-inputs">
                <select value={careCategory} onChange={(e) => setCareCategory(e.target.value as ReminderCategory)}>
                  <option value="vaccination">Vaccination</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="medication">Medication</option>
                </select>
                <input type="date" value={careDue} onChange={(e) => setCareDue(e.target.value)} />
                <input
                  type="number"
                  min={1}
                  value={careInterval}
                  onChange={(e) => setCareInterval(Number(e.target.value))}
                  title="Repeat interval (days)"
                />
                <button type="submit" className="btn btn-primary">
                  <Plus size={15} /> Add
                </button>
              </div>
            </form>

            <ul className="item-list">
              {pet.careSchedule.map((rem) => {
                const days = daysUntil(rem.dueDate);
                const badgeClass = days < 0 ? 'badge-danger' : days <= 7 ? 'badge-warn' : 'badge-ok';
                const badgeText = days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? 'Due today' : `In ${days}d`;
                return (
                  <li key={rem.id} className="list-row">
                    <div>
                      <strong>{rem.title}</strong>
                      <div className="muted small">
                        {rem.category} • Due {rem.dueDate} • Every {rem.intervalDays}d
                      </div>
                    </div>
                    <div className="row-actions">
                      <span className={`badge ${badgeClass}`}>{badgeText}</span>
                      <button
                        className="btn btn-sm btn-secondary"
                        onClick={() => handleCompleteReminder(rem)}
                        title="Mark done & schedule next"
                      >
                        <Check size={14} /> Done
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="card">
            <h3>Medical History</h3>
            <form className="inline-form" onSubmit={handleAddMedical}>
              <input
                placeholder="Visit or procedure title..."
                value={medTitle}
                onChange={(e) => setMedTitle(e.target.value)}
                required
              />
              <div className="row-inputs">
                <input placeholder="Clinic name" value={medClinic} onChange={(e) => setMedClinic(e.target.value)} />
                <input type="date" value={medDate} onChange={(e) => setMedDate(e.target.value)} />
                <select
                  value={medCategory}
                  onChange={(e) => setMedCategory(e.target.value as MedicalEntry['category'])}
                >
                  <option value="exam">Exam</option>
                  <option value="vaccination">Vaccination</option>
                  <option value="lab">Lab</option>
                  <option value="procedure">Procedure</option>
                  <option value="note">Note</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="Vet findings, lot numbers, or notes..."
                value={medNotes}
                onChange={(e) => setMedNotes(e.target.value)}
              />
              <button type="submit" className="btn btn-primary">
                <Plus size={15} /> Log Medical Entry
              </button>
            </form>

            <ul className="item-list">
              {pet.medicalHistory.map((m) => (
                <li key={m.id} className="list-row col">
                  <div className="row-between">
                    <strong>{m.title}</strong>
                    <span className="muted small">{m.date}</span>
                  </div>
                  <div className="muted small">
                    {m.clinic} • {m.category}
                  </div>
                  <p className="small">{m.notes}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'tracking' && (
        <div className="two-col">
          <div className="card">
            <h3>Customizable Symptom Logger</h3>
            <form className="inline-form" onSubmit={handleAddSymptom}>
              <input
                placeholder="Symptom observed..."
                value={symText}
                onChange={(e) => setSymText(e.target.value)}
                required
              />
              <div className="row-inputs">
                <input type="date" value={symDate} onChange={(e) => setSymDate(e.target.value)} />
                <select
                  value={symSeverity}
                  onChange={(e) => setSymSeverity(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                >
                  <option value={1}>Severity 1 (Mild)</option>
                  <option value={2}>Severity 2 (Low)</option>
                  <option value={3}>Severity 3 (Moderate)</option>
                  <option value={4}>Severity 4 (High)</option>
                  <option value={5}>Severity 5 (Urgent)</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="Context or duration..."
                value={symNotes}
                onChange={(e) => setSymNotes(e.target.value)}
              />

              <div className="custom-fields-box">
                <div className="row-between">
                  <span className="small muted">Custom Entry Fields</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => setCustomPairs([...customPairs, { key: '', value: '' }])}
                  >
                    <Plus size={13} /> Field
                  </button>
                </div>
                {customPairs.map((pair, idx) => (
                  <div key={idx} className="row-inputs">
                    <input
                      placeholder="Field name (e.g., Temp)"
                      value={pair.key}
                      onChange={(e) =>
                        setCustomPairs(customPairs.map((p, i) => (i === idx ? { ...p, key: e.target.value } : p)))
                      }
                    />
                    <input
                      placeholder="Value (e.g., 101.4°F)"
                      value={pair.value}
                      onChange={(e) =>
                        setCustomPairs(customPairs.map((p, i) => (i === idx ? { ...p, value: e.target.value } : p)))
                      }
                    />
                  </div>
                ))}
              </div>
              <button type="submit" className="btn btn-primary">
                <Plus size={15} /> Save Symptom Entry
              </button>
            </form>

            <ul className="item-list">
              {pet.symptoms.map((s) => (
                <li key={s.id} className="list-row col">
                  <div className="row-between">
                    <strong>{s.symptom}</strong>
                    <span className={`badge ${s.severity >= 4 ? 'badge-danger' : 'badge-warn'}`}>
                      Severity {s.severity}/5
                    </span>
                  </div>
                  <div className="muted small">{s.date}</div>
                  {s.notes && <p className="small">{s.notes}</p>}
                  {Object.keys(s.customFields).length > 0 && (
                    <div className="tag-row">
                      {Object.entries(s.customFields).map(([k, v]) => (
                        <span key={k} className="tag">
                          {k}: {v}
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="card">
            <h3>GPS Location Logger</h3>
            <div className="inline-form">
              <input
                placeholder="Location label (e.g., Vet Park, Trailhead)..."
                value={gpsLabel}
                onChange={(e) => setGpsLabel(e.target.value)}
              />
              <input
                placeholder="Activity or observation notes..."
                value={gpsNotes}
                onChange={(e) => setGpsNotes(e.target.value)}
              />
              <button type="button" className="btn btn-primary" onClick={handleLogGps}>
                <MapPin size={15} /> Log Current GPS Coordinates
              </button>
              {gpsStatus && <p className="small muted">{gpsStatus}</p>}
            </div>

            <ul className="item-list">
              {pet.gpsLogs.map((g) => (
                <li key={g.id} className="list-row col">
                  <div className="row-between">
                    <strong>{g.label}</strong>
                    <span className="muted small">{g.timestamp.slice(0, 10)}</span>
                  </div>
                  <div className="chip-id">
                    {g.lat.toFixed(5)}, {g.lng.toFixed(5)}
                    {g.accuracyMeters ? ` (±${g.accuracyMeters}m)` : ''}
                  </div>
                  {g.notes && <p className="small">{g.notes}</p>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'records' && (
        <div className="card">
          <h3>Paper Records Backup Vault (Shot Records, Labs & Prescriptions)</h3>
          <div className="inline-form">
            <div className="row-inputs">
              <input
                placeholder="Record title (e.g., 2026 Rabies Certificate)..."
                value={recTitle}
                onChange={(e) => setRecTitle(e.target.value)}
              />
              <select
                value={recCategory}
                onChange={(e) => setRecCategory(e.target.value as PaperRecord['category'])}
              >
                <option value="shot-record">Shot Record</option>
                <option value="lab-result">Lab Result</option>
                <option value="prescription">Prescription</option>
                <option value="other">Other</option>
              </select>
            </div>
            <input
              placeholder="Optional notes..."
              value={recNotes}
              onChange={(e) => setRecNotes(e.target.value)}
            />
            <label className="btn btn-primary file-label">
              <Camera size={15} /> Upload Photo of Paper Record
              <input type="file" accept="image/*" capture="environment" onChange={handleUploadRecord} hidden />
            </label>
          </div>

          <div className="records-grid">
            {pet.paperRecords.length === 0 ? (
              <p className="muted">No paper record photos uploaded yet.</p>
            ) : (
              pet.paperRecords.map((rec) => (
                <div key={rec.id} className="record-card">
                  <img src={rec.imageDataUrl} alt={rec.title} />
                  <div className="record-body">
                    <div className="row-between">
                      <strong>{rec.title}</strong>
                      <button
                        className="icon-btn"
                        onClick={() => handleDeleteRecord(rec.id)}
                        aria-label={`Delete ${rec.title}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="muted small">
                      {rec.category} • {rec.uploadedAt.slice(0, 10)}
                    </div>
                    {rec.notes && <p className="small">{rec.notes}</p>}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  );
};
