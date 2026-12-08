"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { calibrateClock, getServerNow } from "@/lib/syncClock";
import { connectRoomTransport } from "@/lib/roomTransport";
import { checkExistingRoomMedia } from "@/lib/mediaStorage";
import { PRESENTATION_SLIDES } from "@/lib/presentationData";
import PresentationDeck from "@/components/PresentationDeck";
import AppleEmoji from "@/components/AppleEmoji";
import type { PeerPresence, SyncCommand } from "@/lib/types";

const LEAD_TIME_MS = 2500;
const DEMO_DURATION_SEC = 15;

interface FloatingReaction {
  id: string;
  emoji: string;
  senderName: string;
  leftPct: number;
  swayPx: number;
}

function TvScreenInner() {
  const searchParams = useSearchParams();
  const roomCode = (searchParams.get("room") || "EKO-LIVE").toUpperCase();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const transportRef = useRef<ReturnType<typeof connectRoomTransport> | null>(null);
  const startTimerRef = useRef<number | null>(null);

  const [clientId] = useState(() => `tv-${Math.random().toString(36).slice(2, 8)}`);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [rttMs, setRttMs] = useState(0);
  const [transportMode, setTransportMode] = useState<"supabase" | "local-fallback">("local-fallback");
  const [peers, setPeers] = useState<PeerPresence[]>([]);
  const [origin, setOrigin] = useState("");

  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);
  const [videoMissing, setVideoMissing] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tvSoundUnlocked, setTvSoundUnlocked] = useState(false);
  const [channelNum, setChannelNum] = useState(3);

  const [status, setStatus] = useState<"idle" | "countdown" | "playing" | "paused">("idle");
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [startAtServerMs, setStartAtServerMs] = useState<number | null>(null);
  const [mediaOffsetSec, setMediaOffsetSec] = useState(0);
  const [displayTimeSec, setDisplayTimeSec] = useState(0);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);

  // Estado sincronizado de presentación (Televisor <-> Diapositivas animadas)
  const [viewMode, setViewMode] = useState<"tv" | "slides">("tv");
  const [slideIndex, setSlideIndex] = useState(0);
  const [focusPaused, setFocusPaused] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState(1);
  const [rouletteSpin, setRouletteSpin] = useState(0);
  const [emojisEnabled, setEmojisEnabled] = useState(true);
  const [tvMuted, setTvMuted] = useState(false);

  const unlockTvAudio = useCallback(async () => {
    try {
      const video = videoRef.current;
      if (video) {
        video.volume = 1;
        video.muted = false;
        if (video.paused && status === "idle") {
          video.muted = true;
          await video.play().catch(() => {});
          video.pause();
          video.currentTime = 0;
          video.muted = false;
        }
      }
      setTvSoundUnlocked(true);
    } catch {
      setTvSoundUnlocked(true);
    }
  }, [status]);

  useEffect(() => {
    setOrigin(window.location.origin);
    calibrateClock(4).then(({ offsetMs, rttMs: rtt }) => {
      setClockOffsetMs(offsetMs);
      setRttMs(rtt);
    });
    checkExistingRoomMedia(roomCode).then(({ videoUrl }) => {
      if (videoUrl) {
        setCustomVideoUrl(videoUrl);
        setVideoMissing(false);
      }
    });
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, [roomCode]);

  // Atajos de teclado locales de respaldo en /tv
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        setViewMode((prevMode) => {
          if (prevMode === "tv") {
            setSlideIndex(0);
            return "slides";
          }
          setSlideIndex((idx) => Math.min(PRESENTATION_SLIDES.length - 1, idx + 1));
          return "slides";
        });
      } else if (e.key === "ArrowLeft") {
        setViewMode((prevMode) => {
          if (prevMode === "slides") {
            setSlideIndex((idx) => {
              if (idx <= 0) {
                setViewMode("tv");
                return 0;
              }
              return idx - 1;
            });
          }
          return prevMode;
        });
      } else if (e.key.toLowerCase() === "t") {
        setViewMode("tv");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const toggleFullscreen = async () => {
    await unlockTvAudio();
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setTheaterMode(true);
      } else {
        await document.exitFullscreen();
        setTheaterMode(false);
      }
    } catch {
      setTheaterMode((v) => !v);
    }
  };

  const controlUrl = useMemo(() => {
    if (!origin) return "";
    return `${origin}/control?room=${encodeURIComponent(roomCode)}`;
  }, [origin, roomCode]);

  const phonePeers = useMemo(() => peers.filter((p) => p.role === "control"), [peers]);
  const readyPhones = useMemo(() => phonePeers.filter((p) => p.ready).length, [phonePeers]);

  const clearScheduledStart = () => {
    if (startTimerRef.current !== null) {
      window.clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
  };

  const triggerPlay = useCallback(async () => {
    clearScheduledStart();
    setViewMode("tv");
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
        videoRef.current.volume = 1;
        videoRef.current.muted = stateRef.current.tvMuted;
        videoRef.current.play().catch(() => {
          if (videoRef.current) {
            videoRef.current.muted = true;
            videoRef.current.play().catch(() => {});
          }
        });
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

  const stateRef = useRef({
    status,
    startAtServerMs,
    mediaOffsetSec,
    clockOffsetMs,
    viewMode,
    slideIndex,
    focusPaused,
    selectedPackage,
    rouletteSpin,
    emojisEnabled,
    tvMuted,
  });
  stateRef.current = {
    status,
    startAtServerMs,
    mediaOffsetSec,
    clockOffsetMs,
    viewMode,
    slideIndex,
    focusPaused,
    selectedPackage,
    rouletteSpin,
    emojisEnabled,
    tvMuted,
  };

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
          transport.sendCommand({
            type: "PRESENTATION_STATE",
            viewMode: cur.viewMode,
            slideIndex: cur.slideIndex,
            focusPaused: cur.focusPaused,
            selectedPackage: cur.selectedPackage,
            rouletteSpin: cur.rouletteSpin,
            emojisEnabled: cur.emojisEnabled,
            tvMuted: cur.tvMuted,
          });
        } else if (cmd.type === "REMOTE_CONTROL") {
          if (cmd.action === "PLAY") actionsRef.current.triggerPlay();
          if (cmd.action === "PAUSE") actionsRef.current.triggerPause();
          if (cmd.action === "RESET") actionsRef.current.triggerReset();
        } else if (cmd.type === "PRESENTATION_STATE") {
          if (cmd.viewMode === "slides" && videoRef.current && !videoRef.current.paused) {
            actionsRef.current.triggerPause();
          }
          setViewMode(cmd.viewMode);
          setSlideIndex(cmd.slideIndex);
          if (typeof cmd.focusPaused === "boolean") setFocusPaused(cmd.focusPaused);
          if (typeof cmd.selectedPackage === "number") setSelectedPackage(cmd.selectedPackage);
          if (typeof cmd.rouletteSpin === "number") setRouletteSpin(cmd.rouletteSpin);
          if (typeof cmd.emojisEnabled === "boolean") {
            setEmojisEnabled(cmd.emojisEnabled);
            if (!cmd.emojisEnabled) setReactions([]);
          }
          if (typeof cmd.tvMuted === "boolean") {
            setTvMuted(cmd.tvMuted);
            if (videoRef.current) videoRef.current.muted = cmd.tvMuted;
          }
        } else if (cmd.type === "MEDIA_UPDATED") {
          if (cmd.videoUrl) {
            setCustomVideoUrl(cmd.videoUrl);
            setVideoMissing(false);
          } else {
            setCustomVideoUrl(null);
          }
        } else if (cmd.type === "REACTION") {
          if (!stateRef.current.emojisEnabled) return;
          const bubble: FloatingReaction = {
            id: cmd.id,
            emoji: cmd.emoji,
            senderName: cmd.senderName,
            leftPct: 5 + Math.floor(Math.random() * 90),
            swayPx: (Math.random() > 0.5 ? 1 : -1) * (14 + Math.floor(Math.random() * 20)),
          };
          setReactions((prev) => [...prev.slice(-18), bubble]);
          window.setTimeout(() => {
            setReactions((prev) => prev.filter((r) => r.id !== bubble.id));
          }, 3300);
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
          setDisplayTimeSec(elapsed % DEMO_DURATION_SEC);
        }
      }
    }, 50);
    return () => window.clearInterval(interval);
  }, [status, startAtServerMs, clockOffsetMs, mediaOffsetSec, videoMissing]);

  useEffect(() => {
    if (!videoMissing || (status !== "playing" && status !== "paused")) return;
    let raf = 0;
    const smpte = ["#c0c0c0", "#c0c000", "#00c0c0", "#00c000", "#c000c0", "#c00000", "#0000c0"];
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      const t = displayTimeSec;
      const isDrop = t >= 6;

      const barW = w / smpte.length;
      smpte.forEach((col, idx) => {
        ctx.fillStyle = col;
        ctx.fillRect(idx * barW, 0, barW + 1, h * 0.72);
      });
      ctx.fillStyle = "#10121a";
      ctx.fillRect(0, h * 0.72, w, h * 0.28);

      ctx.fillStyle = "rgba(8, 10, 18, 0.82)";
      ctx.fillRect(w * 0.12, h * 0.36, w * 0.76, h * 0.24);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 26px monospace";
      ctx.textAlign = "center";
      ctx.fillText(isDrop ? "EKO // DROP EN AUDÍFONOS" : "EKO TV // VIDEO PRUEBA", w / 2, h * 0.47);
      ctx.font = "20px monospace";
      ctx.fillStyle = isDrop ? "#c9f72d" : "#32d8ea";
      ctx.fillText(`TIMECODE ${t.toFixed(2)}s`, w / 2, h * 0.54);

      if (status === "playing") {
        raf = requestAnimationFrame(draw);
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [videoMissing, status, displayTimeSec]);

  const videoSrc = customVideoUrl || "/media/comercial-tv.mp4";
  const isStandby = status === "idle" || status === "countdown";

  return (
    <main className="tv-room" onClick={() => !tvSoundUnlocked && unlockTvAudio()}>
      <div className={`crt-cabinet ${theaterMode ? "theater" : ""} ${viewMode === "slides" ? "tv-zoom-exit" : ""}`}>
        <div className="crt-bezel-recess">
          <div className="crt-tube" style={{ background: "#000", boxShadow: "inset 0 0 12px rgba(0,0,0,0.9)" }}>
            {!videoMissing ? (
              <video
                key={videoSrc}
                ref={videoRef}
                src={videoSrc}
                playsInline
                preload="auto"
                onError={() => setVideoMissing(true)}
                onEnded={() => setStatus("idle")}
                style={{
                  position: "relative",
                  zIndex: 2,
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  background: "#000",
                  opacity: isStandby ? 0 : 1,
                }}
              />
            ) : (
              <canvas
                ref={canvasRef}
                width={640}
                height={480}
                style={{
                  position: "relative",
                  zIndex: 2,
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  background: "#000",
                  opacity: isStandby ? 0 : 1,
                }}
              />
            )}

            {isStandby && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  zIndex: 4,
                  background: "#090b10",
                  display: "grid",
                  placeItems: "center",
                  padding: 32,
                  textAlign: "center",
                }}
              >
                <div style={{ display: "grid", gap: 14 }}>
                  <div style={{ fontSize: "clamp(2rem, 5vw, 4rem)", fontWeight: 700, letterSpacing: "0.08em" }}>
                    {status === "idle"
                      ? `CH ${String(channelNum).padStart(2, "0")} · ${roomCode}`
                      : `INICIANDO EN ${Math.ceil(countdownSec ?? 3)}…`}
                  </div>
                  <div style={{ fontSize: "clamp(1rem, 2vw, 1.4rem)", color: "#a5acc0" }}>
                    {status === "idle"
                      ? tvSoundUnlocked
                        ? `Bocinas listas (${readyPhones} audífonos conectados) · Esperando Control Maestro`
                        : "Haz clic aquí para activar el sonido del televisor"
                      : "Sincronizando video y audífonos…"}
                  </div>
                </div>
              </div>
            )}

            {theaterMode && (
              <div className="tv-float-bar">
                {controlUrl && (
                  <div style={{ background: "#fff", padding: 10, borderRadius: 12, border: "3px solid #000", boxShadow: "0 10px 28px rgba(0,0,0,0.7)" }}>
                    <QRCodeSVG value={controlUrl} size={138} />
                  </div>
                )}
                <button className="tv-hw-btn" style={{ width: "auto" }} onClick={toggleFullscreen}>
                  {isFullscreen ? "SALIR PANTALLA COMPLETA" : "MOSTRAR PANEL"}
                </button>
              </div>
            )}
          </div>
        </div>

        {!theaterMode && (
          <aside className="tv-side-panel">
            <div className="tv-brand-plate">
              <div>
                <span className="tv-logo">EKO-TV</span>
                <div style={{ fontSize: "0.62rem", letterSpacing: "0.18em", color: "#8c93a8" }}>COLOR · ALTA FIDELIDAD</div>
              </div>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.72rem", color: "#9da4b8" }}>
                <span className="power-led" />
                {transportMode === "supabase" ? "EN LÍNEA" : "LOCAL"}
              </span>
            </div>

            <div style={{ display: "grid", justifyItems: "center", gap: 8, textAlign: "center" }}>
              <div style={{ background: "#fff", padding: 12, borderRadius: 12, border: "4px solid #090a0d", boxShadow: "0 8px 22px rgba(0,0,0,0.65)" }}>
                {controlUrl ? <QRCodeSVG value={controlUrl} size={232} /> : <div style={{ width: 232, height: 232 }} />}
              </div>
              <span style={{ fontSize: "0.76rem", fontWeight: 700, color: "#e8eefc", letterSpacing: "0.08em" }}>
                ESCANEA Y CONECTA TUS AUDÍFONOS
              </span>
            </div>

            <div className="crt-knobs-row">
              <div className="crt-knob-unit">
                <button
                  type="button"
                  className="crt-knob"
                  onClick={() => setChannelNum((prev) => (prev >= 12 ? 2 : prev + 1))}
                  title="Selector de canal"
                  style={{ transform: `rotate(${-130 + channelNum * 22}deg)` }}
                />
                <span className="crt-knob-label">CANAL {String(channelNum).padStart(2, "0")}</span>
              </div>
              <div className="crt-knob-unit">
                <div
                  className="crt-knob"
                  style={{ transform: "rotate(35deg)", cursor: "default" }}
                  aria-hidden="true"
                />
                <span className="crt-knob-label">SINTONÍA AUTO</span>
              </div>
            </div>

            <div style={{ display: "grid", gap: 7 }}>
              {!tvSoundUnlocked && (
                <button className="tv-hw-btn" style={{ borderColor: "#69ff87", color: "#69ff87" }} onClick={unlockTvAudio}>
                  🔊 ACTIVAR SONIDO
                </button>
              )}
              <button className="tv-hw-btn" onClick={toggleFullscreen}>
                ⛶ PANTALLA COMPLETA
              </button>
            </div>

            <div style={{ fontSize: "0.72rem", color: "#a5acc0", display: "flex", justifyContent: "space-between" }}>
              <span>AUDÍFONOS: {readyPhones}/{phonePeers.length}</span>
              <span>LATENCIA {rttMs}ms</span>
            </div>

            <div className="tv-speaker-holes" aria-label="Bocinas del televisor" />
          </aside>
        )}
      </div>

      {/* Diapositivas gigantes animadas (transición desde el televisor) */}
      <PresentationDeck
        visible={viewMode === "slides"}
        slideIndex={slideIndex}
        focusPaused={focusPaused}
        selectedPackage={selectedPackage}
        rouletteSpin={rouletteSpin}
      />

      {/* Reacciones flotantes (ocultables desde Control Maestro) */}
      {emojisEnabled && (
      <div className="ig-reactions-layer" style={{ position: "fixed", inset: 0, zIndex: 60, pointerEvents: "none" }}>
        {reactions.map((r) => (
          <div
            key={r.id}
            className="ig-bubble"
            style={{
              left: `${r.leftPct}%`,
              ["--sway" as string]: `${r.swayPx}px`,
            }}
          >
            <span className="ig-bubble-emoji"><AppleEmoji emoji={r.emoji} size={62} /></span>
            <span className="ig-bubble-name">{r.senderName}</span>
          </div>
        ))}
      </div>
      )}
    </main>
  );
}

export default function TvPage() {
  return (
    <Suspense fallback={<main className="tv-room"><div style={{ margin: "auto" }}>Encendiendo televisor…</div></main>}>
      <TvScreenInner />
    </Suspense>
  );
}
