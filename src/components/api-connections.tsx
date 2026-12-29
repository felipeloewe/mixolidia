"use client";

import { FormEvent, useEffect, useState } from "react";

type Status = {
  canEdit: boolean;
  musicAi: { configured: boolean; hint: string };
  aiode: { configured: boolean; hint: string };
  error?: string;
};

export function ApiConnections({ endpoint, title }: { endpoint: string; title: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [musicAiKey, setMusicAiKey] = useState("");
  const [aiodeKey, setAiodeKey] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function load() {
    const response = await fetch(endpoint);
    const data = (await response.json()) as Status;
    if (!response.ok) {
      setError(data.error ?? "No se pudieron cargar las conexiones.");
      return;
    }
    setStatus(data);
  }

  useEffect(() => {
    void load();
  }, [endpoint]);

  async function save(body: Record<string, string | boolean>) {
    setError("");
    setSaved("");
    const response = await fetch(endpoint, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as Status;
    if (!response.ok) {
      setError(data.error ?? "No se pudo guardar la conexión.");
      return;
    }
    setStatus(data);
    setMusicAiKey("");
    setAiodeKey("");
    setSaved("Conexión guardada. Los integrantes de este espacio usan el mismo servicio.");
  }

  if (!status) return <p className="muted">{error || "Cargando conexiones…"}</p>;

  return (
    <section className="card stack">
      <h2>{title}</h2>
      <p className="muted">
        Music AI y Aiode quedan en este espacio. Quienes lo comparten usan la misma conexión, y no se mezcla con otro workflow, banda o cuenta.
      </p>
      <p className="muted">
        Si todavía no tienes el servicio, créalo y copia la clave.
        {" "}
        <a href="https://music.ai/dash/auth/signup" target="_blank" rel="noopener noreferrer">Crear cuenta en Music AI</a>
        {" · "}
        <a href="https://music.ai/pricing/" target="_blank" rel="noopener noreferrer">Planes de Music AI</a>
        {" · "}
        <a href="https://build.aiode.com/app/signup" target="_blank" rel="noopener noreferrer">Crear cuenta en Aiode</a>
        {" · "}
        <a href="https://build.aiode.com/#pricing" target="_blank" rel="noopener noreferrer">Planes de Aiode</a>
      </p>
      {error ? <p className="muted">{error}</p> : null}
      {saved ? <p className="muted">{saved}</p> : null}
      <p className="muted">
        Music AI: {status.musicAi.configured ? `conectada ${status.musicAi.hint}` : "sin conexión"}
      </p>
      <p className="muted">
        Aiode: {status.aiode.configured ? `conectada ${status.aiode.hint}` : "sin conexión"}
      </p>
      {status.canEdit ? (
        <form
          className="form"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void save({ musicAiKey, aiodeKey });
          }}
        >
          <label>
            Clave de Music AI
            <input
              type="password"
              autoComplete="off"
              value={musicAiKey}
              onChange={(event) => setMusicAiKey(event.target.value)}
              placeholder={status.musicAi.configured ? "Dejar en blanco para no cambiarla" : "Clave de este espacio"}
            />
          </label>
          <label>
            Clave de Aiode
            <input
              type="password"
              autoComplete="off"
              value={aiodeKey}
              onChange={(event) => setAiodeKey(event.target.value)}
              placeholder={status.aiode.configured ? "Dejar en blanco para no cambiarla" : "Clave de este espacio"}
            />
          </label>
          <button className="btn" type="submit" disabled={musicAiKey.trim() === "" && aiodeKey.trim() === ""}>Guardar conexiones</button>
          <div className="row">
            {status.musicAi.configured ? (
              <button className="ghost" type="button" onClick={() => void save({ clearMusicAi: true })}>Quitar Music AI</button>
            ) : null}
            {status.aiode.configured ? (
              <button className="ghost" type="button" onClick={() => void save({ clearAiode: true })}>Quitar Aiode</button>
            ) : null}
          </div>
        </form>
      ) : (
        <p className="muted">Un admin de este espacio carga las claves. Tú usas la conexión ya guardada.</p>
      )}
    </section>
  );
}
