"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { usePlayer } from "@/components/player";
import { siteKind } from "@/lib/hosts";
import { lyricLines, type KaraokeMode, type SingerMode } from "@/lib/karaoke";
import type { DjEffect, DjTransition } from "@/lib/dj-playback";

type Item = {
  version_id: string;
  version_name: string;
  work_id: string;
  work_title: string;
  work_artist: string;
  cue_start_seconds: number;
  cue_end_seconds: number | null;
  effect: DjEffect;
  mix_volume: number;
  mix_bass: number;
  mix_mid: number;
  mix_treble: number;
};

export default function KaraokePlaylistPage() {
  const params = useParams<{ id: string }>();
  const player = usePlayer();
  const [name, setName] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [transition, setTransition] = useState<DjTransition>("cut");
  const [crossfade, setCrossfade] = useState(4);
  const [mode, setMode] = useState<KaraokeMode>("memoria");
  const [showIndex, setShowIndex] = useState(0);
  const [lyrics, setLyrics] = useState("");
  const [singerMode, setSingerMode] = useState<SingerMode>("solista");
  const [line, setLine] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (siteKind(window.location.host) !== "karaoke") {
      window.location.href = `/playlist/${params.id}`;
      return;
    }
    void fetch(`/api/playlists/${params.id}`).then(async (response) => {
      const data = (await response.json()) as {
        playlist?: { name: string; dj_crossfade_seconds: number; dj_transition: DjTransition; items: Item[] };
        error?: string;
      };
      if (!response.ok || !data.playlist) {
        setError(data.error ?? "No está esa playlist.");
        return;
      }
      setName(data.playlist.name);
      setItems(data.playlist.items);
      setTransition(data.playlist.dj_transition);
      setCrossfade(Number(data.playlist.dj_crossfade_seconds || 4));
    });
  }, [params.id]);

  const current = items[mode === "pista" ? showIndex : player.index] ?? items[0];

  useEffect(() => {
    if (!current) return;
    setLine(0);
    void fetch(`/api/works/${current.work_id}/karaoke`).then(async (response) => {
      if (!response.ok) return;
      const data = (await response.json()) as { lyrics?: string; singerMode?: SingerMode };
      setLyrics(data.lyrics ?? "");
      setSingerMode(data.singerMode === "grupo" ? "grupo" : "solista");
    });
  }, [current?.work_id]);

  const lines = lyricLines(lyrics);

  useEffect(() => {
    if (!player.playing || lines.length === 0 || player.duration <= 0) return;
    setLine(Math.min(lines.length - 1, Math.floor((player.progress / player.duration) * lines.length)));
  }, [lines.length, player.duration, player.playing, player.progress]);

  async function playPistaAt(index: number) {
    const item = items[index];
    if (!item) return;
    setShowIndex(index);
    const karaoke = await fetch(`/api/works/${item.work_id}/karaoke`);
    const data = (await karaoke.json()) as { backingReady?: boolean; tracks?: { id: string; name: string; vocal: boolean }[] };
    const backing = (data.tracks ?? []).filter((track) => !track.vocal);
    if (data.backingReady && backing.length > 0) {
      player.playMultitrack({
        title: item.work_title,
        artist: item.work_artist,
        tracks: backing.map((track) => ({
          id: track.id,
          name: track.name,
          volume: 1,
          bass: 0,
          bassHigh: 0,
          mid: 0,
          midHigh: 0,
          treble: 0,
          trebleHigh: 0,
          muted: false,
        })),
      });
      return;
    }
    player.playQueue([{
      versionId: item.version_id,
      title: item.work_title,
      versionName: item.version_name,
      artist: item.work_artist,
    }]);
  }

  async function startShow() {
    setError("");
    if (items.length === 0) return;
    if (mode === "memoria") {
      player.playDj(
        items.map((item) => ({
          versionId: item.version_id,
          title: item.work_title,
          versionName: item.version_name,
          artist: item.work_artist,
          cueStart: Number(item.cue_start_seconds ?? 0),
          cueEnd: item.cue_end_seconds == null ? null : Number(item.cue_end_seconds),
          effect: item.effect,
          mix: {
            volume: Math.min(0.45, Number(item.mix_volume ?? 1)),
            bass: Number(item.mix_bass ?? 0),
            mid: Number(item.mix_mid ?? 0),
            treble: Number(item.mix_treble ?? 0),
          },
        })),
        crossfade,
        transition,
      );
      return;
    }
    await playPistaAt(0);
  }

  function nextSong() {
    if (mode === "pista") {
      void playPistaAt(Math.min(items.length - 1, showIndex + 1));
      return;
    }
    player.next();
  }

  return (
    <div className="stack karaoke-stage">
      <div>
        <Link className="muted" href={`/playlist/${params.id}`}>Volver a la playlist</Link>
        <h1>{name || "Karaoke"}</h1>
        <p className="muted">Presentación con la playlist y el mix DJ ya armado.</p>
      </div>
      {error ? <p className="muted">{error}</p> : null}
      <section className="card form">
        <label>
          Versión de karaoke
          <select value={mode} onChange={(event) => setMode(event.target.value as KaraokeMode)}>
            <option value="pista">Cantar sobre la pista</option>
            <option value="memoria">Ayuda de memoria</option>
          </select>
        </label>
        <p className="muted">
          {mode === "memoria"
            ? "El mix DJ avanza la playlist y la letra queda en pantalla para el cover en vivo."
            : "Si la canción tiene pistas separadas, suena el acompañamiento. Si no, suena la versión de la playlist."}
        </p>
        <button className="btn" type="button" disabled={items.length === 0} onClick={() => void startShow()}>Empezar presentación</button>
      </section>
      <section className="card karaoke-lyrics">
        <p className="muted">{current ? `${current.work_title} · ${singerMode === "grupo" ? "Grupo" : "Solista"}` : "Sin temas"}</p>
        {lines.length === 0 ? <p className="muted">Esta canción todavía no tiene letra.</p> : null}
        {lines.map((item, index) => (
          <p key={`${item.text}-${index}`} className={index === line ? "karaoke-line current" : "karaoke-line"}>
            {singerMode === "grupo" && item.singer ? <strong>{item.singer}: </strong> : null}
            {item.text}
          </p>
        ))}
        <div className="row">
          <button className="ghost" type="button" onClick={() => setLine((value) => Math.max(0, value - 1))}>Línea anterior</button>
          <button className="ghost" type="button" onClick={() => setLine((value) => Math.min(Math.max(lines.length - 1, 0), value + 1))}>Línea siguiente</button>
          <button className="ghost" type="button" onClick={() => nextSong()}>Tema siguiente</button>
        </div>
      </section>
    </div>
  );
}
