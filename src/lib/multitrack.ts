export const MAX_TRACKS = 10;

export type MultiTrack = {
  id: string;
  name: string;
  volume: number;
  bass: number;
  bassHigh: number;
  mid: number;
  midHigh: number;
  treble: number;
  trebleHigh: number;
  muted: boolean;
};

type Voice = {
  id: string;
  buffer: AudioBuffer;
  bass: BiquadFilterNode;
  bassHigh: BiquadFilterNode;
  mid: BiquadFilterNode;
  midHigh: BiquadFilterNode;
  treble: BiquadFilterNode;
  trebleHigh: BiquadFilterNode;
  gain: GainNode;
  source: AudioBufferSourceNode | null;
  volume: number;
  bassDb: number;
  bassHighDb: number;
  midDb: number;
  midHighDb: number;
  trebleDb: number;
  trebleHighDb: number;
  muted: boolean;
};

export function clampTrackVolume(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(1.5, Math.max(0, value));
}

export function clampTrackEq(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(12, Math.max(-12, value));
}

function applyVoiceMix(voice: Voice, ctx: AudioContext) {
  voice.gain.gain.setValueAtTime(voice.muted ? 0 : voice.volume, ctx.currentTime);
  voice.bass.gain.setValueAtTime(voice.bassDb, ctx.currentTime);
  voice.bassHigh.gain.setValueAtTime(voice.bassHighDb, ctx.currentTime);
  voice.mid.gain.setValueAtTime(voice.midDb, ctx.currentTime);
  voice.midHigh.gain.setValueAtTime(voice.midHighDb, ctx.currentTime);
  voice.treble.gain.setValueAtTime(voice.trebleDb, ctx.currentTime);
  voice.trebleHigh.gain.setValueAtTime(voice.trebleHighDb, ctx.currentTime);
}

function peaking(ctx: AudioContext, frequency: number): BiquadFilterNode {
  const filter = ctx.createBiquadFilter();
  filter.type = "peaking";
  filter.frequency.value = frequency;
  filter.Q.value = 1.1;
  return filter;
}

export class MultitrackPlayback {
  private ctx: AudioContext | null = null;
  private voices: Voice[] = [];
  private offset = 0;
  private startedAt = 0;
  private playing = false;
  private duration = 0;
  private frame = 0;
  private listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  snapshot() {
    return { playing: this.playing, progress: this.progress(), duration: this.duration };
  }

  async play(tracks: MultiTrack[]): Promise<void> {
    this.stop();
    if (tracks.length === 0) return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    await ctx.resume();
    const loaded = await Promise.all(
      tracks.map(async (track) => {
        const response = await fetch(`/api/tracks/${track.id}/audio`);
        if (!response.ok) throw new Error("No se pudo leer una pista.");
        const bytes = await response.arrayBuffer();
        const buffer = await ctx.decodeAudioData(bytes.slice(0));
        return { track, buffer };
      }),
    );
    this.duration = Math.max(...loaded.map((item) => item.buffer.duration), 0);
    this.voices = loaded.map(({ track, buffer }) => {
      const bass = ctx.createBiquadFilter();
      bass.type = "lowshelf";
      bass.frequency.value = 80;
      const bassHigh = peaking(ctx, 220);
      const mid = peaking(ctx, 700);
      const midHigh = peaking(ctx, 1800);
      const treble = peaking(ctx, 4000);
      const trebleHigh = ctx.createBiquadFilter();
      trebleHigh.type = "highshelf";
      trebleHigh.frequency.value = 9000;
      const gain = ctx.createGain();
      bass.connect(bassHigh);
      bassHigh.connect(mid);
      mid.connect(midHigh);
      midHigh.connect(treble);
      treble.connect(trebleHigh);
      trebleHigh.connect(gain);
      gain.connect(ctx.destination);
      const voice: Voice = {
        id: track.id,
        buffer,
        bass,
        bassHigh,
        mid,
        midHigh,
        treble,
        trebleHigh,
        gain,
        source: null,
        volume: clampTrackVolume(track.volume),
        bassDb: clampTrackEq(track.bass),
        bassHighDb: clampTrackEq(track.bassHigh),
        midDb: clampTrackEq(track.mid),
        midHighDb: clampTrackEq(track.midHigh),
        trebleDb: clampTrackEq(track.treble),
        trebleHighDb: clampTrackEq(track.trebleHigh),
        muted: track.muted,
      };
      applyVoiceMix(voice, ctx);
      return voice;
    });
    this.offset = 0;
    this.startSources();
  }

  setMix(id: string, mix: Pick<MultiTrack, "volume" | "bass" | "bassHigh" | "mid" | "midHigh" | "treble" | "trebleHigh" | "muted">) {
    const voice = this.voices.find((item) => item.id === id);
    if (!voice || !this.ctx) return;
    voice.volume = clampTrackVolume(mix.volume);
    voice.bassDb = clampTrackEq(mix.bass);
    voice.bassHighDb = clampTrackEq(mix.bassHigh);
    voice.midDb = clampTrackEq(mix.mid);
    voice.midHighDb = clampTrackEq(mix.midHigh);
    voice.trebleDb = clampTrackEq(mix.treble);
    voice.trebleHighDb = clampTrackEq(mix.trebleHigh);
    voice.muted = mix.muted;
    applyVoiceMix(voice, this.ctx);
  }

  async toggle(): Promise<void> {
    if (!this.ctx || this.voices.length === 0) return;
    if (this.playing) {
      this.offset = this.progress();
      this.stopSources();
      this.playing = false;
      this.emit();
      return;
    }
    await this.ctx.resume();
    this.startSources();
  }

  async seek(seconds: number): Promise<void> {
    if (!this.ctx || this.voices.length === 0) return;
    const next = Math.min(this.duration, Math.max(0, seconds));
    const wasPlaying = this.playing;
    this.stopSources();
    this.offset = next;
    this.playing = false;
    if (wasPlaying) {
      await this.ctx.resume();
      this.startSources();
      return;
    }
    this.emit();
  }

  stop() {
    this.stopSources();
    this.playing = false;
    this.offset = 0;
    this.duration = 0;
    this.voices = [];
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.emit();
  }

  private startSources() {
    const ctx = this.ctx;
    if (!ctx) return;
    const when = ctx.currentTime;
    for (const voice of this.voices) {
      const source = ctx.createBufferSource();
      source.buffer = voice.buffer;
      source.connect(voice.bass);
      const startAt = Math.min(this.offset, voice.buffer.duration);
      if (startAt < voice.buffer.duration) source.start(when, startAt);
      voice.source = source;
    }
    this.startedAt = when;
    this.playing = true;
    this.tick();
    this.emit();
  }

  private stopSources() {
    for (const voice of this.voices) {
      try {
        voice.source?.stop();
      } catch {
        // The source may already have ended.
      }
      voice.source = null;
    }
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private progress(): number {
    if (!this.playing || !this.ctx) return this.offset;
    return Math.min(this.duration, this.offset + (this.ctx.currentTime - this.startedAt));
  }

  private tick() {
    if (this.frame) cancelAnimationFrame(this.frame);
    const step = () => {
      if (!this.playing) return;
      if (this.progress() >= this.duration - 0.05) {
        this.offset = this.duration;
        this.stopSources();
        this.playing = false;
        this.emit();
        return;
      }
      this.emit();
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }
}
