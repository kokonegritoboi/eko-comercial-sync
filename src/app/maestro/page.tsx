"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { calibrateClock } from "@/lib/syncClock";
import { connectRoomTransport } from "@/lib/roomTransport";
import { checkExistingRoomMedia, uploadRoomMedia } from "@/lib/mediaStorage";
import { COMMERCIAL_CUE, PRESENTATION_SLIDES } from "@/lib/presentationData";
import type { PeerPresence } from "@/lib/types";

function formatClock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function MaestroControlInner() {
  const searchParams = useSearchParams();
  const roomCode = (searchParams.get("room") || "EKO-LIVE").toUpperCase();

  const transportRef = useRef<ReturnType<typeof connectRoomTransport> | null>(null);
  const [clientId] = useState(() => `maestro-${Math.random().toString(36).slice(2, 8)}`);
  const [transportMode, setTransportMode] = useState<"supabase" | "local-fallback">("local-fallback");
  const [peers, setPeers] = useState<PeerPresence[]>([]);
  const [rttMs, setRttMs] = useState(0);
  const [irBlink, setIrBlink] = useState(false);
  const [statusMsg, setStatusMsg] = useState("CONTROL MAESTRO LISTO");

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);

  // Estado de presentación en vivo
  const [viewMode, setViewMode] = useState<"tv" | "slides">("tv");
  const [slideIndex, setSlideIndex] = useState(0);
  const [focusPaused, setFocusPaused] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState(1);
  const [rouletteSpin, setRouletteSpin] = useState(0);
  const [emojisEnabled, setEmojisEnabled] = useState(true);
  const [tvMuted, setTvMuted] = useState(false);

  // Cronómetro de 5 minutos
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const flashIr = (msg: string) => {
    setIrBlink(true);
    setStatusMsg(msg);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(25);
      } catch {
        // ignore
      }
    }
    window.setTimeout(() => setIrBlink(false), 160);
  };

  useEffect(() => {
    if (!timerRunning) return;
    const iv = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(iv);
  }, [timerRunning]);

  useEffect(() => {
    calibrateClock(4).then(({ rttMs: rtt }) => setRttMs(rtt));
    checkExistingRoomMedia(roomCode).then(({ videoUrl: v, audioUrl: a }) => {
      setVideoUrl(v);
      setAudioUrl(a);
    });
  }, [roomCode]);

  useEffect(() => {
    const self: PeerPresence = {
      clientId,
      name: "MAESTRO",
      role: "maestro",
      ready: true,
      focusActive: true,
      latencyMs: rttMs,
      joinedAt: Date.now(),
    };
    const transport = connectRoomTransport(roomCode, self, {
      onModeChange: setTransportMode,
      onPeersChange: setPeers,
      onCommand: () => {},
    });
    transportRef.current = transport;
    return () => transport.disconnect();
  }, [clientId, roomCode, rttMs]);

  const tvOnline = useMemo(() => peers.some((p) => p.role === "tv"), [peers]);
  const phones = useMemo(() => peers.filter((p) => p.role === "control"), [peers]);
  const unfocusedCount = useMemo(() => phones.filter((p) => !p.focusActive).length, [phones]);

  const emitPresentation = async (next: {
    viewMode?: "tv" | "slides";
    slideIndex?: number;
    focusPaused?: boolean;
    selectedPackage?: number;
    rouletteSpin?: number;
    emojisEnabled?: boolean;
    tvMuted?: boolean;
    label?: string;
  }) => {
    const vm = next.viewMode ?? viewMode;
    const idx = Math.max(0, Math.min(PRESENTATION_SLIDES.length - 1, next.slideIndex ?? slideIndex));
    const fp = next.focusPaused ?? focusPaused;
    const pkg = next.selectedPackage ?? selectedPackage;
    const spin = next.rouletteSpin ?? rouletteSpin;
    const em = next.emojisEnabled ?? emojisEnabled;
    const muted = next.tvMuted ?? tvMuted;

    setViewMode(vm);
    setSlideIndex(idx);
    setFocusPaused(fp);
    setSelectedPackage(pkg);
    setRouletteSpin(spin);
    setEmojisEnabled(em);
    setTvMuted(muted);

    flashIr(next.label || (vm === "tv" ? "MODO TELEVISOR" : `DIAPOSITIVA ${idx + 1}/${PRESENTATION_SLIDES.length}`));
    await transportRef.current?.sendCommand({
      type: "PRESENTATION_STATE",
      viewMode: vm,
      slideIndex: idx,
      focusPaused: fp,
      selectedPackage: pkg,
      rouletteSpin: spin,
      emojisEnabled: em,
      tvMuted: muted,
    });
  };

  const handleNext = () => {
    if (viewMode === "tv") {
      emitPresentation({ viewMode: "slides", slideIndex: 0, label: "EXPANDIENDO A DIAPOSITIVAS" });
    } else if (slideIndex < PRESENTATION_SLIDES.length - 1) {
      emitPresentation({ viewMode: "slides", slideIndex: slideIndex + 1 });
    } else {
      flashIr("FIN DE PRESENTACIÓN");
    }
  };

  const handlePrev = () => {
    if (viewMode === "slides" && slideIndex === 0) {
      emitPresentation({ viewMode: "tv", label: "VOLVIENDO AL TELEVISOR" });
    } else if (viewMode === "slides") {
      emitPresentation({ viewMode: "slides", slideIndex: slideIndex - 1 });
    }
  };

  const sendMasterCommand = async (action: "PLAY" | "PAUSE" | "RESET") => {
    if (action === "PLAY" && viewMode !== "tv") {
      await emitPresentation({ viewMode: "tv", label: "TELEVISOR: PLAY" });
    } else {
      flashIr(`TELEVISOR: ${action}`);
    }
    await transportRef.current?.sendCommand({
      type: "REMOTE_CONTROL",
      action,
      senderName: "MAESTRO",
    });
  };

  const handleUpload = async (kind: "video" | "audio", file: File | null) => {
    if (!file) return;
    if (kind === "video") setUploadingVideo(true);
    else setUploadingAudio(true);

    try {
      flashIr(kind === "video" ? "SUBIENDO VIDEO…" : "SUBIENDO AUDIO…");
      const url = await uploadRoomMedia(roomCode, kind, file);
      const nextVideo = kind === "video" ? url : videoUrl;
      const nextAudio = kind === "audio" ? url : audioUrl;
      if (kind === "video") setVideoUrl(url);
      else setAudioUrl(url);

      await transportRef.current?.sendCommand({
        type: "MEDIA_UPDATED",
        videoUrl: nextVideo,
        audioUrl: nextAudio,
        updatedAt: Date.now(),
      });
      flashIr(kind === "video" ? "VIDEO CARGADO EN TELEVISOR" : "AUDIO ENVIADO A AUDÍFONOS");
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : "Error al subir archivo");
    } finally {
      if (kind === "video") setUploadingVideo(false);
      else setUploadingAudio(false);
    }
  };

  const activeCue = viewMode === "tv" ? COMMERCIAL_CUE : PRESENTATION_SLIDES[slideIndex];
  const activeSlideId = viewMode === "slides" ? PRESENTATION_SLIDES[slideIndex].id : null;

  return (
    <main className="remote-stage">
      <div className="remote-body" style={{ maxWidth: 460 }}>
        <div className="ir-header">
          <span style={{ fontSize: "0.78rem", letterSpacing: "0.14em", color: "#c9f72d" }}>
            ★ EKO MAESTRO · {transportMode === "supabase" ? "EN LÍNEA" : "LOCAL"}
          </span>
          <div className={`ir-led ${irBlink ? "blink" : ""}`} />
        </div>

        <div className="remote-lcd">
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1rem" }}>
            <span>SALA {roomCode}</span>
            <span>PANTALLA: {tvOnline ? "CONECTADA" : "DESCONECTADA"}</span>
          </div>
          <div style={{ fontSize: "1.3rem", lineHeight: 1.1 }}>{statusMsg}</div>
          <div style={{ fontSize: "0.9rem", opacity: 0.88 }}>
            AUDÍFONOS: {phones.length} · SIN ENFOQUE: {unfocusedCount} · {formatClock(elapsedSec)} / 05:00
          </div>
        </div>

        {/* Bloque 1: Comercial en Televisor */}
        <div style={{ display: "grid", gap: 8 }}>
          <span className="remote-section-label">1. COMERCIAL EN TELEVISOR</span>
          <button
            type="button"
            className="r-btn r-btn-blue"
            style={{ minHeight: 52, fontSize: "0.95rem" }}
            onClick={() => sendMasterCommand("PLAY")}
          >
            ▶ REPRODUCIR COMERCIAL (TELEVISOR + AUDÍFONOS)
          </button>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button type="button" className="r-btn" onClick={() => sendMasterCommand("PAUSE")}>
              ❚❚ PAUSA
            </button>
            <button
              type="button"
              className="r-btn r-btn-power"
              style={{ borderRadius: 12, minHeight: 46, padding: "10px 8px" }}
              onClick={() => sendMasterCommand("RESET")}
            >
              ■ REINICIAR
            </button>
          </div>
        </div>

        {/* Bloque 2: Control de Diapositivas Animadas */}
        <div style={{ display: "grid", gap: 8, borderTop: "1px solid #383c4a", paddingTop: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="remote-section-label">2. DIAPOSITIVAS ANIMADAS</span>
            <span
              style={{
                fontSize: "0.85rem",
                fontWeight: 800,
                color: elapsedSec >= 270 ? "#ff4d2e" : "#c9f72d",
              }}
            >
              ⏱ {formatClock(elapsedSec)} / 05:00
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button
              type="button"
              className="r-btn"
              style={viewMode === "tv" ? { borderColor: "#c9f72d", color: "#c9f72d" } : undefined}
              onClick={() => emitPresentation({ viewMode: "tv" })}
            >
              📺 MODO TELEVISOR
            </button>
            <button
              type="button"
              className="r-btn"
              style={
                viewMode === "slides"
                  ? { background: "#c9f72d", color: "#07090c", fontWeight: 900 }
                  : { borderColor: "#c9f72d", color: "#c9f72d" }
              }
              onClick={() => emitPresentation({ viewMode: "slides" })}
            >
              🖥️ EXPANDIR DIAPOSITIVAS
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr", gap: 8 }}>
            <button type="button" className="r-btn" style={{ minHeight: 50 }} onClick={handlePrev}>
              ← ANTERIOR
            </button>
            <button
              type="button"
              className="r-btn"
              style={{ minHeight: 50, background: "#c9f72d", color: "#07090c", fontWeight: 900 }}
              onClick={handleNext}
            >
              SIGUIENTE →
            </button>
          </div>

          {/* Controles interactivos en vivo para Diapositiva 3 y Diapositiva 5 */}
          {activeSlideId === "eko-vivo" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button
                type="button"
                className="r-btn"
                style={{ borderColor: focusPaused ? "#ff4d2e" : "#c9f72d", fontSize: "0.76rem" }}
                onClick={() =>
                  emitPresentation({
                    focusPaused: !focusPaused,
                    label: !focusPaused ? "PAUSA DE ENFOQUE" : "ENFOQUE ACTIVO",
                  })
                }
              >
                {focusPaused ? "▶ REANUDAR ENFOQUE" : "⏸ SIMULAR SALIDA A REDES"}
              </button>
              <button
                type="button"
                className="r-btn"
                style={{ borderColor: "#c9f2e3", fontSize: "0.76rem" }}
                onClick={() =>
                  emitPresentation({
                    rouletteSpin: rouletteSpin + 1,
                    label: "GIRANDO RULETA EKO",
                  })
                }
              >
                🎰 GIRAR RULETA
              </button>
            </div>
          )}

          {activeSlideId === "paquetes" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
              {["Principal", "Profesional", "Festival"].map((name, idx) => (
                <button
                  key={name}
                  type="button"
                  className="r-btn"
                  style={{
                    fontSize: "0.74rem",
                    padding: "8px 4px",
                    borderColor: selectedPackage === idx ? "#c9f72d" : undefined,
                    color: selectedPackage === idx ? "#c9f72d" : undefined,
                  }}
                  onClick={() => emitPresentation({ selectedPackage: idx, label: `PAQUETE ${name.toUpperCase()}` })}
                >
                  {name}
                </button>
              ))}
            </div>
          )}

          {/* Saltar a diapositiva */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
            {PRESENTATION_SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                className="r-btn"
                style={{
                  padding: "7px 8px",
                  minHeight: 34,
                  fontSize: "0.72rem",
                  textAlign: "left",
                  borderColor: viewMode === "slides" && slideIndex === idx ? "#c9f72d" : undefined,
                  color: viewMode === "slides" && slideIndex === idx ? "#c9f72d" : undefined,
                }}
                onClick={() => emitPresentation({ viewMode: "slides", slideIndex: idx })}
              >
                {s.shortLabel}
              </button>
            ))}
          </div>

          {/* Controles rápidos de pantalla: Emojis y Audio de la TV */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button
              type="button"
              className="r-btn"
              style={{
                minHeight: 42,
                fontSize: "0.74rem",
                borderColor: emojisEnabled ? "#69ff87" : "#ff4d4d",
                color: emojisEnabled ? "#69ff87" : "#ff4d4d",
              }}
              onClick={() =>
                emitPresentation({
                  emojisEnabled: !emojisEnabled,
                  label: !emojisEnabled ? "EMOJIS ACTIVADOS" : "EMOJIS DESACTIVADOS",
                })
              }
            >
              {emojisEnabled ? "🔥 EMOJIS: ACTIVOS" : "🚫 EMOJIS: APAGADOS"}
            </button>
            <button
              type="button"
              className="r-btn"
              style={{
                minHeight: 42,
                fontSize: "0.74rem",
                borderColor: tvMuted ? "#ff4d4d" : "#69ff87",
                color: tvMuted ? "#ff4d4d" : "#69ff87",
              }}
              onClick={() =>
                emitPresentation({
                  tvMuted: !tvMuted,
                  label: !tvMuted ? "AUDIO PANTALLA SILENCIADO" : "AUDIO PANTALLA ACTIVO",
                })
              }
            >
              {tvMuted ? "🔇 PANTALLA: MUTE" : "🔊 PANTALLA: SONIDO"}
            </button>
          </div>

          {/* Botones del cronómetro */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button type="button" className="r-btn" style={{ minHeight: 36, fontSize: "0.76rem" }} onClick={() => setTimerRunning((v) => !v)}>
              {timerRunning ? "⏸ PAUSAR TIEMPO" : "▶ INICIAR TIEMPO"}
            </button>
            <button
              type="button"
              className="r-btn"
              style={{ minHeight: 36, fontSize: "0.76rem" }}
              onClick={() => {
                setTimerRunning(false);
                setElapsedSec(0);
              }}
            >
              ↺ REINICIAR RELOJ
            </button>
          </div>
        </div>

        {/* Guion en vivo sin siglas */}
        <div
          style={{
            borderTop: "1px solid #383c4a",
            paddingTop: 10,
            background: "#0e1219",
            borderRadius: 12,
            padding: 12,
            display: "grid",
            gap: 6,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.72rem", color: "#c9f72d", fontWeight: 800 }}>
            <span>GUION EN PANTALLA (SIN SIGLAS)</span>
            <span>{activeCue.timeRange}</span>
          </div>
          <div style={{ fontSize: "0.86rem", fontWeight: 800, color: "#fff" }}>{activeCue.title}</div>
          <div style={{ fontSize: "0.78rem", lineHeight: 1.48, color: "#d4dce8", whiteSpace: "pre-line", maxHeight: 170, overflowY: "auto" }}>
            {activeCue.script}
          </div>
        </div>

        {/* Subida de Video y Audio */}
        <div style={{ display: "grid", gap: 10, borderTop: "1px solid #383c4a", paddingTop: 12 }}>
          <span className="remote-section-label">ARCHIVOS DEL COMERCIAL</span>

          <label className="r-btn" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}>
            <span>{uploadingVideo ? "SUBIENDO VIDEO…" : videoUrl ? "📼 CAMBIAR VIDEO DEL TELEVISOR" : "📼 SUBIR VIDEO DEL TELEVISOR"}</span>
            <span style={{ fontSize: "0.72rem", color: videoUrl ? "#69ff87" : "#9ba2b4" }}>{videoUrl ? "LISTO" : "DEMO"}</span>
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              style={{ display: "none" }}
              disabled={uploadingVideo}
              onChange={(e) => handleUpload("video", e.target.files?.[0] || null)}
            />
          </label>

          <label className="r-btn" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}>
            <span>{uploadingAudio ? "SUBIENDO AUDIO…" : audioUrl ? "🎧 CAMBIAR AUDIO DE AUDÍFONOS" : "🎧 SUBIR AUDIO DE AUDÍFONOS"}</span>
            <span style={{ fontSize: "0.72rem", color: audioUrl ? "#69ff87" : "#9ba2b4" }}>{audioUrl ? "LISTO" : "DEMO"}</span>
            <input
              type="file"
              accept="audio/mpeg,audio/mp3,audio/wav,audio/mp4,audio/aac"
              style={{ display: "none" }}
              disabled={uploadingAudio}
              onChange={(e) => handleUpload("audio", e.target.files?.[0] || null)}
            />
          </label>
        </div>

        {/* Lista de teléfonos conectados en vivo */}
        <div style={{ borderTop: "1px solid #383c4a", paddingTop: 10, display: "grid", gap: 6 }}>
          <span className="remote-section-label">AUDÍFONOS EN SALA ({phones.length})</span>
          <div style={{ maxHeight: 100, overflowY: "auto", display: "grid", gap: 4, fontSize: "0.78rem" }}>
            {phones.length === 0 ? (
              <span style={{ textAlign: "center", color: "#8c93a8" }}>Nadie ha escaneado el código todavía.</span>
            ) : (
              phones.map((p) => (
                <div key={p.clientId} style={{ display: "flex", justifyContent: "space-between", background: "#111318", padding: "6px 10px", borderRadius: 8 }}>
                  <span>{p.name}</span>
                  <span style={{ color: !p.focusActive ? "#ff4d4d" : "#69ff87" }}>
                    {!p.focusActive ? "SALIÓ DE APLICACIÓN" : `SINCRONIZADO (${p.latencyMs}ms)`}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

export default function MaestroPage() {
  return (
    <Suspense fallback={<main className="remote-stage"><div className="remote-body">Cargando Control Maestro…</div></main>}>
      <MaestroControlInner />
    </Suspense>
  );
}
