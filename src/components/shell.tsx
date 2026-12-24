"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Biblioteca" },
  { href: "/artistas", label: "Artistas" },
  { href: "/estilos", label: "Estilos" },
  { href: "/playlists", label: "Playlists" },
  { href: "/setlists", label: "Setlists" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const live = pathname.includes("/vivo");
  useEffect(() => {
    document.body.classList.toggle("live-mode", live);
    return () => document.body.classList.remove("live-mode");
  }, [live]);
  if (live) return <>{children}</>;
  return (
    <div className="shell">
      <header className="top">
        <div>
          <div className="brand">
            Mixo<span>lidia</span>
          </div>
          <p className="lede">Tu música, tus versiones y el orden del show.</p>
        </div>
      </header>
      <main className="page">{children}</main>
      <nav className="nav">
        {links.map((link) => {
          const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
          return (
            <Link key={link.href} href={link.href} className={active ? "active" : ""}>
              {link.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
