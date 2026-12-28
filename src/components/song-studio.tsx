"use client";

import { FormEvent, useEffect, useState } from "react";

type Memory = {
  idea: string;
  lyrics: string;
  style: string;
  likes: string;
  help: string;
};

type StudioVersion = Memory & { id: string; name: string };
type StudioMessage = { id: string; role: string; body: string };

const empty: Memory = { idea: "", lyrics: "", style: "", likes: "", help: "" };

export function SongStudio({ workId }: { workId: string }) {
  const [memory, setMemory] = useState<Memory>(empty);
  const [versions, setVersions] = useState<StudioVersion[]>([]);
  const [messages, setMessages] = useState<StudioMessage[]>([]);
  const [versionName, setVersionName] = useState("");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function apply(data: { memory?: Memory; versions?: StudioVersion[]; messages?: StudioMessage[] }) {
    if (data.memory) setMemory(data.memory);
    if (data.versions) setVersions(data.versions);
    if (data.messages) setMessages(data.messages);
  }

  async function load() {
    const response = await fetch(`/api/works/${workId}/studio`);
    if (!response.ok) return;
    apply((await response.json()) as { memory: Memory; versions: StudioVersion[]; messages: StudioMessage[] });
  }

  useEffect(() => {
    void load();
  }, [workId]);

  async function saveMemory(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const response = await fetch(`/api/works/${workId}/studio`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(memory),
    });
    const data = (await response.json()) as { error?: string; memory?: Memory; versions?: StudioVersion[]; messages?: StudioMessage[] };
    setBusy(false);
    if (!response.ok) {
      setError(data.error ?? "No se pudo guardar la memoria.");
      return;
    }
    apply(data);
  }

  async function saveVersion(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const saved = await fetch(`/api/works/${workId}/studio`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(memory),
    });
    if (!saved.ok) {
      setBusy(false);
      setError("No se pudo guardar la memoria antes de la versión.");
      return;
    }
    const response = await fetch(`/api/works/${workId}/studio`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "version", name: versionName }),
    });
    const data = (await response.json()) as { error?: string; memory?: Memory; versions?: StudioVersion[]; messages?: StudioMessage[] };
    setBusy(false);
    if (!response.ok) {
      setError(data.error ?? "No se pudo guardar la versión.");
      return;
    }
    setVersionName("");
    apply(data);
  }

  async function restore(versionId: string) {
    setBusy(true);
    setError("");
    const response = await fetch(`/api/works/${workId}/studio`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "restore", versionId }),
    });
    const data = (await response.json()) as { error?: string; memory?: Memory; versions?: StudioVersion[]; messages?: StudioMessage[] };
    setBusy(false);
    if (!response.ok) {
      setError(data.error ?? "No se pudo volver a esa versión.");
      return;
    }
    apply(data);
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const response = await fetch(`/api/works/${workId}/studio`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "message", message: draft }),
    });
    const data = (await response.json()) as { error?: string; memory?: Memory; versions?: StudioVersion[]; messages?: StudioMessage[] };
    setBusy(false);
    if (!response.ok) {
      setError(data.error ?? "No se pudo enviar el mensaje.");
      return;
    }
    setDraft("");
    apply(data);
  }

  return (
    <section className="card stack">
      <h2>Estudio de la canción</h2>
      <p className="muted">Aquí queda la idea, la letra, el estilo, lo que les gusta y dónde necesitan ayuda. Cada versión del texto se puede guardar y volver a abrir.</p>
      <form className="form" onSubmit={saveMemory}>
        <label>
          Idea
          <textarea value={memory.idea} onChange={(event) => setMemory({ ...memory, idea: event.target.value })} rows={3} />
        </label>
        <label>
          Letra
          <textarea value={memory.lyrics} onChange={(event) => setMemory({ ...memory, lyrics: event.target.value })} rows={5} />
        </label>
        <label>
          Estilo
          <input value={memory.style} onChange={(event) => setMemory({ ...memory, style: event.target.value })} placeholder="Rock latino, blues…" />
        </label>
        <label>
          Lo que nos gusta
          <textarea value={memory.likes} onChange={(event) => setMemory({ ...memory, likes: event.target.value })} rows={3} />
        </label>
        <label>
          Dónde necesitamos ayuda
          <textarea value={memory.help} onChange={(event) => setMemory({ ...memory, help: event.target.value })} rows={3} />
        </label>
        <button className="btn" type="submit" disabled={busy}>Guardar memoria</button>
      </form>
      <form className="form" onSubmit={saveVersion}>
        <label>
          Nombre de esta versión
          <input value={versionName} onChange={(event) => setVersionName(event.target.value)} placeholder="Letra del ensayo" />
        </label>
        <button className="btn" type="submit" disabled={busy}>Guardar esta versión</button>
      </form>
      {versions.length > 0 ? (
        <div className="list">
          {versions.map((version) => (
            <article className="item" key={version.id}>
              <div>
                <strong>{version.name}</strong>
                <div className="muted">{version.style || "Sin estilo"}{version.idea ? ` · ${version.idea.slice(0, 80)}` : ""}</div>
              </div>
              <button className="ghost" type="button" disabled={busy} onClick={() => void restore(version.id)}>Volver a esta versión</button>
            </article>
          ))}
        </div>
      ) : null}
      <div className="studio-thread">
        {messages.map((message) => (
          <p key={message.id} className={message.role === "studio" ? "studio-reply" : "studio-user"}>
            <strong>{message.role === "studio" ? "Estudio" : "Tú"}</strong>
            {message.body}
          </p>
        ))}
      </div>
      <form className="form" onSubmit={sendMessage}>
        <label>
          Hablar con el estudio
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            placeholder="Idea: una canción de ruta. Letra: el primer verso…"
          />
        </label>
        <button className="btn" type="submit" disabled={busy || !draft.trim()}>Enviar</button>
      </form>
      {error ? <p className="muted">{error}</p> : null}
    </section>
  );
}
