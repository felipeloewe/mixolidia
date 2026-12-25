"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { isAuthPath, siteKind } from "@/lib/hosts";

const links = [
  { href: "/", label: "Biblioteca", localHref: "/biblioteca" },
  { href: "/artistas", label: "Artistas", localHref: "/artistas" },
  { href: "/estilos", label: "Estilos", localHref: "/estilos" },
  { href: "/playlists", label: "Playlists", localHref: "/playlists" },
  { href: "/setlists", label: "Setlists", localHref: "/setlists" },
  { href: "/grupos", label: "Grupos", localHref: "/grupos" },
];

type Me = {
  user: { name: string; is_superadmin: boolean };
  spaces: { kind: string; id: string; name: string }[];
  space: { kind: string; id: string; name: string } | null;
};

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const live = pathname.includes("/vivo");
  const [host, setHost] = useState("");
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    setHost(window.location.host);
  }, []);

  const kind = siteKind(host);
  const publicPage = pathname === "/" && kind !== "playlist" ? true : isAuthPath(pathname) || pathname === "/pendiente";

  useEffect(() => {
    document.body.classList.toggle("live-mode", live);
    return () => document.body.classList.remove("live-mode");
  }, [live]);

  useEffect(() => {
    if (!host || publicPage || live) return;
    void fetch("/api/me").then(async (response) => {
      if (response.status === 401) {
        window.location.href = kind === "local" ? "/entrar" : "https://mixolidia.cl/entrar";
        return;
      }
      const data = (await response.json()) as Me;
      if (data.user && !data.space) {
        window.location.href = "/pendiente";
        return;
      }
      setMe(data);
    });
  }, [host, publicPage, live, kind, pathname]);

  async function changeSpace(value: string) {
    const [spaceKind, id] = value.split(":");
    await fetch("/api/me/space", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: spaceKind, id }),
    });
    window.location.reload();
  }

  async function logout() {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    const data = (await response.json()) as { next?: string };
    window.location.href = data.next || "/";
  }

  if (live) return <>{children}</>;
  if (!host) return <div className="shell"><main className="page">{children}</main></div>;

  if (publicPage) {
    return (
      <div className="shell public-shell">
        <header className="top">
          <div>
            <Link href="/" className="brand">
              Mixo<span>lidia</span>
            </Link>
            <p className="lede">Tu música, tus versiones y el orden del show.</p>
          </div>
        </header>
        <main className="page">{children}</main>
      </div>
    );
  }

  return (
    <div className="shell">
      <header className="top">
        <div>
          <div className="brand">
            Mixo<span>lidia</span>
          </div>
          <p className="lede">Tu música, tus versiones y el orden del show.</p>
        </div>
        <div className="account">
          {me ? <strong>{me.user.name}</strong> : null}
          {me?.spaces?.length ? (
            <select
              aria-label="Espacio"
              value={me.space ? `${me.space.kind}:${me.space.id}` : ""}
              onChange={(event) => void changeSpace(event.target.value)}
            >
              {me.spaces.map((space) => (
                <option key={`${space.kind}:${space.id}`} value={`${space.kind}:${space.id}`}>
                  {space.kind === "user" ? "Personal" : space.kind === "workflow" ? `Workflow · ${space.name}` : `Banda · ${space.name}`}
                </option>
              ))}
            </select>
          ) : null}
          <Link href="/registro">Registro</Link>
          {me?.user.is_superadmin ? <Link href="/admin">Admin</Link> : null}
          <button className="ghost" type="button" onClick={() => void logout()}>Salir</button>
        </div>
      </header>
      <main className="page">{children}</main>
      <nav className="nav">
        {links.map((link) => {
          const href = kind === "playlist" ? link.href : link.localHref;
          const active = href === "/" || href === "/biblioteca"
            ? pathname === "/" || pathname === "/biblioteca"
            : pathname.startsWith(link.href);
          return (
            <Link key={link.href} href={href} className={active ? "active" : ""}>
              {link.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
