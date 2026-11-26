export type ReminderCategory = 'vaccination' | 'maintenance' | 'medication';

export interface MedicalEntry {
  id: string;
  date: string;
  title: string;
  clinic: string;
  category: 'exam' | 'procedure' | 'lab' | 'vaccination' | 'note';
  notes: string;
}

export interface CareReminder {
  id: string;
  title: string;
  category: ReminderCategory;
  dueDate: string;
  intervalDays: number;
  completed: boolean;
  lastCompletedDate?: string;
}

export interface DietaryProfile {
  foodBrand: string;
  portion: string;
  schedule: string;
  allergies: string;
  supplements: string;
  notes: string;
}

export interface GpsLog {
  id: string;
  timestamp: string;
  lat: number;
  lng: number;
  accuracyMeters?: number;
  label: string;
  notes: string;
}

export interface SymptomEntry {
  id: string;
  date: string;
  symptom: string;
  severity: 1 | 2 | 3 | 4 | 5;
  notes: string;
  customFields: Record<string, string>;
}

export interface PaperRecord {
  id: string;
  title: string;
  category: 'shot-record' | 'lab-result' | 'prescription' | 'other';
  uploadedAt: string;
  imageDataUrl: string;
  notes: string;
}

export interface ProfileSong {
  mode: 'preset' | 'custom';
  title: string;
  presetId: 'sunny-walk' | 'gentle-purr' | 'playful-chase' | 'calm-lullaby';
  catalogId?: string;
  audioUrl?: string;
  audioDataUrl?: string;
}

export interface SongRecord {
  id: string;
  title: string;
  artist: string;
  presetId: ProfileSong['presetId'];
  audioUrl?: string;
  audioDataUrl?: string;
  createdAt: string;
}

export interface PetProfile {
  id: string;
  name: string;
  nickname?: string;
  species: string;
  breed: string;
  coatColor?: string;
  ageYears: number;
  weightLbs: number;
  housing?: string;
  grooming?: string;
  vetClinic?: string;
  microchipId: string;
  avatarUrl: string;
  accentColor: string;
  medicalHistory: MedicalEntry[];
  careSchedule: CareReminder[];
  diet: DietaryProfile;
  gpsLogs: GpsLog[];
  symptoms: SymptomEntry[];
  paperRecords: PaperRecord[];
  profileSong: ProfileSong;
  updatedAt: string;
}

export interface SyncPayload {
  schemaVersion: 1;
  exportedAt: string;
  sourceDevice: string;
  pets: PetProfile[];
}

export interface SearchHit {
  petId: string;
  petName: string;
  petAvatar: string;
  section: 'Profile' | 'Medical' | 'Care' | 'Diet' | 'GPS' | 'Symptom' | 'Paper Record';
  title: string;
  snippet: string;
  date?: string;
}
