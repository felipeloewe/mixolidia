"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { clampMix, DJ_TRANSITIONS, DjPlayback, type DjMix, type DjTrack, type DjTransition } from "@/lib/dj-playback";
import { MultitrackPlayback, type MultiTrack } from "@/lib/multitrack";
import { spotifyEmbedUrl, youtubeEmbedUrl } from "@/lib/links";

export type Track = {
  versionId: string | null;
  title: string;
  versionName: string;
  artist: string;
  spotifyUrl?: string;
  youtubeUrl?: string;
  mix?: DjMix;
};

type PlayerApi = {
  queue: Track[];
  index: number;
  playing: boolean;
  progress: number;
  duration: number;
  playQueue: (tracks: Track[], start?: number) => void;
  playDj: (tracks: DjTrack[], crossfade: number, transition: DjTransition) => void;
  playMultitrack: (song: { title: string; artist: string; tracks: MultiTrack[] }) => void;
  setDjMix: (index: number, mix: DjMix) => void;
  setTrackMix: (id: string, mix: Pick<MultiTrack, "volume" | "bass" | "bassHigh" | "mid" | "midHigh" | "treble" | "trebleHigh" | "muted">) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
};

const PlayerContext = createContext<PlayerApi | null>(null);

export function usePlayer() {
  const value = useContext(PlayerContext);
  if (!value) throw new Error("Player missing");
  return value;
}

function embedFor(track: Track, source: "spotify" | "youtube") {
  if (source === "spotify" && track.spotifyUrl) return spotifyEmbedUrl(track.spotifyUrl);
  if (source === "youtube" && track.youtubeUrl) return youtubeEmbedUrl(track.youtubeUrl);
  return null;
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mixRef = useRef<{
    ctx: AudioContext;
    bass: BiquadFilterNode;
    mid: BiquadFilterNode;
    treble: BiquadFilterNode;
    volume: GainNode;
  } | null>(null);
  const djRef = useRef<DjPlayback | null>(null);
  const multiRef = useRef<MultitrackPlayback | null>(null);
  const queueRef = useRef<Track[]>([]);
  const indexRef = useRef(0);
  const [queue, setQueue] = useState<Track[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [source, setSource] = useState<"spotify" | "youtube">("spotify");
  const [djMode, setDjMode] = useState(false);
  const [multiMode, setMultiMode] = useState(false);
  const [djTransition, setDjTransition] = useState<DjTransition>("cut");

  const current = queue[index] ?? null;
  const external = Boolean(current && !current.versionId);
  const embed = current && external ? embedFor(current, source) ?? embedFor(current, source === "spotify" ? "youtube" : "spotify") : null;

  useEffect(() => {
    document.body.classList.toggle("player-open", Boolean(current));
    document.body.classList.toggle("player-embed", Boolean(embed));
    return () => {
      document.body.classList.remove("player-open");
      document.body.classList.remove("player-embed");
    };
  }, [current, embed]);

  function load(track: Track, autoplay: boolean) {
    const audio = audioRef.current;
    if (!audio) return;
    if (!track.versionId) {
      audio.pause();
      audio.removeAttribute("src");
      setPlaying(false);
      setProgress(0);
      setDuration(0);
      setSource(track.spotifyUrl ? "spotify" : "youtube");
      return;
    }
    audio.src = `/api/versions/${track.versionId}/audio`;
    applyTrackMix(track);
    if (autoplay) {
      void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  }

  function applyTrackMix(track: Track) {
    const audio = audioRef.current;
    if (!audio || !track.versionId) return;
    if (!mixRef.current) {
      const ctx = new AudioContext();
      const source = ctx.createMediaElementSource(audio);
      const bass = ctx.createBiquadFilter();
      bass.type = "lowshelf";
      bass.frequency.value = 140;
      const mid = ctx.createBiquadFilter();
      mid.type = "peaking";
      mid.frequency.value = 1000;
      mid.Q.value = 0.9;
      const treble = ctx.createBiquadFilter();
      treble.type = "highshelf";
      treble.frequency.value = 4200;
      const volume = ctx.createGain();
      source.connect(bass);
      bass.connect(mid);
      mid.connect(treble);
      treble.connect(volume);
      volume.connect(ctx.destination);
      mixRef.current = { ctx, bass, mid, treble, volume };
    }
    const graph = mixRef.current;
    const mix = clampMix(track.mix);
    void graph.ctx.resume();
    graph.volume.gain.setValueAtTime(mix.volume, graph.ctx.currentTime);
    graph.bass.gain.setValueAtTime(mix.bass, graph.ctx.currentTime);
    graph.mid.gain.setValueAtTime(mix.mid, graph.ctx.currentTime);
    graph.treble.gain.setValueAtTime(mix.treble, graph.ctx.currentTime);
  }

  function syncMulti() {
    const snap = multiRef.current?.snapshot();
    if (!snap) return;
    setPlaying(snap.playing);
    setProgress(snap.progress);
    setDuration(snap.duration);
  }

  function syncDj() {
    const snap = djRef.current?.snapshot();
    if (!snap?.track) return;
    setIndex(snap.index);
    indexRef.current = snap.index;
    setPlaying(snap.playing);
    setProgress(snap.progress);
    setDuration(snap.duration);
    setDjTransition(snap.transition);
    setQueue((currentQueue) => {
      if (currentQueue[snap.index]?.title === snap.track?.title) return currentQueue;
      return currentQueue;
    });
  }

  useEffect(() => {
    const audio = new Audio();
    audioRef.current = audio;
    const dj = new DjPlayback();
    djRef.current = dj;
    const multi = new MultitrackPlayback();
    multiRef.current = multi;
    const unsubscribe = dj.subscribe(() => syncDj());
    const unsubscribeMulti = multi.subscribe(() => syncMulti());
    const onTime = () => {
      if ((djRef.current && djModeRef.current) || multiModeRef.current) return;
      setProgress(audio.currentTime);
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    const onEnded = () => {
      if (djModeRef.current || multiModeRef.current) return;
      const nextIndex = indexRef.current + 1;
      const tracks = queueRef.current;
      if (nextIndex < tracks.length) {
        indexRef.current = nextIndex;
        setIndex(nextIndex);
        load(tracks[nextIndex], true);
      } else {
        setPlaying(false);
      }
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
      unsubscribe();
      unsubscribeMulti();
      dj.stop();
      multi.stop();
    };
  }, []);

  const djModeRef = useRef(false);
  djModeRef.current = djMode;
  const multiModeRef = useRef(false);
  multiModeRef.current = multiMode;

  const api = useMemo<PlayerApi>(
    () => ({
      queue,
      index,
      playing,
      progress,
      duration,
      playQueue(tracks, start = 0) {
        djRef.current?.stop();
        multiRef.current?.stop();
        setDjMode(false);
        djModeRef.current = false;
        setMultiMode(false);
        multiModeRef.current = false;
        queueRef.current = tracks;
        indexRef.current = start;
        setQueue(tracks);
        setIndex(start);
        const track = tracks[start];
        if (track) load(track, true);
      },
      playMultitrack(song) {
        const audio = audioRef.current;
        audio?.pause();
        djRef.current?.stop();
        setDjMode(false);
        djModeRef.current = false;
        setMultiMode(true);
        multiModeRef.current = true;
        const mapped = [{
          versionId: "multitrack",
          title: song.title,
          versionName: `Multitrack · ${song.tracks.length} ${song.tracks.length === 1 ? "pista" : "pistas"}`,
          artist: song.artist,
        }];
        queueRef.current = mapped;
        indexRef.current = 0;
        setQueue(mapped);
        setIndex(0);
        void multiRef.current?.play(song.tracks).then(() => syncMulti()).catch(() => setPlaying(false));
      },
      playDj(tracks, crossfade, transition) {
        const audio = audioRef.current;
        audio?.pause();
        multiRef.current?.stop();
        setMultiMode(false);
        multiModeRef.current = false;
        const mapped = tracks.map((track) => ({
          versionId: track.versionId,
          title: track.title,
          versionName: track.versionName,
          artist: track.artist,
        }));
        queueRef.current = mapped;
        indexRef.current = 0;
        setQueue(mapped);
        setIndex(0);
        setDjMode(true);
        djModeRef.current = true;
        setDjTransition(transition);
        void djRef.current?.play(tracks, crossfade, transition).then(() => syncDj()).catch(() => setPlaying(false));
      },
      setDjMix(index, mix) {
        djRef.current?.setMix(index, mix);
      },
      setTrackMix(id, mix) {
        multiRef.current?.setMix(id, mix);
      },
      toggle() {
        if (multiModeRef.current) {
          void multiRef.current?.toggle().then(() => syncMulti());
          return;
        }
        if (djModeRef.current) {
          void djRef.current?.toggle().then(() => syncDj());
          return;
        }
        const audio = audioRef.current;
        if (!audio || !current || !current.versionId) return;
        if (audio.paused) {
          void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
        } else {
          audio.pause();
          setPlaying(false);
        }
      },
      next() {
        if (multiModeRef.current) return;
        if (djModeRef.current) {
          void djRef.current?.next().then(() => syncDj());
          return;
        }
        const nextIndex = indexRef.current + 1;
        if (nextIndex >= queueRef.current.length) return;
        indexRef.current = nextIndex;
        setIndex(nextIndex);
        load(queueRef.current[nextIndex], true);
      },
      prev() {
        if (multiModeRef.current) return;
        if (djModeRef.current) {
          void djRef.current?.prev().then(() => syncDj());
          return;
        }
        const prevIndex = indexRef.current - 1;
        if (prevIndex < 0) return;
        indexRef.current = prevIndex;
        setIndex(prevIndex);
        load(queueRef.current[prevIndex], true);
      },
    }),
    [queue, index, playing, progress, duration, current],
  );

  return (
    <PlayerContext.Provider value={api}>
      {children}
      {current ? (
        <div className={embed ? "player player-with-embed" : "player"}>
          <div>
            <strong>{current.title}</strong>
            <div className="muted">
              {djMode ? `Mix DJ · ${DJ_TRANSITIONS.find((item) => item.id === djTransition)?.label ?? "Corte en seco"} · ` : ""}
              {current.versionName}
              {current.artist ? ` · ${current.artist}` : ""}
            </div>
            {embed ? (
              <iframe
                className="embed"
                title={`Reproductor de ${current.title}`}
                src={embed}
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                allowFullScreen
              />
            ) : djMode ? (
              <div className="muted">
                {formatClock(progress)} / {formatClock(duration)}
              </div>
            ) : multiMode ? (
              <input
                className="seek"
                type="range"
                min={0}
                max={duration || 0}
                step={0.1}
                value={Math.min(progress, duration || 0)}
                aria-label="Avance del multitrack"
                onChange={(event) => {
                  void multiRef.current?.seek(Number(event.target.value)).then(() => syncMulti());
                }}
              />
            ) : (
              <input
                className="seek"
                type="range"
                min={0}
                max={duration || 0}
                step={0.1}
                value={Math.min(progress, duration || 0)}
                aria-label="Avance de la canción"
                onChange={(event) => {
                  const audio = audioRef.current;
                  if (!audio) return;
                  audio.currentTime = Number(event.target.value);
                  setProgress(audio.currentTime);
                }}
              />
            )}
          </div>
          <div className="actions">
            {external && current.spotifyUrl && current.youtubeUrl ? (
              <>
                <button className="ghost" type="button" onClick={() => setSource("spotify")}>Spotify</button>
                <button className="ghost" type="button" onClick={() => setSource("youtube")}>YouTube</button>
              </>
            ) : null}
            <button className="ghost" type="button" onClick={api.prev} disabled={index === 0}>
              Anterior
            </button>
            {external ? null : (
              <button className="btn" type="button" onClick={api.toggle}>
                {playing ? "Pausa" : "Seguir"}
              </button>
            )}
            <button className="ghost" type="button" onClick={api.next} disabled={index + 1 >= queue.length}>
              Siguiente
            </button>
          </div>
        </div>
      ) : null}
    </PlayerContext.Provider>
  );
}

function formatClock(value: number) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const total = Math.floor(value);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
