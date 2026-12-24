"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Setlist = {
  id: string;
  name: string;
  venue: string;
  show_date: string | null;
  item_count: number;
};

export default function SetlistsPage() {
  const [setlists, setSetlists] = useState<Setlist[]>([]);
  const [name, setName] = useState("");
  const [venue, setVenue] = useState("");
  const [showDate, setShowDate] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const response = await fetch("/api/setlists");
    const data = (await response.json()) as { setlists: Setlist[] };
    setSetlists(data.setlists);
  }

  useEffect(() => {
    void load();
  }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/setlists", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, venue, showDate }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo crear el setlist.");
      return;
    }
    setName("");
    setVenue("");
    setShowDate("");
    setError("");
    await load();
  }

  return (
    <div className="stack">
      <form className="card form" onSubmit={create}>
        <h2>Nuevo setlist</h2>
        <p className="muted">El orden para tocar. Cada tema lleva la versión que vas a usar esa noche.</p>
        <label>
          Nombre
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Show del sábado" />
        </label>
        <label>
          Lugar
          <input value={venue} onChange={(event) => setVenue(event.target.value)} placeholder="Sala, plaza o ensayo" />
        </label>
        <label>
          Fecha
          <input type="date" value={showDate} onChange={(event) => setShowDate(event.target.value)} />
        </label>
        {error ? <p className="muted">{error}</p> : null}
        <button className="btn" type="submit">Crear setlist</button>
      </form>
      <div className="list">
        {setlists.map((setlist) => (
          <article className="item" key={setlist.id}>
            <div>
              <strong><Link href={`/setlist/${setlist.id}`}>{setlist.name}</Link></strong>
              <div className="muted">
                {setlist.venue || "Sin lugar"}
                {setlist.show_date ? ` · ${String(setlist.show_date).slice(0, 10)}` : ""}
                {` · ${setlist.item_count} temas`}
              </div>
            </div>
            <div className="actions">
              <Link className="ghost" href={`/setlist/${setlist.id}`}>Armar</Link>
              <Link className="btn" href={`/setlist/${setlist.id}/vivo`}>En vivo</Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
