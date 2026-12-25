"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { usePlayer } from "@/components/player";

type Item = {
  id: string;
  version_id: string;
  version_name: string;
  work_title: string;
  work_artist: string;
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

  async function load() {
    const [playlistResponse, versionsResponse] = await Promise.all([
      fetch(`/api/playlists/${params.id}`),
      fetch("/api/versions"),
    ]);
    const playlistData = (await playlistResponse.json()) as { playlist?: { name: string; items: Item[] } };
    const versionsData = (await versionsResponse.json()) as { versions: Version[] };
    if (playlistData.playlist) {
      setName(playlistData.playlist.name);
      setItems(playlistData.playlist.items);
    }
    setVersions(versionsData.versions);
    setVersionId((current) => current || versionsData.versions[0]?.id || "");
  }

  useEffect(() => {
    void load();
  }, [params.id]);

  async function act(body: Record<string, unknown>) {
    await fetch(`/api/playlists/${params.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    await load();
  }

  return (
    <div className="stack">
      <div>
        <Link className="muted" href="/playlists">Playlists</Link>
        <h1>{name || "Playlist"}</h1>
      </div>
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
              })),
            )
          }
        >
          Escuchar playlist
        </button>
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
              <button className="ghost" type="button" onClick={() => void act({ itemId: item.id, direction: "up" })}>Subir</button>
              <button className="ghost" type="button" onClick={() => void act({ itemId: item.id, direction: "down" })}>Bajar</button>
              <button className="danger" type="button" onClick={() => void act({ itemId: item.id, remove: true })}>Quitar</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
