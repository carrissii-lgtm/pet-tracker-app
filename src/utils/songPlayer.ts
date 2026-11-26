import { ProfileSong } from '../types/pet';

export interface ItunesSongHit {
  trackId: number;
  trackName: string;
  artistName: string;
  previewUrl: string;
  artworkUrl60?: string;
}

/** Searches the public CORS-enabled iTunes Search API for real song previews. */
export async function searchItunesSongs(query: string): Promise<ItunesSongHit[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=6`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Music search failed (${res.status})`);
  const data = (await res.json()) as { results?: ItunesSongHit[] };
  return (data.results ?? []).filter((r) => Boolean(r.previewUrl));
}

/** Downloads a song preview into a base64 audio/mp4 Data URL so it works 100% offline in IndexedDB. */
export async function fetchAudioAsDataUrl(previewUrl: string): Promise<string> {
  const res = await fetch(previewUrl);
  if (!res.ok) throw new Error(`Audio download failed (${res.status})`);
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:audio/mp4;base64,${btoa(binary)}`;
}

interface MelodyNote {
  freq: number;
  beats: number;
}

interface SynthSong {
  bpm: number;
  wave: OscillatorType;
  notes: MelodyNote[];
}

const SYNTH_SONGS: Record<string, SynthSong> = {
  'sunny-walk': {
    bpm: 120,
    wave: 'triangle',
    notes: [
      { freq: 523.25, beats: 0.5 },
      { freq: 659.25, beats: 0.5 },
      { freq: 783.99, beats: 0.5 },
      { freq: 659.25, beats: 0.5 },
      { freq: 880.0, beats: 0.75 },
      { freq: 783.99, beats: 0.5 },
      { freq: 659.25, beats: 0.5 },
      { freq: 523.25, beats: 1.0 },
    ],
  },
  'gentle-purr': {
    bpm: 92,
    wave: 'sine',
    notes: [
      { freq: 392.0, beats: 0.75 },
      { freq: 493.88, beats: 0.75 },
      { freq: 587.33, beats: 1.0 },
      { freq: 493.88, beats: 0.75 },
      { freq: 440.0, beats: 0.75 },
      { freq: 392.0, beats: 1.5 },
    ],
  },
  'playful-chase': {
    bpm: 145,
    wave: 'triangle',
    notes: [
      { freq: 587.33, beats: 0.5 },
      { freq: 739.99, beats: 0.5 },
      { freq: 880.0, beats: 0.5 },
      { freq: 987.77, beats: 0.5 },
      { freq: 880.0, beats: 0.5 },
      { freq: 739.99, beats: 0.5 },
      { freq: 659.25, beats: 0.5 },
      { freq: 587.33, beats: 1.0 },
    ],
  },
  'calm-lullaby': {
    bpm: 84,
    wave: 'sine',
    notes: [
      { freq: 329.63, beats: 1.0 },
      { freq: 392.0, beats: 1.0 },
      { freq: 440.0, beats: 1.5 },
      { freq: 392.0, beats: 1.0 },
      { freq: 349.23, beats: 1.0 },
      { freq: 329.63, beats: 1.5 },
    ],
  },
};

class ProfileSongPlayer {
  private audioEl: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private endTimer: number | null = null;
  private activeOscs: OscillatorNode[] = [];

  stop(): void {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
      this.audioEl = null;
    }
    if (this.endTimer !== null) {
      window.clearTimeout(this.endTimer);
      this.endTimer = null;
    }
    for (const osc of this.activeOscs) {
      try {
        osc.stop();
      } catch {
        // Ignore already-stopped oscillator
      }
    }
    this.activeOscs = [];
  }

  async play(song: ProfileSong, onEnd?: () => void, onError?: (msg: string) => void): Promise<void> {
    this.stop();

    // Always resolve bundled Carry On Wayward Son audio even if older DB record lacked audioUrl
    const inferredUrl =
      song.catalogId === 'carry-on-wayward-son' || song.title.toLowerCase().includes('wayward')
        ? '/songs/carry-on-wayward-son.m4a'
        : undefined;

    const audioSrc = song.audioDataUrl || song.audioUrl || inferredUrl;
    if (audioSrc) {
      const audio = new Audio(audioSrc);
      this.audioEl = audio;
      audio.onended = () => {
        this.audioEl = null;
        onEnd?.();
      };
      audio.onerror = () => {
        this.audioEl = null;
        onEnd?.();
        onError?.('Could not play audio file.');
      };
      try {
        await audio.play();
      } catch (err) {
        this.audioEl = null;
        onEnd?.();
        onError?.(err instanceof Error ? err.message : 'Playback blocked by browser.');
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      onEnd?.();
      return;
    }
    if (!this.ctx) this.ctx = new AudioCtx();
    const ctx = this.ctx;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const synth = SYNTH_SONGS[song.presetId] || SYNTH_SONGS['sunny-walk'];
    const secPerBeat = 60 / synth.bpm;
    let cursor = ctx.currentTime + 0.05;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, cursor);
    filter.connect(ctx.destination);

    for (const n of synth.notes) {
      const dur = n.beats * secPerBeat;
      if (n.freq > 0) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = synth.wave;
        osc.frequency.setValueAtTime(n.freq, cursor);
        gain.gain.setValueAtTime(0.001, cursor);
        gain.gain.linearRampToValueAtTime(0.11, cursor + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, cursor + Math.max(0.06, dur - 0.02));
        osc.connect(gain);
        gain.connect(filter);
        osc.start(cursor);
        osc.stop(cursor + dur);
        this.activeOscs.push(osc);
      }
      cursor += dur;
    }

    const totalMs = Math.ceil((cursor - ctx.currentTime) * 1000);
    this.endTimer = window.setTimeout(() => {
      this.activeOscs = [];
      this.endTimer = null;
      onEnd?.();
    }, totalMs);
  }
}

export const songPlayer = new ProfileSongPlayer();
