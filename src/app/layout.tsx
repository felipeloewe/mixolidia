import type { Metadata, Viewport } from "next";
import { PlayerProvider } from "@/components/player";
import { RegisterSw } from "@/components/register-sw";
import { Shell } from "@/components/shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mixolidia",
  description: "Escucha tu música, guarda versiones propias y arma setlists para tocar en vivo.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Mixolidia", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#14110e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <RegisterSw />
        <PlayerProvider>
          <Shell>{children}</Shell>
        </PlayerProvider>
      </body>
    </html>
  );
}
