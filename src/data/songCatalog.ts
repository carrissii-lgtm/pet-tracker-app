import { ProfileSong } from '../types/pet';

export interface SongCatalogEntry {
  id: string;
  title: string;
  artist: string;
  presetId: ProfileSong['presetId'];
  /** Optional path under /songs/ or remote preview URL. */
  audioUrl?: string;
}

export const SONG_CATALOG: SongCatalogEntry[] = [
  {
    id: 'carry-on-wayward-son',
    title: 'Carry On Wayward Son',
    artist: 'Kansas',
    presetId: 'calm-lullaby',
    audioUrl: '/songs/carry-on-wayward-son.m4a',
  },
  {
    id: 'sunny-walk',
    title: 'Sunny Trail Strut',
    artist: 'PawVault Synth',
    presetId: 'sunny-walk',
  },
  {
    id: 'gentle-purr',
    title: 'Velvet Purr Waltz',
    artist: 'PawVault Synth',
    presetId: 'gentle-purr',
  },
  {
    id: 'playful-chase',
    title: 'Playful Chase',
    artist: 'PawVault Synth',
    presetId: 'playful-chase',
  },
  {
    id: 'calm-lullaby',
    title: 'Meadow Lullaby',
    artist: 'PawVault Synth',
    presetId: 'calm-lullaby',
  },
];
