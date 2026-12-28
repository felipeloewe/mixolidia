"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { usePlayer } from "@/components/player";

type Work = {
  id: string;
  title: string;
  artist: string;
  song_kind: string;
  spotify_url: string;
  youtube_url: string;
  is_sample: boolean;
  version_count: number;
  track_count: number;
  latest_version_id: string | null;
  latest_version_name: string | null;
};

const kinds = [
  { id: "cover", label: "Covers" },
  { id: "original", label: "Temas propios" },
];

export default function SetlistLibrary() {
  const player = usePlayer();
  const [works, setWorks] = useState<Work[]>([]);
  const [query, setQuery] = useState("");
  const [filterKind, setFilterKind] = useState("");
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [songKind, setSongKind] = useState("cover");
  const [spotifyUrl, setSpotifyUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<Work | null>(null);
  const confirmRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (pendingDelete) confirmRef.current?.scrollIntoView({ block: "center" });
  }, [pendingDelete]);

  async function load(q = query, kind = filterKind) {
    const response = await fetch(`/api/works?q=${encodeURIComponent(q)}&kind=${encodeURIComponent(kind)}`);
    const data = (await response.json()) as { works?: Work[]; error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo cargar el repertorio.");
      return;
    }
    setWorks(data.works ?? []);
  }

  useEffect(() => {
    void load("", "");
  }, []);

  const groups = useMemo(() => {
    return kinds
      .map((kind) => [kind.label, works.filter((work) => work.song_kind === kind.id)] as const)
      .filter(([, items]) => items.length > 0);
  }, [works]);

  async function createWork(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/works", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, artist, songKind, spotifyUrl, youtubeUrl }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo crear la canción.");
      return;
    }
    setTitle("");
    setArtist("");
    setSpotifyUrl("");
    setYoutubeUrl("");
    await load();
  }

  async function pauseWork(work: Work) {
    setError("");
    const response = await fetch(`/api/works/${work.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "pause" }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo pausar la canción.");
      return;
    }
    await load();
  }

  async function deleteWork(work: Work) {
    setError("");
    const response = await fetch(`/api/works/${work.id}`, { method: "DELETE" });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo eliminar la canción.");
      return;
    }
    setPendingDelete(null);
    await load();
  }

  return (
    <div className="stack">
      <div className="notice">
        Acá el repertorio se arma con covers y temas propios. Las canciones de ejemplo traen un tono corto para probar el reproductor.
      </div>
      <p><Link href="/registro">Ver registro de pausadas y eliminadas</Link></p>
      {pendingDelete ? (
        <section className="card stack" ref={confirmRef}>
          <h2>Eliminar canción</h2>
          <p>
            Vas a borrar {pendingDelete.title}. Se eliminan la canción, sus versiones y su lugar en playlists y setlists. Queda anotado en el registro.
          </p>
          <div className="row">
            <button className="danger" type="button" onClick={() => void deleteWork(pendingDelete)}>Sí, eliminar</button>
            <button className="ghost" type="button" onClick={() => setPendingDelete(null)}>Cancelar</button>
          </div>
        </section>
      ) : null}
      <form className="card form" onSubmit={createWork}>
        <h2>Nueva canción</h2>
        <label>
          Título
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Nombre del tema" />
        </label>
        <label>
          Tipo
          <select value={songKind} onChange={(event) => setSongKind(event.target.value)}>
            <option value="cover">Cover</option>
            <option value="original">Tema propio</option>
          </select>
        </label>
        <label>
          {songKind === "cover" ? "Artista original" : "Artista"}
          <input
            value={artist}
            onChange={(event) => setArtist(event.target.value)}
            placeholder={songKind === "cover" ? "Quién la grabó primero" : "Opcional"}
          />
        </label>
        <label>
          URL de Spotify
          <input value={spotifyUrl} onChange={(event) => setSpotifyUrl(event.target.value)} placeholder="https://open.spotify.com/track/..." />
        </label>
        <label>
          URL de YouTube
          <input value={youtubeUrl} onChange={(event) => setYoutubeUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
        </label>
        <p className="muted">Si todavía no hay archivo, se puede escuchar desde ese enlace.</p>
        {error ? <p className="muted">{error}</p> : null}
        <button className="btn" type="submit">Guardar canción</button>
      </form>

      <div className="row">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar por título o artista"
          aria-label="Buscar canciones"
        />
        <select
          value={filterKind}
          aria-label="Filtrar por tipo"
          onChange={(event) => {
            const next = event.target.value;
            setFilterKind(next);
            void load(query, next);
          }}
        >
          <option value="">Covers y temas propios</option>
          <option value="cover">Solo covers</option>
          <option value="original">Solo temas propios</option>
        </select>
        <button className="ghost" type="button" onClick={() => void load(query, filterKind)}>Buscar</button>
      </div>

      {groups.map(([label, items]) => (
        <section className="stack" key={label}>
          <h2 className="group-title">{label}</h2>
          <div className="list">
            {items.map((work) => (
              <article className="item" key={work.id}>
                <div>
                  <strong>
                    <Link href={`/cancion/${work.id}`}>{work.title}</Link>
                    {work.is_sample ? <span className="sample">Ejemplo</span> : null}
                  </strong>
                  <div className="muted">
                    {work.artist || "Sin artista"} · {work.version_count} {work.version_count === 1 ? "versión" : "versiones"}
                    {work.track_count ? ` · ${work.track_count} ${work.track_count === 1 ? "pista" : "pistas"}` : ""}
                  </div>
                </div>
                <div className="actions">
                  <button
                    className="btn"
                    type="button"
                    disabled={!work.latest_version_id && !work.spotify_url && !work.youtube_url}
                    onClick={() => {
                      if (work.latest_version_id && work.latest_version_name) {
                        player.playQueue([
                          {
                            versionId: work.latest_version_id,
                            title: work.title,
                            versionName: work.latest_version_name,
                            artist: work.artist,
                          },
                        ]);
                        return;
                      }
                      if (!work.spotify_url && !work.youtube_url) return;
                      player.playQueue([
                        {
                          versionId: null,
                          title: work.title,
                          versionName: work.spotify_url ? "Spotify" : "YouTube",
                          artist: work.artist,
                          spotifyUrl: work.spotify_url,
                          youtubeUrl: work.youtube_url,
                        },
                      ]);
                    }}
                  >
                    Escuchar
                  </button>
                  {work.track_count ? (
                    <button
                      className="ghost"
                      type="button"
                      onClick={() => {
                        void fetch(`/api/works/${work.id}/tracks`).then(async (response) => {
                          const data = (await response.json()) as { tracks?: { id: string; name: string; volume: number; bass: number; bassHigh: number; mid: number; midHigh: number; treble: number; trebleHigh: number; muted: boolean }[] };
                          if (!response.ok || !data.tracks?.length) return;
                          player.playMultitrack({ title: work.title, artist: work.artist, tracks: data.tracks });
                        });
                      }}
                    >
                      Multitrack
                    </button>
                  ) : null}
                  <Link className="ghost" href={`/cancion/${work.id}`}>Versiones</Link>
                  <button className="ghost" type="button" onClick={() => void pauseWork(work)}>Pausar</button>
                  <button className="danger" type="button" onClick={() => setPendingDelete(work)}>Eliminar</button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
