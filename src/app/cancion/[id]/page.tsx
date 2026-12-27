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
type SongTrack = {
  id: string;
  name: string;
  file_name: string;
  byte_size: number;
  volume: number;
  bass: number;
  mid: number;
  treble: number;
  muted: boolean;
  is_sample: boolean;
};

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
  const [tracks, setTracks] = useState<SongTrack[]>([]);
  const [trackName, setTrackName] = useState("");
  const [trackFile, setTrackFile] = useState<File | null>(null);
  const [trackError, setTrackError] = useState("");
  const [trackBusy, setTrackBusy] = useState(false);
  const [trackKey, setTrackKey] = useState(0);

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
    else await loadTracks();
  }

  async function loadTracks() {
    const response = await fetch(`/api/works/${params.id}/tracks`);
    if (!response.ok) {
      setTracks([]);
      return;
    }
    const data = (await response.json()) as { tracks: SongTrack[] };
    setTracks(data.tracks);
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

  async function uploadTrack(event: FormEvent) {
    event.preventDefault();
    if (!trackFile) {
      setTrackError("Elige un archivo de audio.");
      return;
    }
    setTrackBusy(true);
    setTrackError("");
    const body = new FormData();
    body.set("name", trackName);
    body.set("file", trackFile);
    const response = await fetch(`/api/works/${params.id}/tracks`, { method: "POST", body });
    const data = (await response.json()) as { error?: string };
    setTrackBusy(false);
    if (!response.ok) {
      setTrackError(data.error ?? "No se pudo subir la pista.");
      return;
    }
    setTrackName("");
    setTrackFile(null);
    setTrackKey((value) => value + 1);
    await loadTracks();
  }

  async function saveTrack(track: SongTrack, patch: Partial<Pick<SongTrack, "volume" | "bass" | "mid" | "treble" | "muted">>) {
    const next = { ...track, ...patch };
    setTracks((current) => current.map((item) => (item.id === track.id ? next : item)));
    player.setTrackMix(track.id, next);
    const response = await fetch(`/api/tracks/${track.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ volume: next.volume, bass: next.bass, mid: next.mid, treble: next.treble, muted: next.muted }),
    });
    if (!response.ok) await loadTracks();
  }

  async function deleteTrack(track: SongTrack) {
    setTrackError("");
    const response = await fetch(`/api/tracks/${track.id}`, { method: "DELETE" });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setTrackError(data.error ?? "No se pudo eliminar la pista.");
      return;
    }
    await loadTracks();
  }

  function playTracks(list = tracks) {
    if (!work || list.length === 0) return;
    player.playMultitrack({
      title: work.title,
      artist: work.artist,
      tracks: list.map((track) => ({
        id: track.id,
        name: track.name,
        volume: track.volume,
        bass: track.bass,
        mid: track.mid,
        treble: track.treble,
        muted: track.muted,
      })),
    });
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

      {setlistApp ? (
        <section className="card stack">
          <h2>Multitrack</h2>
          <p className="muted">Hasta 10 pistas de la misma canción. Se reproducen juntas y cada una tiene su volumen, graves, medios y agudos.</p>
          <form className="form" onSubmit={uploadTrack}>
            <label>
              Nombre de la pista
              <input value={trackName} onChange={(event) => setTrackName(event.target.value)} placeholder="Voz, guitarra, bajo…" />
            </label>
            <label>
              Archivo de la pista
              <input
                key={trackKey}
                type="file"
                accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.webm"
                onChange={(event) => setTrackFile(event.target.files?.[0] ?? null)}
              />
            </label>
            {trackError ? <p className="muted">{trackError}</p> : null}
            <button className="btn" type="submit" disabled={trackBusy || tracks.length >= 10}>
              {tracks.length >= 10 ? "Ya hay 10 pistas" : trackBusy ? "Subiendo…" : "Guardar pista"}
            </button>
          </form>
          {tracks.length > 0 ? (
            <button className="btn" type="button" onClick={() => playTracks()}>Reproducir multitrack</button>
          ) : null}
          <div className="list">
            {tracks.map((track) => (
              <article className="item" key={track.id}>
                <div>
                  <strong>{track.name}</strong>
                  <div className="muted">
                    {track.file_name} · {(track.byte_size / 1024).toFixed(0)} KB
                    {track.is_sample ? " · ejemplo" : ""}
                  </div>
                  <div className="mixer">
                    <label>
                      Volumen {Math.round(track.volume * 100)}%
                      <input
                        type="range"
                        min={0}
                        max={150}
                        step={1}
                        value={Math.round(track.volume * 100)}
                        aria-label={`Volumen de ${track.name}`}
                        onChange={(event) => void saveTrack(track, { volume: Number(event.target.value) / 100 })}
                      />
                    </label>
                    <label>
                      Graves {track.bass > 0 ? `+${track.bass}` : track.bass} dB
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={track.bass}
                        aria-label={`Graves de ${track.name}`}
                        onChange={(event) => void saveTrack(track, { bass: Number(event.target.value) })}
                      />
                    </label>
                    <label>
                      Medios {track.mid > 0 ? `+${track.mid}` : track.mid} dB
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={track.mid}
                        aria-label={`Medios de ${track.name}`}
                        onChange={(event) => void saveTrack(track, { mid: Number(event.target.value) })}
                      />
                    </label>
                    <label>
                      Agudos {track.treble > 0 ? `+${track.treble}` : track.treble} dB
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={track.treble}
                        aria-label={`Agudos de ${track.name}`}
                        onChange={(event) => void saveTrack(track, { treble: Number(event.target.value) })}
                      />
                    </label>
                  </div>
                </div>
                <div className="actions">
                  <button className="ghost" type="button" onClick={() => void saveTrack(track, { muted: !track.muted })}>
                    {track.muted ? "Activar" : "Silenciar"}
                  </button>
                  <button className="danger" type="button" onClick={() => void deleteTrack(track)}>Quitar</button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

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
