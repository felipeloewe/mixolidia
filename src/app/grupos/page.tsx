"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { siteKind } from "@/lib/hosts";
import { ApiConnections } from "@/components/api-connections";

type Group = { id: string; name: string; role: string };
type Invite = { id: string; kind: string; group_name: string };

export default function GroupsPage() {
  const [workflows, setWorkflows] = useState<Group[]>([]);
  const [bands, setBands] = useState<Group[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [workflowName, setWorkflowName] = useState("");
  const [bandName, setBandName] = useState("");
  const [error, setError] = useState("");
  const [setlistApp, setSetlistApp] = useState(false);

  useEffect(() => {
    setSetlistApp(siteKind(window.location.host) === "setlist");
  }, []);

  async function load() {
    const response = await fetch("/api/groups");
    const data = (await response.json()) as { workflows: Group[]; bands: Group[]; invites: Invite[]; error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudieron cargar los grupos.");
      return;
    }
    setWorkflows(data.workflows);
    setBands(data.bands);
    setInvites(data.invites);
  }

  useEffect(() => {
    void load();
  }, []);

  async function create(kind: "workflow" | "band", name: string) {
    setError("");
    const response = await fetch("/api/groups", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, name }),
    });
    const data = (await response.json()) as { id?: string; error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo crear.");
      return;
    }
    setWorkflowName("");
    setBandName("");
    await load();
  }

  async function answer(id: string, accept: boolean) {
    const response = await fetch(`/api/invites/${id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ accept }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) setError(data.error ?? "No se pudo responder la invitación.");
    await load();
  }

  return (
    <div className="stack">
      <div className="notice">
        {setlistApp
          ? "Un usuario puede estar solo o en un workflow familiar. Quien crea el workflow queda como admin."
          : "Un usuario puede estar solo, en un workflow familiar, en una o más bandas, o en ambos. Quien crea el grupo queda como admin."}
      </div>
      {error ? <p className="muted">{error}</p> : null}
      <ApiConnections endpoint="/api/me/apis" title="Conexiones de tu espacio personal" />
      {invites.length > 0 ? (
        <section className="card stack">
          <h2>Invitaciones</h2>
          {invites.map((invite) => (
            <div className="row" key={invite.id}>
              <span>{invite.kind === "workflow" ? "Workflow" : "Banda"} · {invite.group_name}</span>
              <button className="btn" type="button" onClick={() => void answer(invite.id, true)}>Aceptar</button>
              <button className="ghost" type="button" onClick={() => void answer(invite.id, false)}>Rechazar</button>
            </div>
          ))}
        </section>
      ) : null}
      <form className="card form" onSubmit={(event: FormEvent) => { event.preventDefault(); void create("workflow", workflowName); }}>
        <h2>Workflow</h2>
        <p className="muted">Como un grupo familiar. Puedes pertenecer a uno.</p>
        <label>
          Nombre
          <input value={workflowName} onChange={(event) => setWorkflowName(event.target.value)} />
        </label>
        <button className="btn" type="submit" disabled={workflows.length > 0}>Crear workflow</button>
      </form>
      <div className="list">
        {workflows.map((group) => (
          <article className="item" key={group.id}>
            <div>
              <strong><Link href={`/grupos/workflow/${group.id}`}>{group.name}</Link></strong>
              <div className="muted">{group.role === "admin" ? "Admin" : "Integrante"}</div>
            </div>
          </article>
        ))}
      </div>
      {setlistApp ? null : (
        <>
          <form className="card form" onSubmit={(event: FormEvent) => { event.preventDefault(); void create("band", bandName); }}>
            <h2>Banda</h2>
            <label>
              Nombre
              <input value={bandName} onChange={(event) => setBandName(event.target.value)} />
            </label>
            <button className="btn" type="submit">Crear banda</button>
          </form>
          <div className="list">
            {bands.map((group) => (
              <article className="item" key={group.id}>
                <div>
                  <strong><Link href={`/grupos/band/${group.id}`}>{group.name}</Link></strong>
                  <div className="muted">{group.role === "admin" ? "Admin" : "Integrante"}</div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
