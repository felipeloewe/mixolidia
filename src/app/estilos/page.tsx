"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Style = { id: string; name: string; artist_count: number };
type Artist = { id: string; name: string };

export default function StylesPage() {
  const [styles, setStyles] = useState<Style[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function load(styleId = selected) {
    const response = await fetch("/api/styles");
    const data = (await response.json()) as { styles: Style[] };
    setStyles(data.styles);
    const next = styleId || data.styles[0]?.id || "";
    setSelected(next);
    if (!next) {
      setArtists([]);
      return;
    }
    const artistResponse = await fetch(`/api/artists?style=${encodeURIComponent(next)}`);
    const artistData = (await artistResponse.json()) as { artists: Artist[] };
    setArtists(artistData.artists);
  }

  useEffect(() => {
    void load("");
  }, []);

  async function createStyle(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/styles", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = (await response.json()) as { id?: string; error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo crear el estilo.");
      return;
    }
    setName("");
    await load(data.id ?? "");
  }

  return (
    <div className="stack">
      <form className="card form" onSubmit={createStyle}>
        <h2>Nuevo estilo</h2>
        <p className="muted">El estilo queda en el menú de la biblioteca y de los artistas.</p>
        <label>
          Nombre
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Rock de los 90's" />
        </label>
        {error ? <p className="muted">{error}</p> : null}
        <button className="btn" type="submit">Guardar estilo</button>
      </form>

      <label>
        Estilo de música
        <select
          value={selected}
          onChange={(event) => {
            const next = event.target.value;
            setSelected(next);
            void load(next);
          }}
        >
          {styles.map((style) => (
            <option key={style.id} value={style.id}>
              {style.name} · {style.artist_count} {Number(style.artist_count) === 1 ? "artista" : "artistas"}
            </option>
          ))}
        </select>
      </label>

      <div className="list">
        {artists.map((artist) => (
          <article className="item" key={artist.id}>
            <div>
              <strong>{artist.name}</strong>
              <div className="muted">Artista de este estilo</div>
            </div>
            <Link className="ghost" href="/artistas">Ver artistas</Link>
          </article>
        ))}
      </div>
    </div>
  );
}
