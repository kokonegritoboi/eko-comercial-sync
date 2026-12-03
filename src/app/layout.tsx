import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EKO — Comercial Sincronizado (TV + Controles)",
  description: "Experiencia sincronizada de comercial en vivo: pantalla TV + teléfonos como controles y audífonos.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
