import type { Metadata } from "next";
import { VT323, Share_Tech_Mono } from "next/font/google";
import "./globals.css";

const vt323 = VT323({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-osd",
});

const techMono = Share_Tech_Mono({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "EKO VHS // TV CRT + Control Remoto Sincronizado",
  description: "Experiencia retro CRT/VHS con sincronización de baja latencia entre pantalla TV y teléfonos como controles.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${vt323.variable} ${techMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
