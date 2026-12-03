"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function HomePage() {
  const router = useRouter();
  const [room, setRoom] = useState("EKO-LIVE");
  const normalizedRoom = (room.trim() || "EKO-LIVE").toUpperCase();

  return (
    <main className="tv-room">
      <div className="crt-cabinet" style={{ maxWidth: 680, gridTemplateColumns: "1fr" }}>
        <div className="crt-bezel-recess">
          <div className="crt-tube" style={{ aspectRatio: "16 / 10" }}>
            <div className="vhs-bluescreen" />
            <div className="vhs-tracking-bars strong" />
            <div className="crt-noise" />
            <div className="crt-scanlines" />
            <div className="crt-glass" />

            <div className="vcr-osd" style={{ pointerEvents: "auto", justifyContent: "space-between" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div className="vcr-text vcr-play-badge">EKO VHS</div>
                <div className="vcr-text vcr-meta" style={{ textAlign: "right" }}>
                  CH 03
                  <br />
                  SP SYNC
                </div>
              </div>

              <div style={{ display: "grid", gap: 12, maxWidth: 420 }}>
                <label style={{ display: "grid", gap: 4 }}>
                  <span className="vcr-text vcr-meta">CANAL / SALA</span>
                  <input
                    className="r-input"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="EKO-LIVE"
                  />
                </label>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <button
                    className="tv-hw-btn primary"
                    onClick={() => router.push(`/tv?room=${encodeURIComponent(normalizedRoom)}`)}
                  >
                    ▶ ENCENDER TV
                  </button>
                  <button
                    className="tv-hw-btn"
                    onClick={() => router.push(`/control?room=${encodeURIComponent(normalizedRoom)}`)}
                  >
                    CONTROL REMOTO
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
