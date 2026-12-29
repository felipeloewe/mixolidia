"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { usePlayer } from "@/components/player";
import { DJ_TRANSITIONS, type DjEffect, type DjMix, type DjTransition } from "@/lib/dj-playback";

type Item = {
  id: string;
  version_id: string;
  version_name: string;
  work_title: string;
  work_artist: string;
  duration_seconds: number | null;
  cue_start_seconds: number;
  cue_end_seconds: number | null;
  effect: DjEffect;
  mix_volume: number;
  mix_bass: number;
  mix_mid: number;
  mix_treble: number;
};

type Draft = {
  startMin: string;
  startSec: string;
  endMin: string;
  endSec: string;
  cut: boolean;
  effect: DjEffect;
  volume: number;
  bass: number;
  mid: number;
  treble: number;
};

const effects: { id: DjEffect; label: string }[] = [
  { id: "none", label: "Sin efecto" },
  { id: "echo", label: "Eco" },
  { id: "filter", label: "Filtro" },
  { id: "radio", label: "Radio" },
];

function splitTime(total: number | null) {
  if (total == null || !Number.isFinite(total)) return { min: "", sec: "" };
  const safe = Math.max(0, Math.floor(total));
  return { min: String(Math.floor(safe / 60)), sec: String(safe % 60).padStart(2, "0") };
}

function readSeconds(min: string, sec: string) {
  const minutes = Number(min || "0");
  const seconds = Number(sec || "0");
  if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) return null;
  return Math.max(0, minutes) * 60 + Math.max(0, seconds);
}

export default function DjPlaylistPage() {
  const params = useParams<{ id: string }>();
  const player = usePlayer();
  const [name, setName] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [crossfade, setCrossfade] = useState("4");
  const [transition, setTransition] = useState<DjTransition>("cut");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [ready, setReady] = useState(false);

  async function load() {
    const response = await fetch(`/api/playlists/${params.id}`);
    const data = (await response.json()) as {
      playlist?: { name: string; dj_crossfade_seconds: number; dj_transition: DjTransition; items: Item[] };
      error?: string;
    };
    if (!response.ok || !data.playlist) {
      setError(data.error ?? "No está esa playlist.");
      return;
    }
    setName(data.playlist.name);
    setItems(data.playlist.items);
    setCrossfade(String(data.playlist.dj_crossfade_seconds || 0));
    setTransition(data.playlist.dj_transition || "cut");
    setReady(true);
    const next: Record<string, Draft> = {};
    for (const item of data.playlist.items) {
      const start = splitTime(item.cue_start_seconds || 0);
      const end = splitTime(item.cue_end_seconds);
      next[item.id] = {
        startMin: start.min || "0",
        startSec: start.sec || "00",
        endMin: end.min,
        endSec: end.sec,
        cut: item.cue_end_seconds != null,
        effect: item.effect || "none",
        volume: Number(item.mix_volume ?? 1),
        bass: Number(item.mix_bass ?? 0),
        mid: Number(item.mix_mid ?? 0),
        treble: Number(item.mix_treble ?? 0),
      };
    }
    setDrafts(next);
  }

  useEffect(() => {
    void load();
  }, [params.id]);

  function update(id: string, patch: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
    setSaved("");
  }

  function updateMix(id: string, index: number, patch: Partial<DjMix>) {
    const current = drafts[id];
    if (!current) return;
    const next = { ...current, ...patch };
    update(id, patch);
    player.setDjMix(index, {
      volume: next.volume,
      bass: next.bass,
      mid: next.mid,
      treble: next.treble,
    });
  }

  function cues() {
    return items.map((item) => {
      const draft = drafts[item.id];
      const cueStart = readSeconds(draft?.startMin ?? "0", draft?.startSec ?? "0") ?? 0;
      const cueEnd = draft?.cut ? readSeconds(draft.endMin, draft.endSec) : null;
      return {
        id: item.id,
        cueStart,
        cueEnd,
        effect: draft?.effect ?? "none",
        volume: draft?.volume ?? 1,
        bass: draft?.bass ?? 0,
        mid: draft?.mid ?? 0,
        treble: draft?.treble ?? 0,
      };
    });
  }

  async function save() {
    setError("");
    setSaved("");
    const response = await fetch(`/api/playlists/${params.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "dj",
        transition,
        crossfade: transition === "cut" ? 0 : Number(crossfade),
        cues: cues(),
      }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo guardar el mix.");
      return false;
    }
    setSaved("Mix guardado.");
    await load();
    return true;
  }

  async function playMix() {
    const ok = await save();
    if (!ok) return;
    player.playDj(
      items.map((item) => {
        const draft = drafts[item.id];
        return {
          versionId: item.version_id,
          title: item.work_title,
          versionName: item.version_name,
          artist: item.work_artist,
          cueStart: readSeconds(draft?.startMin ?? "0", draft?.startSec ?? "0") ?? 0,
          cueEnd: draft?.cut ? readSeconds(draft.endMin, draft.endSec) : null,
          effect: draft?.effect ?? "none",
          mix: {
            volume: draft?.volume ?? 1,
            bass: draft?.bass ?? 0,
            mid: draft?.mid ?? 0,
            treble: draft?.treble ?? 0,
          },
        };
      }),
      transition === "cut" ? 0 : Number(crossfade) || 0,
      transition,
    );
  }

  return (
    <div className="stack">
      <div>
        <Link className="muted" href={`/playlist/${params.id}`}>Volver a la playlist</Link>
        <h1>Opción DJ</h1>
        <p className="muted">{name || "Playlist"}. Se usa la playlist ya armada. El mix trabaja con las versiones que tienen archivo.</p>
      </div>
      {error ? <p className="muted">{error}</p> : null}
      {saved ? <p className="muted">{saved}</p> : null}
      <section className="card form">
        <label>
          Transición entre temas
          <select
            value={transition}
            disabled={!ready}
            onChange={(event) => {
              const next = event.target.value as DjTransition;
              setTransition(next);
              if (next !== "cut" && Number(crossfade) < 1) setCrossfade("4");
              setSaved("");
            }}
          >
            {DJ_TRANSITIONS.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
        {transition === "cut" ? (
          <p className="muted">El tema siguiente entra apenas termina o se corta el anterior.</p>
        ) : (
          <label>
            Duración de la transición, en segundos
            <input
              type="number"
              min={1}
              max={12}
              step={1}
              value={crossfade}
              disabled={!ready}
              onChange={(event) => {
                setCrossfade(event.target.value);
                setSaved("");
              }}
            />
          </label>
        )}
        <p className="muted">
          {transition === "crossfade"
            ? "El tema que sale baja mientras el siguiente ya está entrando."
            : transition === "fade"
              ? "El tema baja hasta el silencio y después entra el siguiente, también de a poco."
              : transition === "echo"
                ? "El tema se va con un eco y el siguiente entra encima de esa cola."
                : "Si cortas un tema, el resto queda en silencio."}
        </p>
        <div className="row">
          <button className="btn" type="button" disabled={!ready || items.length === 0} onClick={() => void playMix()}>Escuchar mix DJ</button>
          <button className="ghost" type="button" disabled={!ready} onClick={() => void save()}>Guardar mix</button>
        </div>
      </section>
      <div className="list">
        {items.map((item, index) => {
          const draft = drafts[item.id];
          if (!draft) return null;
          return (
            <article className="card form" key={item.id}>
              <strong>{index + 1}. {item.work_title}</strong>
              <div className="muted">
                {item.version_name}
                {item.duration_seconds ? ` · ${Math.floor(item.duration_seconds / 60)}:${String(item.duration_seconds % 60).padStart(2, "0")}` : ""}
              </div>
              <div className="dj-times">
                <label>
                  Desde minuto
                  <input value={draft.startMin} inputMode="numeric" disabled={!ready} onChange={(event) => update(item.id, { startMin: event.target.value })} />
                </label>
                <label>
                  Segundo
                  <input value={draft.startSec} inputMode="numeric" disabled={!ready} onChange={(event) => update(item.id, { startSec: event.target.value })} />
                </label>
              </div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.cut}
                  disabled={!ready}
                  onChange={(event) => update(item.id, { cut: event.target.checked, endMin: draft.endMin || "0", endSec: draft.endSec || "01" })}
                />
                Cortar y silenciar el resto
              </label>
              {draft.cut ? (
                <div className="dj-times">
                  <label>
                    Cortar en minuto
                    <input value={draft.endMin} inputMode="numeric" disabled={!ready} onChange={(event) => update(item.id, { endMin: event.target.value })} />
                  </label>
                  <label>
                    Segundo
                    <input value={draft.endSec} inputMode="numeric" disabled={!ready} onChange={(event) => update(item.id, { endSec: event.target.value })} />
                  </label>
                </div>
              ) : null}
              <label>
                Efecto
                <select value={draft.effect} disabled={!ready} onChange={(event) => update(item.id, { effect: event.target.value as DjEffect })}>
                  {effects.map((effect) => (
                    <option key={effect.id} value={effect.id}>{effect.label}</option>
                  ))}
                </select>
              </label>
              <div className="mixer">
                <label>
                  Volumen <output>{Math.round(draft.volume * 100)}%</output>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    step={1}
                    aria-label={`Volumen de ${item.work_title}`}
                    value={Math.round(draft.volume * 100)}
                    disabled={!ready}
                    onChange={(event) => updateMix(item.id, index, { volume: Number(event.target.value) / 100 })}
                  />
                </label>
                <label>
                  Graves <output>{draft.bass > 0 ? `+${draft.bass}` : draft.bass} dB</output>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    aria-label={`Graves de ${item.work_title}`}
                    value={draft.bass}
                    disabled={!ready}
                    onChange={(event) => updateMix(item.id, index, { bass: Number(event.target.value) })}
                  />
                </label>
                <label>
                  Medios <output>{draft.mid > 0 ? `+${draft.mid}` : draft.mid} dB</output>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    aria-label={`Medios de ${item.work_title}`}
                    value={draft.mid}
                    disabled={!ready}
                    onChange={(event) => updateMix(item.id, index, { mid: Number(event.target.value) })}
                  />
                </label>
                <label>
                  Agudos <output>{draft.treble > 0 ? `+${draft.treble}` : draft.treble} dB</output>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    aria-label={`Agudos de ${item.work_title}`}
                    value={draft.treble}
                    disabled={!ready}
                    onChange={(event) => updateMix(item.id, index, { treble: Number(event.target.value) })}
                  />
                </label>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
