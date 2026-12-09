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
  title: "D3KO // Módulo EKO — Experiencia Interactiva 3D",
  description:
    "Entorno interactivo 3D estilo PS2 / Boiler Room para explorar D3KO, el módulo EKO, el comercial oficial y el modelo de exportación digital.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${vt323.variable} ${techMono.variable}`}>
      <body style={{ margin: 0, padding: 0, backgroundColor: "#05080b" }}>{children}</body>
    </html>
  );
}
