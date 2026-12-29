"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { usePlayer } from "@/components/player";

type Item = {
  version_id: string;
  version_name: string;
  work_title: string;
  work_artist: string;
  stage_note: string;
};

export default function LivePage() {
  const params = useParams<{ id: string }>();
  const player = usePlayer();
  const [name, setName] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    void fetch(`/api/setlists/${params.id}`)
      .then((response) => response.json())
      .then((data: { setlist?: { name: string; items: Item[] } }) => {
        if (!data.setlist) return;
        setName(data.setlist.name);
        setItems(data.setlist.items);
      });
  }, [params.id]);

  useEffect(() => {
    const wake = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<unknown> } };
    void wake.wakeLock?.request("screen").catch(() => undefined);
  }, []);

  const current = items[index];
  const upcoming = items[index + 1];

  function playCurrent() {
    if (!current) return;
    player.playQueue(
      items.map((item) => ({
        versionId: item.version_id,
        title: item.work_title,
        versionName: item.version_name,
        artist: item.work_artist,
      })),
      index,
    );
  }

  return (
    <div className="live">
      <div>
        <Link className="kicker" href={`/setlist/${params.id}`}>Salir del escenario · {name}</Link>
        <div className="kicker">{items.length === 0 ? "Setlist vacío" : `Tema ${index + 1} de ${items.length}`}</div>
      </div>
      <div>
        <h1>{current?.work_title ?? "No hay temas"}</h1>
        <p className="muted">{current ? `Versión ${current.version_name}` : "Agrega canciones al setlist."}</p>
        {current?.stage_note ? <p className="note">{current.stage_note}</p> : null}
        {upcoming ? <p className="muted">Sigue: {upcoming.work_title} · {upcoming.version_name}</p> : <p className="muted">Último tema</p>}
      </div>
      <div className="live-controls">
        <button className="ghost" type="button" disabled={index === 0} onClick={() => setIndex((value) => Math.max(0, value - 1))}>
          Anterior
        </button>
        <button className="btn" type="button" disabled={!current} onClick={playCurrent}>
          Tocar esta versión
        </button>
        <button
          className="ghost"
          type="button"
          disabled={index + 1 >= items.length}
          onClick={() => setIndex((value) => Math.min(items.length - 1, value + 1))}
        >
          Siguiente
        </button>
        <Link className="ghost" href={`/setlist/${params.id}`} style={{ display: "grid", placeItems: "center" }}>
          Volver al setlist
        </Link>
      </div>
    </div>
  );
}
