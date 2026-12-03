"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { calibrateClock, createDemoBeatBuffer, getServerNow } from "@/lib/syncClock";
import { connectRoomTransport } from "@/lib/roomTransport";
import { checkExistingRoomMedia } from "@/lib/mediaStorage";
import type { PeerPresence, SyncCommand } from "@/lib/types";

const DEFAULT_EMOJIS = ["💩", "😐", "😂", "🤩", "🔥"];
const QUICK_PICKER_EMOJIS = [
  "💩", "🤮", "🤡", "😐", "👀",
  "😂", "😭", "💀", "🤯", "🥶",
  "🎧", "🕺", "👏", "❤️", "🔥",
  "🤩", "😈", "👑", "⚡", "🫶",
];

function ControlPhoneInner() {
  const searchParams = useSearchParams();
  const roomCode = (searchParams.get("room") || "EKO-LIVE").toUpperCase();

  // Audio HTML nativo (funciona en iOS incluso en modo silencio y soporta MP3/M4A/WAV al 100%)
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  // Fallback Web Audio solo para el beat demo si no se ha subido audio real
  const demoCtxRef = useRef<AudioContext | null>(null);
  const demoBufRef = useRef<AudioBuffer | null>(null);
  const demoSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const startTimerRef = useRef<number | null>(null);
  const transportRef = useRef<ReturnType<typeof connectRoomTransport> | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  const [clientId] = useState(() => `phone-${Math.random().toString(36).slice(2, 8)}`);
  const [name] = useState(() => `CH-${Math.floor(10 + Math.random() * 89)}`);
  const [transportMode, setTransportMode] = useState<"supabase" | "local-fallback">("local-fallback");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);
  const [irBlink, setIrBlink] = useState(false);
  const [lastActionMsg, setLastActionMsg] = useState<string>("");

  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [rttMs, setRttMs] = useState(0);
  const [focusActive, setFocusActive] = useState(true);
  const [playbackState, setPlaybackState] = useState<"waiting" | "scheduled" | "playing" | "paused" | "focus-paused">("waiting");

  // Reacciones personalizables (de caca a fuego; mantener presionado para cambiar emoji)
  const [emojis, setEmojis] = useState<string[]>(DEFAULT_EMOJIS);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [customEmojiInput, setCustomEmojiInput] = useState("");

  const masterRef = useRef({ isPlaying: false, startAtServerMs: 0, mediaOffsetSec: 0 });
  const syncRefs = useRef({ clockOffsetMs, focusActive, audioUrl });
  syncRefs.current = { clockOffsetMs, focusActive, audioUrl };

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("eko-control-emojis");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 5) setEmojis(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  const flashIr = (msg?: string) => {
    setIrBlink(true);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(18);
      } catch {
        // ignore
      }
    }
    if (msg) {
      setLastActionMsg(msg);
      window.setTimeout(() => setLastActionMsg(""), 1200);
    }
    window.setTimeout(() => setIrBlink(false), 120);
  };

  const stopAllAudio = useCallback(() => {
    if (startTimerRef.current !== null) {
      window.clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
    if (htmlAudioRef.current) {
      htmlAudioRef.current.pause();
    }
    if (demoSrcRef.current) {
      try {
        demoSrcRef.current.stop();
        demoSrcRef.current.disconnect();
      } catch {
        // ignore
      }
      demoSrcRef.current = null;
    }
  }, []);

  const scheduleSyncedAudio = useCallback(
    (startAtServerMs: number, mediaOffsetSec: number) => {
      stopAllAudio();
      if (!syncRefs.current.focusActive) {
        setPlaybackState("focus-paused");
        return;
      }

      const nowServer = getServerNow(syncRefs.current.clockOffsetMs);
      const delayMs = startAtServerMs - nowServer;
      const currentAudioUrl = syncRefs.current.audioUrl;

      const startNow = (offsetSec: number) => {
        if (!syncRefs.current.focusActive) return;

        // 1) Si hay audio subido (o /media/comercial-audifonos.mp3), reproducir con <audio> nativo al 100%
        if (currentAudioUrl && htmlAudioRef.current) {
          const el = htmlAudioRef.current;
          el.volume = 1;
          el.muted = false;
          if (el.src !== currentAudioUrl) {
            el.src = currentAudioUrl;
            el.load();
          }
          const safeOffset = Number.isFinite(el.duration) && el.duration > 0
            ? Math.min(Math.max(0, offsetSec), Math.max(0, el.duration - 0.1))
            : Math.max(0, offsetSec);

          const doPlay = () => {
            try {
              el.currentTime = safeOffset;
            } catch {
              // ignore seek before metadata
            }
            el.play()
              .then(() => {
                setAudioUnlocked(true);
                setNeedsTapToPlay(false);
                setPlaybackState("playing");
              })
              .catch(() => {
                setNeedsTapToPlay(true);
                setPlaybackState("paused");
              });
          };

          if (el.readyState >= 1) {
            doPlay();
          } else {
            el.onloadedmetadata = () => {
              el.onloadedmetadata = null;
              doPlay();
            };
            doPlay();
          }
          return;
        }

        // 2) Fallback: beat demo sintetizado si aún no suben audio real
        try {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (!demoCtxRef.current) demoCtxRef.current = new AudioCtx();
          const ctx = demoCtxRef.current;
          ctx.resume().catch(() => {});
          if (!demoBufRef.current) demoBufRef.current = createDemoBeatBuffer(ctx, 15);
          const src = ctx.createBufferSource();
          src.buffer = demoBufRef.current;
          src.loop = true;
          src.connect(ctx.destination);
          src.start(0, Math.max(0, offsetSec) % demoBufRef.current.duration);
          demoSrcRef.current = src;
          setPlaybackState("playing");
          setNeedsTapToPlay(ctx.state === "suspended");
        } catch {
          setNeedsTapToPlay(true);
        }
      };

      if (delayMs > 15) {
        setPlaybackState("scheduled");
        startTimerRef.current = window.setTimeout(() => {
          startNow(mediaOffsetSec);
        }, delayMs);
      } else {
        const elapsedSec = mediaOffsetSec + Math.abs(delayMs) / 1000;
        startNow(elapsedSec);
      }
    },
    [stopAllAudio]
  );

  // Desbloquea el audio del teléfono con CUALQUIER toque en pantalla y re-sincroniza si la TV ya está tocando
  const unlockPhoneAudio = useCallback(() => {
    if (!audioUnlocked) {
      setAudioUnlocked(true);
      setNeedsTapToPlay(false);
      if (htmlAudioRef.current) {
        const el = htmlAudioRef.current;
        el.volume = 1;
        el.muted = false;
        if (!masterRef.current.isPlaying && el.src) {
          el.muted = true;
          el.play()
            .then(() => {
              el.pause();
              el.currentTime = 0;
              el.muted = false;
            })
            .catch(() => {
              el.muted = false;
            });
        }
      }
      if (demoCtxRef.current?.state === "suspended") {
        demoCtxRef.current.resume().catch(() => {});
      }
    }
    if (masterRef.current.isPlaying && (needsTapToPlay || playbackState !== "playing")) {
      scheduleSyncedAudio(masterRef.current.startAtServerMs, masterRef.current.mediaOffsetSec);
    }
  }, [audioUnlocked, needsTapToPlay, playbackState, scheduleSyncedAudio]);

  // Conexión, calibración NTP y precarga de audio AUTOMÁTICAS al abrir la página
  useEffect(() => {
    let active = true;

    Promise.all([calibrateClock(4), checkExistingRoomMedia(roomCode)]).then(([cal, existing]) => {
      if (!active) return;
      setClockOffsetMs(cal.offsetMs);
      setRttMs(cal.rttMs);
      if (existing.audioUrl) {
        setAudioUrl(existing.audioUrl);
        if (htmlAudioRef.current) {
          htmlAudioRef.current.src = existing.audioUrl;
          htmlAudioRef.current.load();
        }
      }
    });

    const self: PeerPresence = {
      clientId,
      name,
      role: "control",
      ready: true,
      focusActive: true,
      latencyMs: 0,
      joinedAt: Date.now(),
    };

    const transport = connectRoomTransport(roomCode, self, {
      onModeChange: setTransportMode,
      onPeersChange: () => {},
      onCommand: (cmd: SyncCommand) => {
        if (cmd.type === "PLAY_AT") {
          masterRef.current = {
            isPlaying: true,
            startAtServerMs: cmd.startAtServerMs,
            mediaOffsetSec: cmd.mediaOffsetSec,
          };
          scheduleSyncedAudio(cmd.startAtServerMs, cmd.mediaOffsetSec);
        } else if (cmd.type === "PAUSE") {
          masterRef.current = { isPlaying: false, startAtServerMs: 0, mediaOffsetSec: cmd.mediaOffsetSec };
          stopAllAudio();
          setPlaybackState("paused");
        } else if (cmd.type === "RESET") {
          masterRef.current = { isPlaying: false, startAtServerMs: 0, mediaOffsetSec: 0 };
          stopAllAudio();
          setPlaybackState("waiting");
        } else if (cmd.type === "MEDIA_UPDATED") {
          setAudioUrl(cmd.audioUrl || null);
          if (cmd.audioUrl && htmlAudioRef.current) {
            htmlAudioRef.current.src = cmd.audioUrl;
            htmlAudioRef.current.load();
          }
          flashIr("AUDIO LISTO");
        }
      },
    });

    transportRef.current = transport;
    window.setTimeout(() => {
      transport.sendCommand({ type: "REQUEST_STATE", requesterId: clientId });
    }, 350);

    return () => {
      active = false;
      stopAllAudio();
      transport.disconnect();
    };
  }, [clientId, name, roomCode, scheduleSyncedAudio, stopAllAudio]);

  // Modo Enfoque: pausa si salen de la pestaña y re-sincroniza automático al volver
  useEffect(() => {
    const onVisibilityChange = () => {
      const visible = document.visibilityState === "visible";
      setFocusActive(visible);
      transportRef.current?.updatePresence({
        clientId,
        name,
        role: "control",
        ready: true,
        focusActive: visible,
        latencyMs: rttMs,
        joinedAt: Date.now(),
      });

      if (!visible) {
        stopAllAudio();
        if (masterRef.current.isPlaying) setPlaybackState("focus-paused");
      } else if (masterRef.current.isPlaying) {
        scheduleSyncedAudio(masterRef.current.startAtServerMs, masterRef.current.mediaOffsetSec);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [clientId, name, rttMs, scheduleSyncedAudio, stopAllAudio]);

  const sendReaction = (emoji: string) => {
    unlockPhoneAudio();
    flashIr(`ENVIADO ${emoji}`);
    transportRef.current?.sendCommand({
      type: "REACTION",
      emoji,
      senderName: name,
      id: `${clientId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    });
  };

  const handleEmojiPointerDown = (idx: number) => {
    longPressTriggeredRef.current = false;
    if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setEditingIndex(idx);
      setCustomEmojiInput(emojis[idx]);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(35);
        } catch {
          // ignore
        }
      }
    }, 480);
  };

  const handleEmojiPointerUp = (idx: number) => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (!longPressTriggeredRef.current) {
      sendReaction(emojis[idx]);
    }
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const saveEditedEmoji = (newEmoji: string) => {
    if (editingIndex === null) return;
    const cleaned = newEmoji.trim();
    if (!cleaned) return;
    const next = [...emojis];
    next[editingIndex] = Array.from(cleaned)[0] || cleaned;
    setEmojis(next);
    try {
      window.localStorage.setItem("eko-control-emojis", JSON.stringify(next));
    } catch {
      // ignore
    }
    setEditingIndex(null);
    flashIr(`GUARDADO ${next[editingIndex]}`);
  };

  const btnColors = ["r-btn", "r-btn-cyan", "r-btn-blue", "r-btn-magenta", "r-btn-power"];

  return (
    <main className="remote-stage" onPointerDown={unlockPhoneAudio}>
      <audio ref={htmlAudioRef} playsInline preload="auto" style={{ display: "none" }} />

      <div className="remote-body">
        <div className="ir-header">
          <span style={{ fontSize: "0.78rem", letterSpacing: "0.18em", color: "#a4abc0" }}>
            EKO RM-89 · {transportMode === "supabase" ? "AUTO SYNC" : "LOCAL"}
          </span>
          <div className={`ir-led ${irBlink ? "blink" : ""}`} title="Señal IR" />
        </div>

        <div className="remote-lcd">
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.05rem" }}>
            <span>CH 03 · {roomCode}</span>
            <span>{focusActive ? "FOCUS ON" : "NO SIGNAL"}</span>
          </div>
          <div style={{ fontSize: "1.45rem", lineHeight: 1.08 }}>
            {lastActionMsg
              ? lastActionMsg
              : needsTapToPlay
                ? "TOCA PARA OÍR ▶"
                : playbackState === "waiting"
                  ? "SINCRONIZADO · ESPERANDO TV"
                  : playbackState === "scheduled"
                    ? "INICIANDO EN SYNC…"
                    : playbackState === "playing"
                      ? "PLAY ▶ EN VIVO"
                      : playbackState === "paused"
                        ? "PAUSE ❚❚"
                        : "PAUSADO · FOCUS"}
          </div>
          <div style={{ fontSize: "0.92rem", opacity: 0.85 }}>
            {name} · {audioUrl ? "AUDIO VHS CARGADO" : "AUDIO DEMO"} · RTT {rttMs}MS
          </div>
        </div>

        {/* Aviso solo si el navegador móvil pidió un toque para liberar el audio */}
        {(!audioUnlocked || needsTapToPlay) && (
          <button type="button" className="r-btn r-btn-power" onClick={unlockPhoneAudio}>
            🎧 TOCA AQUÍ PARA ACTIVAR AUDÍFONOS
          </button>
        )}

        {/* Escala de reacciones: de caca a fuego (mantener presionado cambia el emoji) */}
        <div style={{ display: "grid", gap: 10 }}>
          <span className="remote-section-label">
            REACCIONA EN LA TV (DEJA PRESIONADO PARA CAMBIAR EMOJI)
          </span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8 }}>
            {emojis.map((emoji, idx) => (
              <button
                key={idx}
                type="button"
                className={`r-btn ${btnColors[idx] || ""}`}
                style={{ borderRadius: 14, minHeight: 64, padding: 0, fontSize: "1.65rem" }}
                onPointerDown={() => handleEmojiPointerDown(idx)}
                onPointerUp={() => handleEmojiPointerUp(idx)}
                onPointerLeave={cancelLongPress}
                onPointerCancel={cancelLongPress}
                onContextMenu={(e) => e.preventDefault()}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        {/* Selector rápido de emoji al dejar presionado */}
        {editingIndex !== null && (
          <div
            style={{
              background: "#12141a",
              border: "2px solid #474c5b",
              borderRadius: 16,
              padding: 12,
              display: "grid",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="remote-section-label">ELIGE TU EMOJI PARA EL BOTÓN {editingIndex + 1}</span>
              <button
                type="button"
                className="r-btn"
                style={{ minHeight: 32, padding: "4px 10px", fontSize: "0.72rem" }}
                onClick={() => setEditingIndex(null)}
              >
                ✕
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
              {QUICK_PICKER_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  className="r-btn"
                  style={{ minHeight: 44, padding: 0, fontSize: "1.35rem" }}
                  onClick={() => saveEditedEmoji(em)}
                >
                  {em}
                </button>
              ))}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8 }}>
              <input
                className="r-input"
                value={customEmojiInput}
                onChange={(e) => setCustomEmojiInput(e.target.value)}
                placeholder="O escribe tu emoji…"
              />
              <button
                type="button"
                className="r-btn r-btn-blue"
                style={{ padding: "0 14px" }}
                onClick={() => saveEditedEmoji(customEmojiInput)}
              >
                USAR
              </button>
            </div>
          </div>
        )}

        <div style={{ textAlign: "center", fontSize: "0.68rem", letterSpacing: "0.18em", color: "#767d92" }}>
          PONTE AUDÍFONOS · CONTROLA EL VOLUMEN DESDE TU TELÉFONO
        </div>
      </div>
    </main>
  );
}

export default function ControlPage() {
  return (
    <Suspense fallback={<main className="remote-stage"><div className="remote-body">Sincronizando control…</div></main>}>
      <ControlPhoneInner />
    </Suspense>
  );
}
