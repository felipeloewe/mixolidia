"use client";

import { useEffect, useState } from "react";

type Paused = { id: string; title: string; artist: string; is_sample: boolean };
type PausedPlaylist = { id: string; name: string; is_sample: boolean };
type LogRow = {
  id: string;
  title: string;
  artist: string;
  action: string;
  actor_name: string;
  created_at: string;
  kind?: string;
};

const actionLabel: Record<string, string> = {
  paused: "Pausada",
  deleted: "Eliminada",
  restored: "Volvió",
};

export default function RegistroPage() {
  const [paused, setPaused] = useState<Paused[]>([]);
  const [pausedPlaylists, setPausedPlaylists] = useState<PausedPlaylist[]>([]);
  const [log, setLog] = useState<LogRow[]>([]);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<Paused | null>(null);
  const [pendingPlaylist, setPendingPlaylist] = useState<PausedPlaylist | null>(null);

  async function load() {
    const response = await fetch("/api/registro");
    const data = (await response.json()) as {
      paused?: Paused[];
      pausedPlaylists?: PausedPlaylist[];
      log?: LogRow[];
      error?: string;
    };
    if (!response.ok) {
      setError(data.error ?? "No se pudo cargar el registro.");
      return;
    }
    setPaused(data.paused ?? []);
    setPausedPlaylists(data.pausedPlaylists ?? []);
    setLog(data.log ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function act(body: Record<string, string>) {
    setError("");
    const response = await fetch("/api/registro", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo actualizar el registro.");
      return;
    }
    setPendingDelete(null);
    setPendingPlaylist(null);
    await load();
  }

  return (
    <div className="stack">
      <h1 className="group-title">Registro</h1>
      <p className="muted">Las canciones y playlists en pausa salen de su lista y quedan aquí. Las eliminadas dejan solo este registro.</p>
      {error ? <p className="muted">{error}</p> : null}

      {pendingDelete ? (
        <section className="card stack">
          <h2>Eliminar definitivamente</h2>
          <p>
            Vas a borrar {pendingDelete.title}. Se eliminan la canción, sus versiones y su lugar en playlists y setlists. Esta acción no se puede deshacer.
          </p>
          <div className="row">
            <button className="danger" type="button" onClick={() => void act({ workId: pendingDelete.id, action: "delete" })}>Sí, eliminar</button>
            <button className="ghost" type="button" onClick={() => setPendingDelete(null)}>Cancelar</button>
          </div>
        </section>
      ) : null}

      {pendingPlaylist ? (
        <section className="card stack">
          <h2>Eliminar playlist</h2>
          <p>
            Vas a borrar {pendingPlaylist.name}. Se elimina la playlist y su orden. Las canciones siguen en la biblioteca. Esta acción no se puede deshacer.
          </p>
          <div className="row">
            <button className="danger" type="button" onClick={() => void act({ playlistId: pendingPlaylist.id, action: "delete" })}>Sí, eliminar</button>
            <button className="ghost" type="button" onClick={() => setPendingPlaylist(null)}>Cancelar</button>
          </div>
        </section>
      ) : null}

      <section className="stack">
        <h2>Canciones en pausa</h2>
        {paused.length === 0 ? <p className="muted">No hay canciones en pausa.</p> : null}
        <div className="list">
          {paused.map((work) => (
            <article className="item" key={work.id}>
              <div>
                <strong>{work.title}</strong>
                <div className="muted">{work.artist || "Sin artista"}</div>
              </div>
              <div className="actions">
                <button className="btn" type="button" onClick={() => void act({ workId: work.id, action: "restore" })}>Volver a la biblioteca</button>
                <button className="danger" type="button" onClick={() => setPendingDelete(work)}>Eliminar</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="stack">
        <h2>Playlists en pausa</h2>
        {pausedPlaylists.length === 0 ? <p className="muted">No hay playlists en pausa.</p> : null}
        <div className="list">
          {pausedPlaylists.map((playlist) => (
            <article className="item" key={playlist.id}>
              <div>
                <strong>{playlist.name}</strong>
                <div className="muted">Playlist</div>
              </div>
              <div className="actions">
                <button className="btn" type="button" onClick={() => void act({ playlistId: playlist.id, action: "restore" })}>Volver a playlists</button>
                <button className="danger" type="button" onClick={() => setPendingPlaylist(playlist)}>Eliminar</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="stack">
        <h2>Historial</h2>
        {log.length === 0 ? <p className="muted">Todavía no hay movimientos.</p> : null}
        <div className="list">
          {log.map((row) => (
            <article className="item" key={row.id}>
              <div>
                <strong>{row.title}</strong>
                <div className="muted">
                  {row.kind === "playlist" ? "Playlist · " : ""}
                  {actionLabel[row.action] ?? row.action}
                  {row.kind === "playlist" ? "" : ` · ${row.artist || "Sin artista"}`}
                  {` · ${row.actor_name || "Alguien"}`}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
