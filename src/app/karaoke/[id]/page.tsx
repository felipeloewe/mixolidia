"use client";

import { Suspense, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { KaraokeStage } from "@/components/karaoke-stage";
import { siteKind } from "@/lib/hosts";
import { isKaraokeMode } from "@/lib/karaoke";

function KaraokeSongInner() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const mode = search.get("modo") ?? "pista";

  useEffect(() => {
    if (siteKind(window.location.host) !== "karaoke") {
      window.location.href = `/cancion/${params.id}`;
    }
  }, [params.id]);

  return <KaraokeStage workId={params.id} mode={isKaraokeMode(mode) ? mode : "pista"} />;
}

export default function KaraokeSongPage() {
  return (
    <Suspense fallback={<p className="muted">Cargando karaoke…</p>}>
      <KaraokeSongInner />
    </Suspense>
  );
}
