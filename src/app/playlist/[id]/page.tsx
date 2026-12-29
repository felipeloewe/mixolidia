"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { usePlayer } from "@/components/player";
import { siteKind } from "@/lib/hosts";

type Item = {
  id: string;
  version_id: string;
  version_name: string;
  work_title: string;
  work_artist: string;
  mix_volume: number;
  mix_bass: number;
  mix_mid: number;
  mix_treble: number;
};

type Version = {
  id: string;
  name: string;
  work_title: string;
  work_artist: string;
};

export default function PlaylistPage() {
  const params = useParams<{ id: string }>();
  const player = usePlayer();
  const [name, setName] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [versionId, setVersionId] = useState("");
  const [error, setError] = useState("");
  const [karaokeApp, setKaraokeApp] = useState(false);

  async function load() {
    const [playlistResponse, versionsResponse] = await Promise.all([
      fetch(`/api/playlists/${params.id}`),
      fetch("/api/versions"),
    ]);
    const playlistData = (await playlistResponse.json()) as { playlist?: { name: string; items: Item[] }; error?: string };
    const versionsData = (await versionsResponse.json()) as { versions: Version[] };
    if (!playlistResponse.ok || !playlistData.playlist) {
      setError(playlistData.error ?? "No está esa playlist.");
      return;
    }
    setName(playlistData.playlist.name);
    setItems(playlistData.playlist.items);
    setVersions(versionsData.versions);
    setVersionId((current) => current || versionsData.versions[0]?.id || "");
  }

  useEffect(() => {
    setKaraokeApp(siteKind(window.location.host) === "karaoke");
    void load();
  }, [params.id]);

  async function act(body: Record<string, unknown>) {
    setError("");
    const response = await fetch(`/api/playlists/${params.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo actualizar la playlist.");
      return;
    }
    await load();
  }

  function moveTo(itemId: string, position: number) {
    void act({ itemId, position });
  }

  const middle = Math.floor((items.length - 1) / 2);

  return (
    <div className="stack">
      <div>
        <Link className="muted" href="/playlists">Playlists</Link>
        <h1>{name || "Playlist"}</h1>
      </div>
      {error ? <p className="muted">{error}</p> : null}
      <div className="row">
        <button
          className="btn"
          type="button"
          disabled={items.length === 0}
          onClick={() =>
            player.playQueue(
              items.map((item) => ({
                versionId: item.version_id,
                title: item.work_title,
                versionName: item.version_name,
                artist: item.work_artist,
                mix: {
                  volume: Number(item.mix_volume ?? 1),
                  bass: Number(item.mix_bass ?? 0),
                  mid: Number(item.mix_mid ?? 0),
                  treble: Number(item.mix_treble ?? 0),
                },
              })),
            )
          }
        >
          Escuchar playlist
        </button>
        <Link className="btn" href={`/playlist/${params.id}/dj`}>Opción DJ</Link>
        {karaokeApp ? <Link className="ghost" href={`/playlist/${params.id}/karaoke`}>Presentar karaoke</Link> : null}
      </div>
      <div className="card form">
        <label>
          Agregar una versión
          <select value={versionId} onChange={(event) => setVersionId(event.target.value)}>
            {versions.map((version) => (
              <option key={version.id} value={version.id}>
                {version.work_title} · {version.name}
              </option>
            ))}
          </select>
        </label>
        <button className="ghost" type="button" onClick={() => void act({ versionId })}>Agregar</button>
      </div>
      <div className="list">
        {items.map((item, index) => (
          <article className="item" key={item.id}>
            <div>
              <strong>{index + 1}. {item.work_title}</strong>
              <div className="muted">{item.version_name}</div>
            </div>
            <div className="actions">
              <label className="move-label">
                Mover a
                <select
                  aria-label={`Mover ${item.work_title}`}
                  value={index}
                  onChange={(event) => moveTo(item.id, Number(event.target.value))}
                >
                  {items.map((_, position) => (
                    <option key={position} value={position}>
                      {position + 1}
                      {position === 0 ? " · inicio" : ""}
                      {position === middle && items.length > 2 ? " · medio" : ""}
                      {position === items.length - 1 ? " · final" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <button className="ghost" type="button" disabled={index === 0} onClick={() => moveTo(item.id, 0)}>Inicio</button>
              <button className="ghost" type="button" disabled={items.length < 3 || index === middle} onClick={() => moveTo(item.id, middle)}>Medio</button>
              <button className="ghost" type="button" disabled={index === items.length - 1} onClick={() => moveTo(item.id, items.length - 1)}>Final</button>
              <button className="danger" type="button" onClick={() => void act({ itemId: item.id, remove: true })}>Quitar</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
