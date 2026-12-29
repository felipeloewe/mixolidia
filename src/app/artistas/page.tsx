"use client";

import { FormEvent, useEffect, useState } from "react";

type Style = { id: string; name: string };
type Artist = { id: string; name: string; style_names: string };

export default function ArtistsPage() {
  const [styles, setStyles] = useState<Style[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [filterStyle, setFilterStyle] = useState("");
  const [name, setName] = useState("");
  const [styleIds, setStyleIds] = useState<string[]>([]);
  const [error, setError] = useState("");

  async function load(styleId = filterStyle) {
    const [styleResponse, artistResponse] = await Promise.all([
      fetch("/api/styles"),
      fetch(`/api/artists?style=${encodeURIComponent(styleId)}`),
    ]);
    const styleData = (await styleResponse.json()) as { styles: Style[] };
    const artistData = (await artistResponse.json()) as { artists: Artist[] };
    setStyles(styleData.styles);
    setArtists(artistData.artists);
  }

  useEffect(() => {
    void load("");
  }, []);

  function toggleStyle(id: string) {
    setStyleIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function createArtist(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/artists", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, styleIds }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo crear el artista.");
      return;
    }
    setName("");
    setStyleIds([]);
    await load();
  }

  return (
    <div className="stack">
      <form className="card form" onSubmit={createArtist}>
        <h2>Nuevo artista</h2>
        <p className="muted">Después podrás elegirlo al subir una canción.</p>
        <label>
          Nombre
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Nombre del artista" />
        </label>
        <fieldset className="checks">
          <legend>Estilos</legend>
          {styles.map((style) => (
            <label key={style.id} className="check">
              <input
                type="checkbox"
                checked={styleIds.includes(style.id)}
                onChange={() => toggleStyle(style.id)}
              />
              {style.name}
            </label>
          ))}
        </fieldset>
        {error ? <p className="muted">{error}</p> : null}
        <button className="btn" type="submit">Guardar artista</button>
      </form>

      <label>
        Estilo de música
        <select
          value={filterStyle}
          onChange={(event) => {
            const next = event.target.value;
            setFilterStyle(next);
            void load(next);
          }}
        >
          <option value="">Todos los estilos</option>
          {styles.map((style) => (
            <option key={style.id} value={style.id}>{style.name}</option>
          ))}
        </select>
      </label>

      <div className="list">
        {artists.map((artist) => (
          <article className="item" key={artist.id}>
            <div>
              <strong>{artist.name}</strong>
              <div className="muted">{artist.style_names || "Sin estilo"}</div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
