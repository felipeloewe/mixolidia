"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Mode = "login" | "register" | "pin-request" | "pin-verify" | "forgot" | "reset";

export function AuthForm({ mode, token = "" }: { mode: Mode; token?: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [bootstrapCode, setBootstrapCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("email");
    if (fromUrl) setEmail(fromUrl);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const routes: Record<Mode, { url: string; body: Record<string, string> }> = {
      login: { url: "/api/auth/login", body: { email, password } },
      register: { url: "/api/auth/register", body: { name, email, password, bootstrapCode } },
      "pin-request": { url: "/api/auth/pin/request", body: { email } },
      "pin-verify": { url: "/api/auth/pin/verify", body: { email, pin } },
      forgot: { url: "/api/auth/forgot", body: { email } },
      reset: { url: "/api/auth/reset", body: { token, password } },
    };
    const response = await fetch(routes[mode].url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(routes[mode].body),
    });
    const data = (await response.json()) as { error?: string; message?: string; next?: string; status?: string };
    setBusy(false);
    if (!response.ok) {
      setError(data.error ?? "No se pudo completar.");
      return;
    }
    if (data.next) {
      window.location.href = data.next;
      return;
    }
    if (mode === "register") {
      window.location.href = data.status === "active" ? "/entrar" : "/pendiente";
      return;
    }
    if (mode === "pin-request") {
      window.location.href = `/entrar/clave?email=${encodeURIComponent(email)}`;
      return;
    }
    if (mode === "reset") {
      window.location.href = "/entrar";
      return;
    }
    setMessage(data.message ?? "Listo.");
  }

  const titles: Record<Mode, string> = {
    login: "Entrar",
    register: "Crear cuenta",
    "pin-request": "Código de acceso",
    "pin-verify": "Escribe el código",
    forgot: "Olvidé mi clave",
    reset: "Nueva clave",
  };

  return (
    <form className="card form auth-card" onSubmit={submit}>
      <h1>{titles[mode]}</h1>
      {mode === "register" ? (
        <label>
          Nombre
          <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
        </label>
      ) : null}
      {mode !== "reset" && mode !== "pin-verify" ? (
        <label>
          Correo
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
        </label>
      ) : null}
      {mode === "pin-verify" ? (
        <>
          <label>
            Correo
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
          </label>
          <label>
            Código de 6 dígitos
            <input value={pin} onChange={(event) => setPin(event.target.value)} inputMode="numeric" autoComplete="one-time-code" />
          </label>
        </>
      ) : null}
      {mode === "login" || mode === "register" || mode === "reset" ? (
        <label>
          Clave
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} />
        </label>
      ) : null}
      {mode === "register" ? (
        <label>
          Código de superadmin, si lo tienes
          <input value={bootstrapCode} onChange={(event) => setBootstrapCode(event.target.value)} autoComplete="off" />
        </label>
      ) : null}
      {mode === "pin-request" ? <p className="muted">Te enviamos un código a tu correo. Vence en 10 minutos.</p> : null}
      {error ? <p className="muted">{error}</p> : null}
      {message ? <p className="notice">{message}</p> : null}
      <button className="btn" type="submit" disabled={busy}>{busy ? "Enviando…" : titles[mode]}</button>
      <p className="muted">
        {mode === "login" ? <><Link href="/entrar/clave">Entrar con código del correo</Link> · <Link href="/olvide-clave">Olvidé mi clave</Link> · <Link href="/crear-cuenta">Crear cuenta</Link></> : null}
        {mode === "register" ? <Link href="/entrar">Ya tengo cuenta</Link> : null}
        {mode === "pin-request" || mode === "pin-verify" || mode === "forgot" || mode === "reset" ? <Link href="/entrar">Volver a entrar</Link> : null}
      </p>
    </form>
  );
}
