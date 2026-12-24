"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

export type Track = {
  versionId: string;
  title: string;
  versionName: string;
  artist: string;
};

type PlayerApi = {
  queue: Track[];
  index: number;
  playing: boolean;
  playQueue: (tracks: Track[], start?: number) => void;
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

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<Track[]>([]);
  const indexRef = useRef(0);
  const [queue, setQueue] = useState<Track[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  const current = queue[index] ?? null;

  useEffect(() => {
    document.body.classList.toggle("player-open", Boolean(current));
    return () => document.body.classList.remove("player-open");
  }, [current]);

  function load(track: Track, autoplay: boolean) {
    const audio = audioRef.current;
    if (!audio) return;
    audio.src = `/api/versions/${track.versionId}/audio`;
    if (autoplay) {
      void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  }

  useEffect(() => {
    const audio = new Audio();
    audioRef.current = audio;
    const onTime = () => {
      setProgress(audio.currentTime);
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    const onEnded = () => {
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
    };
  }, []);

  const api = useMemo<PlayerApi>(
    () => ({
      queue,
      index,
      playing,
      playQueue(tracks, start = 0) {
        queueRef.current = tracks;
        indexRef.current = start;
        setQueue(tracks);
        setIndex(start);
        const track = tracks[start];
        if (track) load(track, true);
      },
      toggle() {
        const audio = audioRef.current;
        if (!audio || !current) return;
        if (audio.paused) {
          void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
        } else {
          audio.pause();
          setPlaying(false);
        }
      },
      next() {
        const nextIndex = indexRef.current + 1;
        if (nextIndex >= queueRef.current.length) return;
        indexRef.current = nextIndex;
        setIndex(nextIndex);
        load(queueRef.current[nextIndex], true);
      },
      prev() {
        const prevIndex = indexRef.current - 1;
        if (prevIndex < 0) return;
        indexRef.current = prevIndex;
        setIndex(prevIndex);
        load(queueRef.current[prevIndex], true);
      },
    }),
    [queue, index, playing, current],
  );

  return (
    <PlayerContext.Provider value={api}>
      {children}
      {current ? (
        <div className="player">
          <div>
            <strong>{current.title}</strong>
            <div className="muted">
              {current.versionName}
              {current.artist ? ` · ${current.artist}` : ""}
            </div>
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
          </div>
          <div className="actions">
            <button className="ghost" type="button" onClick={api.prev} disabled={index === 0}>
              Anterior
            </button>
            <button className="btn" type="button" onClick={api.toggle}>
              {playing ? "Pausa" : "Seguir"}
            </button>
            <button className="ghost" type="button" onClick={api.next} disabled={index + 1 >= queue.length}>
              Siguiente
            </button>
          </div>
        </div>
      ) : null}
    </PlayerContext.Provider>
  );
}
