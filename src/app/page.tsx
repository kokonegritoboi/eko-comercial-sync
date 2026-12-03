"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function HomePage() {
  const router = useRouter();
  const [room, setRoom] = useState("EKO-LIVE");
  const normalizedRoom = (room.trim() || "EKO-LIVE").toUpperCase();

  return (
    <main className="shell" style={{ justifyContent: "center", maxWidth: 560 }}>
      <div className="card" style={{ display: "grid", gap: 18 }}>
        <div>
          <span className="pill">EKO · Comercial en vivo</span>
          <h1 style={{ fontSize: "1.8rem", marginTop: 12 }}>TV + Teléfonos como Controles</h1>
          <p className="muted" style={{ marginTop: 6, lineHeight: 1.5 }}>
            Abre <strong>TV</strong> en la laptop conectada al proyector y escanea el QR desde los teléfonos para
            escuchar la pista sincronizada con audífonos.
          </p>
        </div>
        <label style={{ display: "grid", gap: 6 }}>
          <span style={{ fontSize: "0.9rem", color: "var(--muted)" }}>Código de sala</span>
          <input className="input" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="EKO-LIVE" />
        </label>
        <div style={{ display: "grid", gap: 10 }}>
          <button
            className="btn btn-primary"
            style={{ padding: "16px 20px", fontSize: "1rem" }}
            onClick={() => router.push(`/tv?room=${encodeURIComponent(normalizedRoom)}`)}
          >
            Abrir como Pantalla / TV
          </button>
          <button
            className="btn"
            style={{ padding: "16px 20px", fontSize: "1rem" }}
            onClick={() => router.push(`/control?room=${encodeURIComponent(normalizedRoom)}`)}
          >
            Abrir como Control / Teléfono
          </button>
        </div>
      </div>
    </main>
  );
}
