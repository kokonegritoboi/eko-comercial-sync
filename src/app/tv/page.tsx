"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { calibrateClock, getServerNow } from "@/lib/syncClock";
import { connectRoomTransport } from "@/lib/roomTransport";
import type { PeerPresence, SyncCommand } from "@/lib/types";

const LEAD_TIME_MS = 2500;
const DEMO_DURATION_SEC = 45;

function TvScreenInner() {
  const searchParams = useSearchParams();
  const roomCode = (searchParams.get("room") || "EKO-LIVE").toUpperCase();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const transportRef = useRef<ReturnType<typeof connectRoomTransport> | null>(null);
  const startTimerRef = useRef<number | null>(null);

  const [clientId] = useState(() => `tv-${Math.random().toString(36).slice(2, 8)}`);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [rttMs, setRttMs] = useState(0);
  const [transportMode, setTransportMode] = useState<"supabase" | "local-fallback">("local-fallback");
  const [peers, setPeers] = useState<PeerPresence[]>([]);
  const [origin, setOrigin] = useState("");
  const [videoMissing, setVideoMissing] = useState(false);

  const [status, setStatus] = useState<"idle" | "countdown" | "playing" | "paused">("idle");
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [startAtServerMs, setStartAtServerMs] = useState<number | null>(null);
  const [mediaOffsetSec, setMediaOffsetSec] = useState(0);
  const [demoClockSec, setDemoClockSec] = useState(0);
  const [reactions, setReactions] = useState<Array<{ id: string; emoji: string; senderName: string }>>([]);

  useEffect(() => {
    setOrigin(window.location.origin);
    calibrateClock(5).then(({ offsetMs, rttMs: rtt }) => {
      setClockOffsetMs(offsetMs);
      setRttMs(rtt);
    });
  }, []);

  const controlUrl = useMemo(() => {
    if (!origin) return "";
    return `${origin}/control?room=${encodeURIComponent(roomCode)}`;
  }, [origin, roomCode]);

  const phonePeers = useMemo(() => peers.filter((p) => p.role === "control"), [peers]);
  const readyPhones = useMemo(() => phonePeers.filter((p) => p.ready).length, [phonePeers]);
  const unfocusedPhones = useMemo(() => phonePeers.filter((p) => !p.focusActive).length, [phonePeers]);

  const clearScheduledStart = () => {
    if (startTimerRef.current !== null) {
      window.clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
  };

  const triggerPlay = useCallback(async () => {
    clearScheduledStart();
    const nowServer = getServerNow(clockOffsetMs);
    const targetStart = nowServer + LEAD_TIME_MS;
    const currentOffset = videoRef.current && !videoMissing ? videoRef.current.currentTime : mediaOffsetSec;

    setStartAtServerMs(targetStart);
    setMediaOffsetSec(currentOffset);
    setStatus("countdown");

    await transportRef.current?.sendCommand({
      type: "PLAY_AT",
      startAtServerMs: targetStart,
      mediaOffsetSec: currentOffset,
      sentAtServerMs: nowServer,
    });

    const delay = Math.max(0, targetStart - getServerNow(clockOffsetMs));
    startTimerRef.current = window.setTimeout(() => {
      setStatus("playing");
      setCountdownSec(null);
      if (videoRef.current && !videoMissing) {
        videoRef.current.currentTime = currentOffset;
        videoRef.current.play().catch(() => {});
      }
    }, delay);
  }, [clockOffsetMs, mediaOffsetSec, videoMissing]);

  const triggerPause = useCallback(async () => {
    clearScheduledStart();
    const nowServer = getServerNow(clockOffsetMs);
    let currentOffset = demoClockSec;
    if (videoRef.current && !videoMissing) {
      videoRef.current.pause();
      currentOffset = videoRef.current.currentTime;
    }
    setStatus("paused");
    setCountdownSec(null);
    setMediaOffsetSec(currentOffset);
    setStartAtServerMs(null);

    await transportRef.current?.sendCommand({
      type: "PAUSE",
      mediaOffsetSec: currentOffset,
      sentAtServerMs: nowServer,
    });
  }, [clockOffsetMs, demoClockSec, videoMissing]);

  const triggerReset = useCallback(async () => {
    clearScheduledStart();
    const nowServer = getServerNow(clockOffsetMs);
    if (videoRef.current && !videoMissing) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
    setStatus("idle");
    setCountdownSec(null);
    setMediaOffsetSec(0);
    setDemoClockSec(0);
    setStartAtServerMs(null);

    await transportRef.current?.sendCommand({
      type: "RESET",
      sentAtServerMs: nowServer,
    });
  }, [clockOffsetMs, videoMissing]);

  const stateRef = useRef({ status, startAtServerMs, mediaOffsetSec, clockOffsetMs });
  stateRef.current = { status, startAtServerMs, mediaOffsetSec, clockOffsetMs };

  const actionsRef = useRef({ triggerPlay, triggerPause, triggerReset });
  actionsRef.current = { triggerPlay, triggerPause, triggerReset };

  useEffect(() => {
    const self: PeerPresence = {
      clientId,
      name: "Pantalla TV",
      role: "tv",
      ready: true,
      focusActive: true,
      latencyMs: rttMs,
      joinedAt: Date.now(),
    };

    const transport = connectRoomTransport(roomCode, self, {
      onModeChange: setTransportMode,
      onPeersChange: setPeers,
      onCommand: (cmd: SyncCommand) => {
        if (cmd.type === "REQUEST_STATE") {
          const cur = stateRef.current;
          if ((cur.status === "playing" || cur.status === "countdown") && cur.startAtServerMs) {
            transport.sendCommand({
              type: "PLAY_AT",
              startAtServerMs: cur.startAtServerMs,
              mediaOffsetSec: cur.mediaOffsetSec,
              sentAtServerMs: getServerNow(cur.clockOffsetMs),
            });
          } else if (cur.status === "paused") {
            transport.sendCommand({
              type: "PAUSE",
              mediaOffsetSec: cur.mediaOffsetSec,
              sentAtServerMs: getServerNow(cur.clockOffsetMs),
            });
          }
        } else if (cmd.type === "REMOTE_CONTROL") {
          if (cmd.action === "PLAY") actionsRef.current.triggerPlay();
          if (cmd.action === "PAUSE") actionsRef.current.triggerPause();
          if (cmd.action === "RESET") actionsRef.current.triggerReset();
        } else if (cmd.type === "REACTION") {
          setReactions((prev) => [...prev.slice(-5), { id: cmd.id, emoji: cmd.emoji, senderName: cmd.senderName }]);
          window.setTimeout(() => {
            setReactions((prev) => prev.filter((r) => r.id !== cmd.id));
          }, 2600);
        }
      },
    });

    transportRef.current = transport;
    return () => {
      clearScheduledStart();
      transport.disconnect();
    };
  }, [clientId, roomCode, rttMs]);

  useEffect(() => {
    if (status !== "countdown" && status !== "playing") return;
    const interval = window.setInterval(() => {
      if (!startAtServerMs) return;
      const nowServer = getServerNow(clockOffsetMs);
      if (status === "countdown") {
        const remaining = Math.max(0, (startAtServerMs - nowServer) / 1000);
        setCountdownSec(Number(remaining.toFixed(1)));
      } else if (status === "playing") {
        const elapsed = Math.max(0, (nowServer - startAtServerMs) / 1000) + mediaOffsetSec;
        setDemoClockSec(Math.min(DEMO_DURATION_SEC, elapsed));
      }
    }, 60);
    return () => window.clearInterval(interval);
  }, [status, startAtServerMs, clockOffsetMs, mediaOffsetSec]);

  return (
    <main className="shell">
      <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span className="pill">SALA <strong>{roomCode}</strong></span>
          <span className="pill">Controles conectados: <strong>{phonePeers.length}</strong> ({readyPhones} listos)</span>
          {unfocusedPhones > 0 && (
            <span className="pill" style={{ borderColor: "var(--danger)", color: "var(--danger)" }}>
              {unfocusedPhones} salieron de la app
            </span>
          )}
          <span className="pill">
            Red: <strong>{transportMode === "supabase" ? "Supabase Realtime" : "Modo Local"}</strong> · RTT {rttMs} ms
          </span>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-primary" onClick={triggerPlay} disabled={status === "playing" || status === "countdown"}>
            Play sincronizado
          </button>
          <button className="btn" onClick={triggerPause} disabled={status !== "playing" && status !== "countdown"}>
            Pausar
          </button>
          <button className="btn" onClick={triggerReset}>Reiniciar</button>
        </div>
      </header>

      <section style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 280px", gap: 16, flex: 1 }}>
        <div className="card" style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", minHeight: 420, overflow: "hidden", padding: 0 }}>
          {!videoMissing ? (
            <video
              ref={videoRef}
              src="/media/comercial-tv.mp4"
              playsInline
              preload="auto"
              onError={() => setVideoMissing(true)}
              style={{ width: "100%", height: "100%", objectFit: "contain", background: "#000" }}
            />
          ) : (
            <div style={{ textAlign: "center", padding: 32, display: "grid", gap: 12 }}>
              <span className="pill" style={{ margin: "0 auto" }}>Modo Prueba activo (sin /public/media/comercial-tv.mp4)</span>
              <h2 style={{ fontSize: "3.2rem", fontVariantNumeric: "tabular-nums" }}>{demoClockSec.toFixed(2)}s</h2>
              <p className="muted" style={{ maxWidth: 460 }}>
                {demoClockSec >= 15
                  ? "DROP ACTIVO — En los audífonos suena el beat fuerte sincronizado."
                  : "INTRO — Sube tu video en public/media/comercial-tv.mp4 para reemplazar este monitor."}
              </p>
            </div>
          )}

          {status === "countdown" && countdownSec !== null && (
            <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.72)", display: "grid", placeItems: "center" }}>
              <div style={{ textAlign: "center" }}>
                <p className="muted" style={{ fontSize: "1rem", letterSpacing: 2 }}>SINCRONIZANDO AUDÍFONOS…</p>
                <div style={{ fontSize: "5rem", fontWeight: 800, color: "var(--accent)" }}>{Math.ceil(countdownSec)}</div>
              </div>
            </div>
          )}

          {reactions.length > 0 && (
            <div style={{ position: "absolute", bottom: 16, left: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
              {reactions.map((r) => (
                <span key={r.id} className="pill" style={{ background: "rgba(15,17,22,0.88)" }}>
                  {r.emoji} <strong>{r.senderName}</strong>
                </span>
              ))}
            </div>
          )}
        </div>

        <aside style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <div className="card" style={{ display: "grid", gap: 12, justifyItems: "center", textAlign: "center" }}>
            <p style={{ fontWeight: 700 }}>Escanea para conectar audífonos</p>
            <div style={{ background: "#fff", padding: 12, borderRadius: 12 }}>
              {controlUrl ? <QRCodeSVG value={controlUrl} size={196} /> : <div style={{ width: 196, height: 196 }} />}
            </div>
            <p className="muted" style={{ fontSize: "0.8rem", wordBreak: "break-all" }}>{controlUrl || "Cargando URL…"}</p>
          </div>

          <div className="card" style={{ display: "grid", gap: 10 }}>
            <p style={{ fontWeight: 700, fontSize: "0.95rem" }}>Teléfonos en sala ({phonePeers.length})</p>
            {phonePeers.length === 0 ? (
              <p className="muted" style={{ fontSize: "0.85rem" }}>
                Aún no hay teléfonos conectados. Escanea el QR o abre /control en otra pestaña.
              </p>
            ) : (
              <ul style={{ listStyle: "none", display: "grid", gap: 8 }}>
                {phonePeers.map((p) => (
                  <li key={p.clientId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.85rem", padding: "8px 10px", borderRadius: 10, background: "var(--surface-2)" }}>
                    <span>{p.name}</span>
                    <span style={{ color: !p.focusActive ? "var(--danger)" : p.ready ? "var(--accent)" : "var(--muted)" }}>
                      {!p.focusActive ? "Salió" : p.ready ? "Listo" : "Cargando"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </section>
    </main>
  );
}

export default function TvPage() {
  return (
    <Suspense fallback={<main className="shell"><div className="card">Cargando pantalla TV…</div></main>}>
      <TvScreenInner />
    </Suspense>
  );
}
