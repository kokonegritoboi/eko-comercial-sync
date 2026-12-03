"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { calibrateClock } from "@/lib/syncClock";
import { connectRoomTransport } from "@/lib/roomTransport";
import { checkExistingRoomMedia, uploadRoomMedia } from "@/lib/mediaStorage";
import type { PeerPresence } from "@/lib/types";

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

  const sendMasterCommand = async (action: "PLAY" | "PAUSE" | "RESET") => {
    flashIr(`TV: ${action}`);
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
      flashIr(kind === "video" ? "VIDEO CARGADO EN TV" : "AUDIO ENVIADO A CELS");
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : "Error al subir archivo");
    } finally {
      if (kind === "video") setUploadingVideo(false);
      else setUploadingAudio(false);
    }
  };

  return (
    <main className="remote-stage">
      <div className="remote-body" style={{ maxWidth: 430 }}>
        <div className="ir-header">
          <span style={{ fontSize: "0.78rem", letterSpacing: "0.16em", color: "#c9f72d" }}>
            ★ EKO MAESTRO · {transportMode === "supabase" ? "ONLINE" : "LOCAL"}
          </span>
          <div className={`ir-led ${irBlink ? "blink" : ""}`} />
        </div>

        <div className="remote-lcd">
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.05rem" }}>
            <span>SALA {roomCode}</span>
            <span>TV: {tvOnline ? "CONECTADA" : "OFFLINE"}</span>
          </div>
          <div style={{ fontSize: "1.4rem", lineHeight: 1.08 }}>{statusMsg}</div>
          <div style={{ fontSize: "0.95rem", opacity: 0.88 }}>
            AUDÍFONOS: {phones.length} · SIN ENFOQUE: {unfocusedCount} · RTT {rttMs}MS
          </div>
        </div>

        {/* Botonera maestra exclusiva (Play / Pause / Stop) */}
        <div style={{ display: "grid", gap: 8 }}>
          <span className="remote-section-label">CONTROL EXCLUSIVO DE REPRODUCCIÓN</span>
          <button type="button" className="r-btn r-btn-blue" style={{ minHeight: 56, fontSize: "1rem" }} onClick={() => sendMasterCommand("PLAY")}>
            ▶ PLAY SINCRONIZADO (TV + AUDÍFONOS)
          </button>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button type="button" className="r-btn" onClick={() => sendMasterCommand("PAUSE")}>
              ❚❚ PAUSE
            </button>
            <button type="button" className="r-btn r-btn-power" style={{ borderRadius: 12, minHeight: 48, padding: "10px 8px" }} onClick={() => sendMasterCommand("RESET")}>
              ■ STOP / RESET
            </button>
          </div>
        </div>

        {/* Subida de Video (TV) y Audio (Audífonos) directo a Supabase Storage */}
        <div style={{ display: "grid", gap: 10, borderTop: "1px solid #383c4a", paddingTop: 12 }}>
          <span className="remote-section-label">CARGAR CINTA VHS (VIDEO TV + AUDIO AUDÍFONOS)</span>

          <label className="r-btn" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}>
            <span>{uploadingVideo ? "SUBIENDO VIDEO…" : videoUrl ? "📼 CAMBIAR VIDEO TV (.MP4)" : "📼 SUBIR VIDEO TV (.MP4)"}</span>
            <span style={{ fontSize: "0.72rem", color: videoUrl ? "#69ff87" : "#9ba2b4" }}>{videoUrl ? "OK" : "DEMO"}</span>
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              style={{ display: "none" }}
              disabled={uploadingVideo}
              onChange={(e) => handleUpload("video", e.target.files?.[0] || null)}
            />
          </label>

          <label className="r-btn" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}>
            <span>{uploadingAudio ? "SUBIENDO AUDIO…" : audioUrl ? "🎧 CAMBIAR AUDIO AUDÍFONOS (.MP3)" : "🎧 SUBIR AUDIO AUDÍFONOS (.MP3)"}</span>
            <span style={{ fontSize: "0.72rem", color: audioUrl ? "#69ff87" : "#9ba2b4" }}>{audioUrl ? "OK" : "DEMO"}</span>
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
          <div style={{ maxHeight: 110, overflowY: "auto", display: "grid", gap: 4, fontSize: "0.78rem" }}>
            {phones.length === 0 ? (
              <span style={{ textAlign: "center", color: "#8c93a8" }}>Nadie ha escaneado el QR todavía.</span>
            ) : (
              phones.map((p) => (
                <div key={p.clientId} style={{ display: "flex", justifyContent: "space-between", background: "#111318", padding: "6px 10px", borderRadius: 8 }}>
                  <span>{p.name}</span>
                  <span style={{ color: !p.focusActive ? "#ff4d4d" : "#69ff87" }}>
                    {!p.focusActive ? "SALIÓ DE APP" : `SYNC (${p.latencyMs}ms)`}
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
