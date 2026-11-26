import { ProfileSong } from '../types/pet';

const PRESET_NOTES: Record<ProfileSong['presetId'], { freqs: number[]; stepMs: number; wave: OscillatorType }> = {
  'sunny-walk': { freqs: [523.25, 659.25, 783.99, 659.25, 880, 783.99, 659.25, 523.25], stepMs: 240, wave: 'triangle' },
  'gentle-purr': { freqs: [392.0, 493.88, 587.33, 493.88, 440.0, 392.0], stepMs: 360, wave: 'sine' },
  'playful-chase': { freqs: [587.33, 739.99, 880.0, 987.77, 880.0, 739.99, 659.25, 587.33], stepMs: 180, wave: 'square' },
  'calm-lullaby': { freqs: [329.63, 392.0, 440.0, 392.0, 349.23, 329.63], stepMs: 420, wave: 'sine' },
};

class ProfileSongPlayer {
  private audioEl: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private stepIdx = 0;

  stop(): void {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
      this.audioEl = null;
    }
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  play(song: ProfileSong, onEnd?: () => void): void {
    this.stop();

    if (song.mode === 'custom' && song.audioDataUrl) {
      const audio = new Audio(song.audioDataUrl);
      this.audioEl = audio;
      audio.onended = () => {
        this.audioEl = null;
        onEnd?.();
      };
      void audio.play();
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) this.ctx = new AudioCtx();
    const ctx = this.ctx;
    if (ctx.state === 'suspended') void ctx.resume();

    const preset = PRESET_NOTES[song.presetId] ?? PRESET_NOTES['sunny-walk'];
    this.stepIdx = 0;

    const playNote = () => {
      if (this.stepIdx >= preset.freqs.length) {
        this.stop();
        onEnd?.();
        return;
      }
      const freq = preset.freqs[this.stepIdx++];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = preset.wave;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + preset.stepMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + preset.stepMs / 1000);
    };

    playNote();
    this.timer = window.setInterval(playNote, preset.stepMs);
  }
}

export const songPlayer = new ProfileSongPlayer();
