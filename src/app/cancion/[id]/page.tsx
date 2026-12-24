"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { usePlayer } from "@/components/player";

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
  notes: string;
  is_sample: boolean;
  versions: Version[];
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

  async function load() {
    const response = await fetch(`/api/works/${params.id}`);
    if (!response.ok) {
      setWork(null);
      return;
    }
    const data = (await response.json()) as { work: Work };
    setWork(data.work);
  }

  useEffect(() => {
    void load();
  }, [params.id]);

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
        <p className="muted">{work.artist || "Sin artista"}</p>
        {work.notes ? <p>{work.notes}</p> : null}
      </div>

      <form className="card form" onSubmit={upload}>
        <h2>Subir una versión</h2>
        <p className="muted">Demo, ensayo, acústica, en vivo u otra toma de esta misma canción.</p>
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
