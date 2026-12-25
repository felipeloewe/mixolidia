import { headers } from "next/headers";
import { Landing } from "@/components/landing";
import LibraryPage from "@/components/library-page";
import { siteKind } from "@/lib/hosts";

export default async function HomePage() {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") || headerStore.get("host") || "";
  if (siteKind(host) === "playlist") return <LibraryPage />;
  return <Landing />;
}
