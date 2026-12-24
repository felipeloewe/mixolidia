"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { usePlayer } from "@/components/player";

type Work = {
  id: string;
  title: string;
  artist: string;
  is_sample: boolean;
  version_count: number;
  latest_version_id: string | null;
  latest_version_name: string | null;
};

export default function LibraryPage() {
  const player = usePlayer();
  const [works, setWorks] = useState<Work[]>([]);
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [error, setError] = useState("");

  async function load(q = query) {
    const response = await fetch(`/api/works?q=${encodeURIComponent(q)}`);
    const data = (await response.json()) as { works: Work[] };
    setWorks(data.works);
  }

  useEffect(() => {
    void load("");
  }, []);

  async function createWork(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/works", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, artist }),
    });
    const data = (await response.json()) as { id?: string; error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo crear la canción.");
      return;
    }
    setTitle("");
    setArtist("");
    await load();
  }

  return (
    <div className="stack">
      <div className="notice">
        Las canciones marcadas como ejemplo traen un tono corto para probar el reproductor. Súbelas de nuevo con tus propias grabaciones.
      </div>
      <form className="card form" onSubmit={createWork}>
        <h2>Nueva canción</h2>
        <label>
          Título
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Nombre de la obra" />
        </label>
        <label>
          Artista o proyecto
          <input value={artist} onChange={(event) => setArtist(event.target.value)} placeholder="Opcional" />
        </label>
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
        <button className="ghost" type="button" onClick={() => void load(query)}>Buscar</button>
      </div>

      <div className="list">
        {works.map((work) => (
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
              <button
                className="btn"
                type="button"
                disabled={!work.latest_version_id}
                onClick={() => {
                  if (!work.latest_version_id || !work.latest_version_name) return;
                  player.playQueue([
                    {
                      versionId: work.latest_version_id,
                      title: work.title,
                      versionName: work.latest_version_name,
                      artist: work.artist,
                    },
                  ]);
                }}
              >
                Escuchar
              </button>
              <Link className="ghost" href={`/cancion/${work.id}`}>Versiones</Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
