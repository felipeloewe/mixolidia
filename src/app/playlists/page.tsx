"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";

type Playlist = { id: string; name: string; item_count: number };

export default function PlaylistsPage() {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<Playlist | null>(null);
  const confirmRef = useRef<HTMLElement | null>(null);

  async function load() {
    const response = await fetch("/api/playlists");
    const data = (await response.json()) as { playlists: Playlist[] };
    setPlaylists(data.playlists);
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (pendingDelete) confirmRef.current?.scrollIntoView({ block: "center" });
  }, [pendingDelete]);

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

  async function pause(playlist: Playlist) {
    setError("");
    const response = await fetch(`/api/playlists/${playlist.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "pause" }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo pausar la playlist.");
      return;
    }
    await load();
  }

  async function remove(playlist: Playlist) {
    setError("");
    const response = await fetch(`/api/playlists/${playlist.id}`, { method: "DELETE" });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo eliminar la playlist.");
      return;
    }
    setPendingDelete(null);
    await load();
  }

  return (
    <div className="stack">
      <p><Link href="/registro">Ver registro de pausadas y eliminadas</Link></p>
      {pendingDelete ? (
        <section className="card stack" ref={confirmRef}>
          <h2>Eliminar playlist</h2>
          <p>
            Vas a borrar {pendingDelete.name}. Se elimina la playlist y su orden. Las canciones siguen en la biblioteca. Queda anotado en el registro.
          </p>
          <div className="row">
            <button className="danger" type="button" onClick={() => void remove(pendingDelete)}>Sí, eliminar</button>
            <button className="ghost" type="button" onClick={() => setPendingDelete(null)}>Cancelar</button>
          </div>
        </section>
      ) : null}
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
            <div className="actions">
              <Link className="ghost" href={`/playlist/${playlist.id}`}>Abrir</Link>
              <Link className="ghost" href={`/playlist/${playlist.id}/dj`}>Opción DJ</Link>
              <button className="ghost" type="button" onClick={() => void pause(playlist)}>Pausar</button>
              <button className="danger" type="button" onClick={() => setPendingDelete(playlist)}>Eliminar</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
