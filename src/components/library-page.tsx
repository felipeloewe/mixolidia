"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { usePlayer } from "@/components/player";
import { siteKind } from "@/lib/hosts";

type Work = {
  id: string;
  title: string;
  artist: string;
  style_id: string | null;
  style_name: string | null;
  spotify_url: string;
  youtube_url: string;
  is_sample: boolean;
  version_count: number;
  latest_version_id: string | null;
  latest_version_name: string | null;
};

type Style = { id: string; name: string };
type Artist = { id: string; name: string };

export default function LibraryPage() {
  const player = usePlayer();
  const [works, setWorks] = useState<Work[]>([]);
  const [styles, setStyles] = useState<Style[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [query, setQuery] = useState("");
  const [filterStyle, setFilterStyle] = useState("");
  const [title, setTitle] = useState("");
  const [styleId, setStyleId] = useState("");
  const [artistId, setArtistId] = useState("");
  const [spotifyUrl, setSpotifyUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<Work | null>(null);
  const confirmRef = useRef<HTMLElement | null>(null);
  const [karaokeApp, setKaraokeApp] = useState(false);

  useEffect(() => {
    setKaraokeApp(siteKind(window.location.host) === "karaoke");
  }, []);

  useEffect(() => {
    if (pendingDelete) confirmRef.current?.scrollIntoView({ block: "center" });
  }, [pendingDelete]);

  async function load(q = query, style = filterStyle) {
    const response = await fetch(`/api/works?q=${encodeURIComponent(q)}&style=${encodeURIComponent(style)}`);
    const data = (await response.json()) as { works: Work[] };
    setWorks(data.works);
  }

  async function loadCatalog(nextStyle = styleId) {
    const [styleResponse, artistResponse] = await Promise.all([
      fetch("/api/styles"),
      fetch(`/api/artists?style=${encodeURIComponent(nextStyle)}`),
    ]);
    const styleData = (await styleResponse.json()) as { styles: Style[] };
    const artistData = (await artistResponse.json()) as { artists: Artist[] };
    setStyles(styleData.styles);
    setArtists(artistData.artists);
  }

  useEffect(() => {
    void load("", "");
    void loadCatalog("");
  }, []);

  const groups = useMemo(() => {
    const map = new Map<string, Work[]>();
    for (const work of works) {
      const key = work.style_name || "Sin estilo";
      const list = map.get(key) ?? [];
      list.push(work);
      map.set(key, list);
    }
    return [...map.entries()];
  }, [works]);

  async function createWork(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/works", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, artistId, styleId, spotifyUrl, youtubeUrl }),
    });
    const data = (await response.json()) as { id?: string; error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo crear la canción.");
      return;
    }
    setTitle("");
    setArtistId("");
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
        Las canciones marcadas como ejemplo traen un tono corto para probar el reproductor. Súbelas de nuevo con tus propias grabaciones.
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
        <p className="muted">
          El artista y el estilo se eligen del catálogo.{" "}
          <Link href="/artistas">Crear artista</Link>
          {" · "}
          <Link href="/estilos">Crear estilo</Link>
        </p>
        <label>
          Título
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Nombre de la obra" />
        </label>
        <label>
          Estilo de música
          <select
            value={styleId}
            onChange={(event) => {
              const next = event.target.value;
              setStyleId(next);
              setArtistId("");
              void loadCatalog(next);
            }}
          >
            <option value="">Elige un estilo</option>
            {styles.map((style) => (
              <option key={style.id} value={style.id}>{style.name}</option>
            ))}
          </select>
        </label>
        <label>
          Artista
          <select value={artistId} onChange={(event) => setArtistId(event.target.value)} disabled={!styleId}>
            <option value="">{styleId ? "Elige un artista" : "Primero elige el estilo"}</option>
            {artists.map((artist) => (
              <option key={artist.id} value={artist.id}>{artist.name}</option>
            ))}
          </select>
        </label>
        <label>
          URL de Spotify
          <input value={spotifyUrl} onChange={(event) => setSpotifyUrl(event.target.value)} placeholder="https://open.spotify.com/track/..." />
        </label>
        <label>
          URL de YouTube
          <input value={youtubeUrl} onChange={(event) => setYoutubeUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
        </label>
        <p className="muted">Si todavía no hay archivo, Mixolidia reproduce desde ese enlace.</p>
        {error ? <p className="muted">{error}</p> : null}
        <button className="btn" type="submit">Guardar canción</button>
      </form>

      <div className="row">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar por título, artista o estilo"
          aria-label="Buscar canciones"
        />
        <select
          value={filterStyle}
          aria-label="Filtrar por estilo"
          onChange={(event) => {
            const next = event.target.value;
            setFilterStyle(next);
            void load(query, next);
          }}
        >
          <option value="">Todos los estilos</option>
          {styles.map((style) => (
            <option key={style.id} value={style.id}>{style.name}</option>
          ))}
        </select>
        <button className="ghost" type="button" onClick={() => void load(query, filterStyle)}>Buscar</button>
      </div>

      {groups.map(([styleName, items]) => (
        <section className="stack" key={styleName}>
          <h2 className="group-title">{styleName}</h2>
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
                  </div>
                </div>
                <div className="actions">
                  {karaokeApp ? (
                    <>
                      <Link className="btn" href={`/karaoke/${work.id}?modo=pista`}>Cantar sobre la pista</Link>
                      <Link className="ghost" href={`/karaoke/${work.id}?modo=memoria`}>Ayuda de memoria</Link>
                    </>
                  ) : null}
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
