"use client";

import { useEffect, useState } from "react";

type User = { id: string; name: string; email: string; status: string; is_superadmin: boolean | number; setlist_access: boolean | number };
type MemberRow = { id: string; name: string; user_id: string; role: string; user_name: string; email: string };

export default function AdminPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [workflows, setWorkflows] = useState<MemberRow[]>([]);
  const [bands, setBands] = useState<MemberRow[]>([]);
  const [error, setError] = useState("");

  async function load() {
    const [userResponse, groupResponse] = await Promise.all([fetch("/api/admin/users"), fetch("/api/admin/groups")]);
    if (!userResponse.ok) {
      setError("Solo el superadmin puede ver esta página.");
      return;
    }
    const userData = (await userResponse.json()) as { users: User[] };
    const groupData = (await groupResponse.json()) as { workflows: MemberRow[]; bands: MemberRow[] };
    setUsers(userData.users);
    setWorkflows(groupData.workflows);
    setBands(groupData.bands);
  }

  useEffect(() => {
    void load();
  }, []);

  async function userAction(userId: string, body: Record<string, string | boolean>) {
    setError("");
    const response = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId, ...body }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) setError(data.error ?? "No se pudo guardar.");
    await load();
  }

  async function roleAction(kind: string, groupId: string, userId: string, role: string) {
    setError("");
    const response = await fetch("/api/admin/groups", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, groupId, userId, role }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) setError(data.error ?? "No se pudo cambiar el rol.");
    await load();
  }

  function groupBlock(kind: "workflow" | "band", rows: MemberRow[]) {
    const groups = new Map<string, MemberRow[]>();
    for (const row of rows) {
      const list = groups.get(row.id) ?? [];
      list.push(row);
      groups.set(row.id, list);
    }
    return [...groups.entries()].map(([id, members]) => (
      <section className="card stack" key={id}>
        <h3>{members[0]?.name}</h3>
        {members.map((member) => (
          <div className="row" key={`${id}-${member.user_id}`}>
            <span>{member.user_name} · {member.email} · {member.role === "admin" ? "Admin" : "Integrante"}</span>
            <button className="ghost" type="button" onClick={() => void roleAction(kind, id, member.user_id, member.role === "admin" ? "member" : "admin")}>
              {member.role === "admin" ? "Quitar admin" : "Hacer admin"}
            </button>
          </div>
        ))}
      </section>
    ));
  }

  return (
    <div className="stack">
      <h1 className="group-title">Superadmin</h1>
      {error ? <p className="muted">{error}</p> : null}
      <section className="stack">
        <h2>Cuentas</h2>
        {users.map((user) => (
          <article className="item" key={user.id}>
            <div>
              <strong>{user.name}</strong>
              <div className="muted">
                {user.email} · {user.status}
                {user.is_superadmin ? " · superadmin" : ""}
                {user.setlist_access || user.is_superadmin ? " · setlist habilitado" : " · setlist apagado"}
              </div>
            </div>
            <div className="actions">
              {user.status !== "active" ? <button className="btn" type="button" onClick={() => void userAction(user.id, { action: "approve" })}>Aprobar</button> : null}
              {user.status !== "rejected" ? <button className="danger" type="button" onClick={() => void userAction(user.id, { action: "reject" })}>Rechazar</button> : null}
              <button
                className="ghost"
                type="button"
                onClick={() => void userAction(user.id, { setlistAccess: !(user.setlist_access === true || user.setlist_access === 1) })}
              >
                {user.setlist_access === true || user.setlist_access === 1 ? "Quitar setlist" : "Habilitar setlist"}
              </button>
            </div>
          </article>
        ))}
      </section>
      <h2>Workflows</h2>
      {groupBlock("workflow", workflows)}
      {bands.length > 0 ? (
        <>
          <h2>Bandas</h2>
          {groupBlock("band", bands)}
        </>
      ) : null}
    </div>
  );
}
