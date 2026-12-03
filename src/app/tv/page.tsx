"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { calibrateClock, getServerNow } from "@/lib/syncClock";
import { connectRoomTransport } from "@/lib/roomTransport";
import type { PeerPresence, SyncCommand } from "@/lib/types";

const LEAD_TIME_MS = 2500;
const DEMO_DURATION_SEC = 15;

function formatVcrTime(sec: number): string {
  const whole = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(whole / 60)).padStart(2, "0");
  const ss = String(whole % 60).padStart(2, "0");
  return `00:${mm}:${ss}`;
}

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
  const [displayTimeSec, setDisplayTimeSec] = useState(0);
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
    let currentOffset = displayTimeSec;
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
  }, [clockOffsetMs, displayTimeSec, videoMissing]);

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
    setDisplayTimeSec(0);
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
      name: "TV CRT",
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
          setReactions((prev) => [...prev.slice(-4), { id: cmd.id, emoji: cmd.emoji, senderName: cmd.senderName }]);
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
        setCountdownSec(Math.max(0, (startAtServerMs - nowServer) / 1000));
      } else if (status === "playing") {
        if (videoRef.current && !videoMissing) {
          setDisplayTimeSec(videoRef.current.currentTime);
        } else {
          const elapsed = Math.max(0, (nowServer - startAtServerMs) / 1000) + mediaOffsetSec;
          setDisplayTimeSec(Math.min(DEMO_DURATION_SEC, elapsed));
        }
      }
    }, 60);
    return () => window.clearInterval(interval);
  }, [status, startAtServerMs, clockOffsetMs, mediaOffsetSec, videoMissing]);

  const showBlueScreen = status === "idle" || status === "countdown" || videoMissing;

  return (
    <main className="tv-room">
      <div className="crt-cabinet">
        {/* Tubo CRT curvo 4:3 */}
        <div className="crt-bezel-recess">
          <div className="crt-tube">
            {showBlueScreen && <div className="vhs-bluescreen" />}

            {!videoMissing && (
              <video
                ref={videoRef}
                src="/media/comercial-tv.mp4"
                playsInline
                preload="auto"
                onError={() => setVideoMissing(true)}
                onEnded={() => setStatus("idle")}
                className="crt-video"
                style={{ opacity: status === "playing" || status === "paused" ? 1 : 0 }}
              />
            )}

            {/* Bandas VHS magenta/cyan + estática + scanlines + cristal curvo */}
            <div className={`vhs-tracking-bars ${showBlueScreen ? "strong" : "subtle"}`} />
            <div className="crt-noise" />
            <div className="crt-scanlines" />
            <div className="crt-glass" />

            {/* OSD estilo VCR ("PLAY", "CH 03", "SP 00:00:00") */}
            <div className="vcr-osd">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div className="vcr-text vcr-play-badge">
                  {status === "idle" && "STOP ■"}
                  {status === "countdown" && `PLAY ▶ ${Math.ceil(countdownSec ?? 3)}`}
                  {status === "playing" && "PLAY ▶"}
                  {status === "paused" && "PAUSE ❚❚"}
                </div>
                <div className="vcr-text vcr-meta" style={{ textAlign: "right" }}>
                  CH 03 · {roomCode}
                  <br />
                  AUDIO: {readyPhones} CONECTADOS
                </div>
              </div>

              {status === "idle" && (
                <div className="vcr-text vcr-meta" style={{ textAlign: "center", fontSize: "clamp(1.6rem, 3vw, 2.4rem)" }}>
                  CONECTA TUS AUDÍFONOS CON EL QR
                  <br />
                  AUTO TRACKING LISTO
                </div>
              )}

              {status === "countdown" && (
                <div className="vcr-text vcr-meta" style={{ textAlign: "center", fontSize: "clamp(1.8rem, 3.5vw, 2.8rem)" }}>
                  SINCRONIZANDO CINTA VHS…
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12 }}>
                <div className="vcr-text vcr-meta">
                  SP {formatVcrTime(displayTimeSec)}
                  {unfocusedPhones > 0 ? ` · ⚠ ${unfocusedPhones} SIN ENFOQUE` : ""}
                </div>
                {reactions.length > 0 && (
                  <div style={{ display: "flex", gap: 8 }}>
                    {reactions.map((r) => (
                      <span key={r.id} className="vcr-text vcr-meta">
                        {r.emoji} {r.senderName}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Panel físico lateral del televisor (QR + controles + lista) */}
        <aside className="tv-side-panel">
          <div className="tv-brand-plate">
            <span className="tv-logo">EKO-TV</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.72rem", color: "#9da4b8" }}>
              <span className="power-led" />
              {transportMode === "supabase" ? "ON AIR" : "LOCAL"}
            </span>
          </div>

          <div style={{ display: "grid", justifyItems: "center", gap: 8, textAlign: "center" }}>
            <div style={{ background: "#fff", padding: 10, borderRadius: 10, border: "3px solid #090a0d" }}>
              {controlUrl ? <QRCodeSVG value={controlUrl} size={168} /> : <div style={{ width: 168, height: 168 }} />}
            </div>
            <span style={{ fontSize: "0.72rem", color: "#9da4b8" }}>
              ESCANEA PARA USAR TU TELÉFONO COMO CONTROL + AUDÍFONOS
            </span>
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            <button className="tv-hw-btn primary" onClick={triggerPlay} disabled={status === "playing" || status === "countdown"}>
              ▶ PLAY SINCRONIZADO
            </button>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button className="tv-hw-btn" onClick={triggerPause} disabled={status !== "playing" && status !== "countdown"}>
                ❚❚ PAUSE
              </button>
              <button className="tv-hw-btn" onClick={triggerReset}>
                ■ STOP
              </button>
            </div>
          </div>

          <div style={{ fontSize: "0.74rem", color: "#a5acc0", display: "grid", gap: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>CONTROLES ({phonePeers.length})</span>
              <span>RTT {rttMs}ms</span>
            </div>
            <div style={{ maxHeight: 84, overflowY: "auto", display: "grid", gap: 4 }}>
              {phonePeers.length === 0 ? (
                <span style={{ opacity: 0.65 }}>Esperando señal de controles…</span>
              ) : (
                phonePeers.map((p) => (
                  <div key={p.clientId} style={{ display: "flex", justifyContent: "space-between", background: "#0d0e13", padding: "4px 8px", borderRadius: 6 }}>
                    <span>{p.name}</span>
                    <span style={{ color: !p.focusActive ? "#ff4d4d" : "#69ff87" }}>
                      {!p.focusActive ? "OUT" : p.ready ? "SYNC" : "..."}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="tv-speaker-grille" />
        </aside>
      </div>
    </main>
  );
}

export default function TvPage() {
  return (
    <Suspense fallback={<main className="tv-room"><div className="vcr-text vcr-meta">ENCENDIENDO TV CRT…</div></main>}>
      <TvScreenInner />
    </Suspense>
  );
}
