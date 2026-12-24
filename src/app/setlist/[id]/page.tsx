"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

type Item = {
  id: string;
  version_id: string;
  version_name: string;
  work_title: string;
  stage_note: string;
};

type Version = { id: string; name: string; work_title: string };

export default function SetlistPage() {
  const params = useParams<{ id: string }>();
  const [name, setName] = useState("");
  const [venue, setVenue] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [versionId, setVersionId] = useState("");
  const [stageNote, setStageNote] = useState("");

  async function load() {
    const [setlistResponse, versionsResponse] = await Promise.all([
      fetch(`/api/setlists/${params.id}`),
      fetch("/api/versions"),
    ]);
    const setlistData = (await setlistResponse.json()) as {
      setlist?: { name: string; venue: string; notes: string; items: Item[] };
    };
    const versionsData = (await versionsResponse.json()) as { versions: Version[] };
    if (setlistData.setlist) {
      setName(setlistData.setlist.name);
      setVenue(setlistData.setlist.venue);
      setNotes(setlistData.setlist.notes);
      setItems(setlistData.setlist.items);
    }
    setVersions(versionsData.versions);
    setVersionId((current) => current || versionsData.versions[0]?.id || "");
  }

  useEffect(() => {
    void load();
  }, [params.id]);

  async function act(body: Record<string, unknown>) {
    await fetch(`/api/setlists/${params.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    await load();
  }

  return (
    <div className="stack">
      <div>
        <Link className="muted" href="/setlists">Setlists</Link>
        <h1>{name || "Setlist"}</h1>
        <p className="muted">{venue || "Sin lugar"}</p>
        {notes ? <p>{notes}</p> : null}
      </div>
      <Link className="btn" href={`/setlist/${params.id}/vivo`}>Abrir modo en vivo</Link>
      <div className="card form">
        <label>
          Versión
          <select value={versionId} onChange={(event) => setVersionId(event.target.value)}>
            {versions.map((version) => (
              <option key={version.id} value={version.id}>
                {version.work_title} · {version.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Nota de escenario
          <input value={stageNote} onChange={(event) => setStageNote(event.target.value)} placeholder="Entrada, tono, corte" />
        </label>
        <button
          className="ghost"
          type="button"
          onClick={() => {
            void act({ versionId, stageNote });
            setStageNote("");
          }}
        >
          Agregar al setlist
        </button>
      </div>
      <div className="list">
        {items.map((item, index) => (
          <article className="item" key={item.id}>
            <div>
              <strong>{index + 1}. {item.work_title}</strong>
              <div className="muted">{item.version_name}</div>
              {item.stage_note ? <p>{item.stage_note}</p> : null}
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
