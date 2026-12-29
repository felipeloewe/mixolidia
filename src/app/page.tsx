import { headers } from "next/headers";
import { Landing } from "@/components/landing";
import LibraryPage from "@/components/library-page";
import SetlistLibrary from "@/components/setlist-library";
import { siteKind } from "@/lib/hosts";

export default async function HomePage() {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") || headerStore.get("host") || "";
  if (siteKind(host) === "setlist") return <SetlistLibrary />;
  if (siteKind(host) === "playlist" || siteKind(host) === "karaoke") return <LibraryPage />;
  return <Landing />;
}
