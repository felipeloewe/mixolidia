"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { usePlayer } from "@/components/player";
import { siteKind } from "@/lib/hosts";

type Version = {
  id: string;
  name: string;
  file_name: string;
  is_sample: boolean;
  byte_size: number;
};

type Work = {
  id: string;
  title: string;
  artist: string;
  artist_id: string | null;
  style_id: string | null;
  style_name: string | null;
  song_kind: string;
  notes: string;
  spotify_url: string;
  youtube_url: string;
  is_sample: boolean;
  versions: Version[];
};

type Style = { id: string; name: string };
type Artist = { id: string; name: string };

export default function WorkPage() {
  const params = useParams<{ id: string }>();
  const player = usePlayer();
  const [work, setWork] = useState<Work | null>(null);
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [fileKey, setFileKey] = useState(0);
  const [styles, setStyles] = useState<Style[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [styleId, setStyleId] = useState("");
  const [artistId, setArtistId] = useState("");
  const [catalogError, setCatalogError] = useState("");
  const [spotifyUrl, setSpotifyUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [linkError, setLinkError] = useState("");
  const [setlistApp, setSetlistApp] = useState(false);
  const [songKind, setSongKind] = useState("cover");
  const [artistName, setArtistName] = useState("");

  async function load() {
    const response = await fetch(`/api/works/${params.id}`);
    if (!response.ok) {
      setWork(null);
      return;
    }
    const data = (await response.json()) as { work: Work };
    setWork(data.work);
    setStyleId(data.work.style_id ?? "");
    setArtistId(data.work.artist_id ?? "");
    setSpotifyUrl(data.work.spotify_url ?? "");
    setYoutubeUrl(data.work.youtube_url ?? "");
    setSongKind(data.work.song_kind === "original" ? "original" : "cover");
    setArtistName(data.work.artist ?? "");
    if (siteKind(window.location.host) !== "setlist") await loadArtists(data.work.style_id ?? "");
  }

  async function loadArtists(nextStyle: string) {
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
    setSetlistApp(siteKind(window.location.host) === "setlist");
    void load();
  }, [params.id]);

  async function saveCatalog(event: FormEvent) {
    event.preventDefault();
    if (!work) return;
    setCatalogError("");
    const response = await fetch(`/api/works/${work.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        setlistApp
          ? { title: work.title, artist: artistName, songKind, notes: work.notes }
          : { title: work.title, artistId, styleId, notes: work.notes },
      ),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setCatalogError(data.error ?? "No se pudo guardar el artista y el estilo.");
      return;
    }
    await load();
  }

  async function saveLinks(event: FormEvent) {
    event.preventDefault();
    if (!work) return;
    setLinkError("");
    const response = await fetch(`/api/works/${work.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ spotifyUrl, youtubeUrl }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setLinkError(data.error ?? "No se pudieron guardar los enlaces.");
      return;
    }
    await load();
  }

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file) {
      setError("Elige un archivo de audio.");
      return;
    }
    setBusy(true);
    setError("");
    const body = new FormData();
    body.set("name", name);
    body.set("file", file);
    const response = await fetch(`/api/works/${params.id}/versions`, { method: "POST", body });
    const data = (await response.json()) as { error?: string };
    setBusy(false);
    if (!response.ok) {
      setError(data.error ?? "No se pudo subir la versión.");
      return;
    }
    setName("");
    setFile(null);
    setFileKey((value) => value + 1);
    await load();
    requestAnimationFrame(() => {
      document.querySelector(".list article:last-child")?.scrollIntoView({ block: "center" });
    });
  }

  if (!work) return <p className="muted">Cargando canción…</p>;

  return (
    <div className="stack">
      <div>
        <Link className="muted" href="/">Biblioteca</Link>
        <h1>
          {work.title}
          {work.is_sample ? <span className="sample">Ejemplo</span> : null}
        </h1>
        <p className="muted">
          {work.artist || "Sin artista"}
          {work.song_kind === "cover" ? " · Cover" : work.song_kind === "original" ? " · Tema propio" : ""}
          {work.style_name ? ` · ${work.style_name}` : ""}
        </p>
        {work.notes ? <p>{work.notes}</p> : null}
      </div>

      <form className="card form" onSubmit={saveCatalog}>
        <h2>{setlistApp ? "Tipo y artista" : "Artista y estilo"}</h2>
        {setlistApp ? (
          <>
            <label>
              Tipo
              <select value={songKind} onChange={(event) => setSongKind(event.target.value)}>
                <option value="cover">Cover</option>
                <option value="original">Tema propio</option>
              </select>
            </label>
            <label>
              {songKind === "cover" ? "Artista original" : "Artista"}
              <input value={artistName} onChange={(event) => setArtistName(event.target.value)} />
            </label>
          </>
        ) : (
          <>
        <label>
          Estilo de música
          <select
            value={styleId}
            onChange={(event) => {
              const next = event.target.value;
              setStyleId(next);
              setArtistId("");
              void loadArtists(next);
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
          </>
        )}
        {catalogError ? <p className="muted">{catalogError}</p> : null}
        <button className="btn" type="submit">{setlistApp ? "Guardar tipo y artista" : "Guardar artista y estilo"}</button>
      </form>

      <form className="card form" onSubmit={saveLinks}>
        <h2>Spotify y YouTube</h2>
        <p className="muted">Si la canción todavía no tiene archivo, Escuchar usa estos enlaces.</p>
        <label>
          URL de Spotify
          <input value={spotifyUrl} onChange={(event) => setSpotifyUrl(event.target.value)} placeholder="https://open.spotify.com/track/..." />
        </label>
        <label>
          URL de YouTube
          <input value={youtubeUrl} onChange={(event) => setYoutubeUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
        </label>
        {linkError ? <p className="muted">{linkError}</p> : null}
        <button className="btn" type="submit">Guardar enlaces</button>
        {work.versions.length === 0 && (work.spotify_url || work.youtube_url) ? (
          <button
            className="ghost"
            type="button"
            onClick={() =>
              player.playQueue([
                {
                  versionId: null,
                  title: work.title,
                  versionName: work.spotify_url ? "Spotify" : "YouTube",
                  artist: work.artist,
                  spotifyUrl: work.spotify_url,
                  youtubeUrl: work.youtube_url,
                },
              ])
            }
          >
            Escuchar desde el enlace
          </button>
        ) : null}
      </form>

      <form className="card form" onSubmit={upload}>
        <h2>Subir una versión</h2>
        <p className="muted">Demo, ensayo, acústica, en vivo u otra toma. Formatos: MP3, WAV, OGG, M4A, AAC, FLAC y WEBM, hasta 25 MB.</p>
        <label>
          Nombre de la versión
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ensayo del martes" />
        </label>
        <label>
          Archivo de audio
          <input
            key={fileKey}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.webm"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </label>
        {error ? <p className="muted">{error}</p> : null}
        <button className="btn" type="submit" disabled={busy}>{busy ? "Subiendo…" : "Guardar versión"}</button>
      </form>

      <div className="list">
        {work.versions.map((version) => (
          <article className="item" key={version.id}>
            <div>
              <strong>{version.name}</strong>
              <div className="muted">
                {version.file_name} · {(version.byte_size / 1024).toFixed(0)} KB
                {version.is_sample ? " · ejemplo" : ""}
              </div>
            </div>
            <button
              className="btn"
              type="button"
              onClick={() =>
                player.playQueue(
                  work.versions.map((item) => ({
                    versionId: item.id,
                    title: work.title,
                    versionName: item.name,
                    artist: work.artist,
                  })),
                  work.versions.findIndex((item) => item.id === version.id),
                )
              }
            >
              Escuchar
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
