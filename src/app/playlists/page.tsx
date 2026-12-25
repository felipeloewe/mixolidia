"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Playlist = { id: string; name: string; item_count: number };

export default function PlaylistsPage() {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const response = await fetch("/api/playlists");
    const data = (await response.json()) as { playlists: Playlist[] };
    setPlaylists(data.playlists);
  }

  useEffect(() => {
    void load();
  }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/playlists", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo crear la playlist.");
      return;
    }
    setName("");
    setError("");
    await load();
  }

  return (
    <div className="stack">
      <form className="card form" onSubmit={create}>
        <h2>Nueva playlist</h2>
        <p className="muted">Para escuchar. El orden del show se arma en Setlists.</p>
        <label>
          Nombre
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Para el viaje" />
        </label>
        {error ? <p className="muted">{error}</p> : null}
        <button className="btn" type="submit">Crear playlist</button>
      </form>
      <div className="list">
        {playlists.map((playlist) => (
          <article className="item" key={playlist.id}>
            <div>
              <strong><Link href={`/playlist/${playlist.id}`}>{playlist.name}</Link></strong>
              <div className="muted">{playlist.item_count} temas</div>
            </div>
            <Link className="ghost" href={`/playlist/${playlist.id}`}>Abrir</Link>
          </article>
        ))}
      </div>
    </div>
  );
}
