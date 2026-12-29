"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePlayer } from "@/components/player";
import { lyricLines, type KaraokeMode, type SingerMode } from "@/lib/karaoke";
import type { MultiTrack } from "@/lib/multitrack";

type KaraokeData = {
  work: { id: string; title: string; artist: string };
  lyrics: string;
  singerMode: SingerMode;
  version: { id: string; name: string } | null;
  tracks: { id: string; name: string; vocal: boolean }[];
  backingReady: boolean;
};

function flatTrack(id: string, name: string): MultiTrack {
  return { id, name, volume: 1, bass: 0, bassHigh: 0, mid: 0, midHigh: 0, treble: 0, trebleHigh: 0, muted: false };
}

export function KaraokeStage({ workId, mode }: { workId: string; mode: KaraokeMode }) {
  const player = usePlayer();
  const [data, setData] = useState<KaraokeData | null>(null);
  const [error, setError] = useState("");
  const [line, setLine] = useState(0);
  const [guide, setGuide] = useState(mode === "memoria");

  useEffect(() => {
    void fetch(`/api/works/${workId}/karaoke`).then(async (response) => {
      const body = (await response.json()) as KaraokeData & { error?: string };
      if (!response.ok) {
        setError(body.error ?? "No está esa canción.");
        return;
      }
      setData(body);
    });
  }, [workId]);

  const lines = useMemo(() => lyricLines(data?.lyrics ?? ""), [data?.lyrics]);
  const backing = data?.tracks.filter((track) => !track.vocal) ?? [];
  const followAudio = mode === "pista" || guide;

  useEffect(() => {
    if (!data || lines.length === 0 || !followAudio || !player.playing || player.duration <= 0) return;
    setLine(Math.min(lines.length - 1, Math.floor((player.progress / player.duration) * lines.length)));
  }, [data, followAudio, lines.length, player.duration, player.playing, player.progress]);

  function playPista() {
    setError("");
    if (!data) return;
    if (data.backingReady && backing.length > 0) {
      player.playMultitrack({
        title: data.work.title,
        artist: data.work.artist,
        tracks: backing.map((track) => flatTrack(track.id, track.name)),
      });
      return;
    }
    if (!data.version) {
      setError("Esta canción todavía no tiene un archivo para la pista.");
      return;
    }
    player.playQueue([{
      versionId: data.version.id,
      title: data.work.title,
      versionName: data.version.name,
      artist: data.work.artist,
    }]);
  }

  if (!data) return <p className="muted">{error || "Cargando karaoke…"}</p>;

  return (
    <div className="stack karaoke-stage">
      <div>
        <Link className="muted" href={`/cancion/${data.work.id}`}>Volver a la canción</Link>
        <h1>{data.work.title}</h1>
        <p className="muted">
          {data.work.artist || "Sin artista"} · {mode === "pista" ? "Cantar sobre la pista" : "Ayuda de memoria"} · {data.singerMode === "grupo" ? "Grupo" : "Solista"}
        </p>
      </div>
      {error ? <p className="muted">{error}</p> : null}
      {mode === "pista" ? (
        <section className="card stack">
          <p className="muted">
            {data.backingReady
              ? "Suena el acompañamiento, sin la pista de voz."
              : "Todavía no hay pistas separadas. Suena la versión completa. Si el espacio tiene Music AI, puedes separar la voz desde esta canción."}
          </p>
          <div className="row">
            <button className="btn" type="button" onClick={() => (player.playing ? player.toggle() : playPista())}>
              {player.playing ? "Pausar pista" : "Cantar sobre la pista"}
            </button>
            {!data.backingReady ? (
              <button
                className="ghost"
                type="button"
                onClick={() => {
                  void fetch(`/api/works/${data.work.id}/stems`).then(async (response) => {
                    const body = (await response.json()) as { configured?: boolean; error?: string };
                    if (!response.ok) setError(body.error ?? "No se pudo preparar la separación.");
                    else if (!body.configured) setError("Este espacio todavía no tiene la conexión de Music AI. Un admin la carga en Grupos.");
                    else setError("La conexión de Music AI está lista. Separa un MP3 o WAV de esta canción para cantar sin la voz. Mientras tanto puedes cantar con la versión completa.");
                  });
                }}
              >
                Ver si se puede separar la voz
              </button>
            ) : null}
          </div>
        </section>
      ) : (
        <section className="card stack">
          <p className="muted">La letra queda grande para el vivo. La guía puede sonar bajo, o puedes cantar solo con la pantalla.</p>
          <label className="check">
            <input type="checkbox" checked={guide} onChange={(event) => setGuide(event.target.checked)} />
            Guía suave de la versión
          </label>
          <div className="row">
            <button
              className="btn"
              type="button"
              disabled={!data.version}
              onClick={() => {
                if (!data.version) return;
                if (guide) {
                  player.playQueue([{
                    versionId: data.version.id,
                    title: data.work.title,
                    versionName: data.version.name,
                    artist: data.work.artist,
                    mix: { volume: 0.35, bass: 0, mid: 0, treble: 0 },
                  }]);
                }
              }}
            >
              Empezar ayuda
            </button>
            <button className="ghost" type="button" onClick={() => setLine((value) => Math.max(0, value - 1))}>Línea anterior</button>
            <button className="ghost" type="button" onClick={() => setLine((value) => Math.min(Math.max(lines.length - 1, 0), value + 1))}>Línea siguiente</button>
          </div>
        </section>
      )}
      <section className="card karaoke-lyrics" aria-live="polite">
        {lines.length === 0 ? <p className="muted">Todavía no hay letra. Guárdala en la canción.</p> : null}
        {lines.map((item, index) => (
          <p key={`${item.text}-${index}`} className={index === line ? "karaoke-line current" : "karaoke-line"}>
            {data.singerMode === "grupo" && item.singer ? <strong>{item.singer}: </strong> : null}
            {item.text}
          </p>
        ))}
      </section>
    </div>
  );
}
