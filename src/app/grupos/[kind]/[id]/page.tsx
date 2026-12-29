"use client";

import { FormEvent, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ApiConnections } from "@/components/api-connections";

type Member = { id: string; name: string; email: string; role: string };
type Detail = {
  kind: string;
  role: string;
  group: { id: string; name: string };
  members: Member[];
  invites: { id: string; email: string }[];
};

export default function GroupDetailPage() {
  const params = useParams<{ kind: string; id: string }>();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const response = await fetch(`/api/groups/${params.kind}/${params.id}`);
    const data = (await response.json()) as Detail & { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No está ese grupo.");
      return;
    }
    setDetail(data);
  }

  useEffect(() => {
    void load();
  }, [params.kind, params.id]);

  async function post(body: Record<string, string | boolean>) {
    setError("");
    const response = await fetch(`/api/groups/${params.kind}/${params.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) setError(data.error ?? "No se pudo guardar.");
    await load();
  }

  if (!detail) return <p className="muted">{error || "Cargando…"}</p>;
  const admin = detail.role === "admin";

  return (
    <div className="stack">
      <h1 className="group-title">{detail.group.name}</h1>
      <p className="muted">{detail.kind === "workflow" ? "Workflow" : "Banda"} · {admin ? "Eres admin" : "Integrante"}</p>
      {error ? <p className="muted">{error}</p> : null}
      <ApiConnections
        endpoint={`/api/groups/${params.kind}/${params.id}/apis`}
        title="Conexiones de este grupo"
      />
      {admin ? (
        <form className="card form" onSubmit={(event: FormEvent) => { event.preventDefault(); void post({ email }); setEmail(""); }}>
          <h2>Invitar</h2>
          <label>
            Correo de una cuenta ya creada o por crear
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <button className="btn" type="submit">Enviar invitación</button>
        </form>
      ) : null}
      <div className="list">
        {detail.members.map((member) => (
          <article className="item" key={member.id}>
            <div>
              <strong>{member.name}</strong>
              <div className="muted">{member.email} · {member.role === "admin" ? "Admin" : "Integrante"}</div>
            </div>
            {admin ? (
              <div className="actions">
                <button className="ghost" type="button" onClick={() => void post({ userId: member.id, role: member.role === "admin" ? "member" : "admin" })}>
                  {member.role === "admin" ? "Quitar admin" : "Hacer admin"}
                </button>
                <button className="danger" type="button" onClick={() => void post({ userId: member.id, remove: true })}>Sacar</button>
              </div>
            ) : null}
          </article>
        ))}
      </div>
      {detail.invites.length > 0 ? (
        <section className="card">
          <h2>Pendientes</h2>
          {detail.invites.map((invite) => <p key={invite.id}>{invite.email}</p>)}
        </section>
      ) : null}
    </div>
  );
}
