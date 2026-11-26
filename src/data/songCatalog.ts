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
    id: 'black-cat',
    title: 'Black Cat',
    artist: 'Janet Jackson',
    presetId: 'playful-chase',
  },
  {
    id: 'bad-to-the-bone',
    title: 'Bad to the Bone',
    artist: 'George Thorogood',
    presetId: 'sunny-walk',
  },
  {
    id: 'fireball',
    title: 'Fireball',
    artist: 'Pitbull',
    presetId: 'playful-chase',
  },
  {
    id: 'dueling-banjos',
    title: 'Dueling Banjos',
    artist: 'Eric Weissberg',
    presetId: 'playful-chase',
  },
  {
    id: 'born-to-be-wild',
    title: 'Born to Be Wild',
    artist: 'Steppenwolf',
    presetId: 'sunny-walk',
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
