export type DjEffect = "none" | "echo" | "filter" | "radio";
export type DjTransition = "cut" | "crossfade" | "fade" | "echo";

export const DJ_TRANSITIONS: { id: DjTransition; label: string }[] = [
  { id: "cut", label: "Corte en seco" },
  { id: "crossfade", label: "Fundido cruzado" },
  { id: "fade", label: "Fundido de salida" },
  { id: "echo", label: "Salida con eco" },
];

export function isDjTransition(value: string): value is DjTransition {
  return DJ_TRANSITIONS.some((item) => item.id === value);
}

export type DjTrack = {
  versionId: string;
  title: string;
  versionName: string;
  artist: string;
  cueStart: number;
  cueEnd: number | null;
  effect: DjEffect;
};

type Voice = {
  source: AudioBufferSourceNode;
  gain: GainNode;
  tap: AudioNode;
  startedAt: number;
  cueStart: number;
  endAt: number;
  index: number;
};

export class DjPlayback {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private voices: Voice[] = [];
  private tracks: DjTrack[] = [];
  private crossfade = 0;
  private transition: DjTransition = "cut";
  private index = 0;
  private playing = false;
  private leaving = false;
  private timer: number | null = null;
  private generation = 0;
  private tails: AudioNode[] = [];
  private listeners = new Set<() => void>();

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  snapshot() {
    const track = this.tracks[this.index] ?? null;
    const voice = this.voices.find((item) => item.index === this.index) ?? null;
    let progress = 0;
    let duration = 0;
    if (track && voice && this.ctx) {
      const elapsed = Math.max(0, this.ctx.currentTime - voice.startedAt);
      progress = voice.cueStart + elapsed;
      duration = voice.endAt;
    } else if (track) {
      duration = track.cueEnd ?? track.cueStart;
      progress = this.playing ? track.cueStart : duration;
    }
    return {
      track,
      index: this.index,
      length: this.tracks.length,
      playing: this.playing,
      progress,
      duration,
      transition: this.transition,
    };
  }

  async play(tracks: DjTrack[], crossfade: number, transition: DjTransition = "cut", start = 0) {
    this.stopVoices();
    this.tracks = tracks;
    this.crossfade = Math.max(0, crossfade);
    this.transition = transition;
    this.leaving = false;
    this.index = Math.min(Math.max(0, start), Math.max(0, tracks.length - 1));
    const ctx = this.context();
    if (ctx.state === "suspended") await ctx.resume();
    await this.startIndex(this.index, this.generation);
    this.playing = true;
    this.arm();
    this.emit();
  }

  async toggle() {
    const ctx = this.context();
    if (!this.tracks.length) return;
    if (this.playing) {
      await ctx.suspend();
      this.playing = false;
    } else {
      await ctx.resume();
      this.playing = true;
      this.arm();
    }
    this.emit();
  }

  async next() {
    if (this.index + 1 >= this.tracks.length) return;
    await this.jump(this.index + 1);
  }

  async prev() {
    if (this.index <= 0) return;
    await this.jump(this.index - 1);
  }

  stop() {
    this.generation += 1;
    this.stopVoices();
    this.tracks = [];
    this.playing = false;
    this.clearTimer();
    this.emit();
  }

  private async jump(index: number) {
    this.generation += 1;
    this.stopVoices();
    this.index = index;
    this.leaving = false;
    const ctx = this.context();
    if (ctx.state === "suspended") await ctx.resume();
    await this.startIndex(index, this.generation);
    this.playing = true;
    this.arm();
    this.emit();
  }

  private context() {
    this.ctx ??= new AudioContext();
    return this.ctx;
  }

  private async bufferFor(versionId: string) {
    const cached = this.buffers.get(versionId);
    if (cached) return cached;
    const response = await fetch(`/api/versions/${versionId}/audio`);
    if (!response.ok) throw new Error("No se pudo leer el audio.");
    const bytes = await response.arrayBuffer();
    const buffer = await this.context().decodeAudioData(bytes.slice(0));
    this.buffers.set(versionId, buffer);
    return buffer;
  }

  private async startIndex(index: number, generation: number, fadeIn = 0) {
    const track = this.tracks[index];
    if (!track) return;
    const buffer = await this.bufferFor(track.versionId);
    if (generation !== this.generation) return;
    const ctx = this.context();
    const cueStart = Math.min(Math.max(0, track.cueStart), Math.max(0, buffer.duration - 0.05));
    const cueEnd = track.cueEnd == null ? buffer.duration : Math.min(track.cueEnd, buffer.duration);
    const endAt = Math.max(cueStart + 0.05, cueEnd);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    const tap = this.connectEffect(source, gain, track.effect);
    const now = ctx.currentTime;
    if (fadeIn > 0) {
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(1, now + fadeIn);
    } else {
      gain.gain.setValueAtTime(1, now);
    }
    source.start(now, cueStart);
    source.stop(now + (endAt - cueStart) + 0.02);
    const voice: Voice = { source, gain, tap, startedAt: now, cueStart, endAt, index };
    this.voices.push(voice);
    source.onended = () => {
      this.voices = this.voices.filter((item) => item !== voice);
    };
  }

  private connectEffect(source: AudioBufferSourceNode, gain: GainNode, effect: DjEffect) {
    const ctx = this.context();
    let tap: AudioNode = source;
    if (effect === "echo") {
      const delay = ctx.createDelay(1);
      delay.delayTime.value = 0.28;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.32;
      const wet = ctx.createGain();
      wet.gain.value = 0.28;
      source.connect(gain);
      source.connect(delay);
      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(wet);
      wet.connect(gain);
      tap = source;
    } else if (effect === "filter") {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 820;
      filter.Q.value = 0.7;
      source.connect(filter);
      filter.connect(gain);
      tap = filter;
    } else if (effect === "radio") {
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1500;
      filter.Q.value = 0.8;
      source.connect(filter);
      filter.connect(gain);
      tap = filter;
    } else {
      source.connect(gain);
    }
    gain.connect(ctx.destination);
    return tap;
  }

  private fadeOut(voice: Voice, seconds: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
    voice.gain.gain.linearRampToValueAtTime(0, now + seconds);
  }

  private startEchoTail(voice: Voice, seconds: number) {
    const ctx = this.context();
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.3;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.42;
    const wet = ctx.createGain();
    const now = ctx.currentTime;
    wet.gain.setValueAtTime(0.5, now);
    wet.gain.linearRampToValueAtTime(0.0001, now + seconds + 0.35);
    voice.tap.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(ctx.destination);
    this.tails.push(delay, feedback, wet);
  }

  private arm() {
    this.clearTimer();
    const tick = () => {
      void this.advance();
      this.emit();
      if (this.playing) this.timer = window.setTimeout(tick, 80);
    };
    this.timer = window.setTimeout(tick, 80);
  }

  private async advance() {
    if (!this.playing || !this.ctx) return;
    const voice = this.voices.find((item) => item.index === this.index);
    if (!voice) {
      if (this.index + 1 < this.tracks.length) {
        this.index += 1;
        await this.startIndex(this.index, this.generation);
      } else {
        this.playing = false;
        this.clearTimer();
      }
      return;
    }
    const position = voice.cueStart + (this.ctx.currentTime - voice.startedAt);
    const remaining = voice.endAt - position;
    const clip = voice.endAt - voice.cueStart;
    const played = position - voice.cueStart;
    const fadeWindow = this.transition === "cut" ? 0 : Math.min(Math.max(this.crossfade, 0.4), Math.max(0, clip / 2));
    const nextIndex = this.index + 1;
    const nextAlready = this.voices.some((item) => item.index === nextIndex);
    const hasNext = nextIndex < this.tracks.length;
    if (fadeWindow > 0 && !this.leaving && played >= 0.2 && remaining <= fadeWindow && remaining > 0) {
      const fade = Math.min(fadeWindow, Math.max(0.05, remaining));
      this.leaving = true;
      this.fadeOut(voice, fade);
      if (this.transition === "echo") this.startEchoTail(voice, fade);
      if (hasNext && !nextAlready && (this.transition === "crossfade" || this.transition === "echo")) {
        await this.startIndex(nextIndex, this.generation, fade);
        if (this.voices.some((item) => item.index === nextIndex)) {
          this.index = nextIndex;
          this.leaving = false;
        }
      }
      return;
    }
    if (remaining <= 0.05) {
      if (nextAlready) {
        this.index = nextIndex;
        this.leaving = false;
      } else if (hasNext) {
        this.index = nextIndex;
        this.leaving = false;
        const fadeIn = this.transition === "fade" ? Math.min(Math.max(this.crossfade, 0.4), 2) : 0;
        await this.startIndex(nextIndex, this.generation, fadeIn);
      } else {
        this.playing = false;
        this.clearTimer();
      }
    }
  }

  private stopVoices() {
    for (const voice of this.voices) {
      try {
        voice.source.stop();
      } catch {
        // The source may already have ended.
      }
      voice.source.disconnect();
      voice.gain.disconnect();
    }
    this.voices = [];
    for (const node of this.tails) {
      try {
        node.disconnect();
      } catch {
        // The tail may already be disconnected.
      }
    }
    this.tails = [];
  }

  private clearTimer() {
    if (this.timer != null) window.clearTimeout(this.timer);
    this.timer = null;
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }
}
