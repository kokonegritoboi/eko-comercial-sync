"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  calibrateClock,
  createDemoBeatBuffer,
  getAudioOutputLatencySec,
  getServerNow,
} from "@/lib/syncClock";
import { connectRoomTransport } from "@/lib/roomTransport";
import type { PeerPresence, SyncCommand } from "@/lib/types";

function ControlPhoneInner() {
  const searchParams = useSearchParams();
  const roomCode = (searchParams.get("room") || "EKO-LIVE").toUpperCase();

  const audioCtxRef = useRef<AudioContext | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const transportRef = useRef<ReturnType<typeof connectRoomTransport> | null>(null);

  const [clientId] = useState(() => `phone-${Math.random().toString(36).slice(2, 8)}`);
  const [name, setName] = useState(() => `Control ${Math.floor(10 + Math.random() * 89)}`);
  const [connected, setConnected] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [usingDemoAudio, setUsingDemoAudio] = useState(false);

  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [rttMs, setRttMs] = useState(0);
  const [btLatencyMs, setBtLatencyMs] = useState(0);
  const [manualNudgeMs, setManualNudgeMs] = useState(0);
  const [hostMode, setHostMode] = useState(false);
  const [focusActive, setFocusActive] = useState(true);
  const [playbackState, setPlaybackState] = useState<"waiting" | "scheduled" | "playing" | "paused" | "focus-paused">("waiting");

  const masterRef = useRef({ isPlaying: false, startAtServerMs: 0, mediaOffsetSec: 0 });
  const syncSettingsRef = useRef({ clockOffsetMs, manualNudgeMs, focusActive });
  syncSettingsRef.current = { clockOffsetMs, manualNudgeMs, focusActive };

  const stopAudioSource = useCallback(() => {
    if (sourceRef.current) {
      try {
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // Ignora si ya terminó
      }
      sourceRef.current = null;
    }
  }, []);

  const scheduleSyncedAudio = useCallback(
    (startAtServerMs: number, mediaOffsetSec: number) => {
      const ctx = audioCtxRef.current;
      const buffer = bufferRef.current;
      if (!ctx || !buffer) return;

      stopAudioSource();
      if (!syncSettingsRef.current.focusActive) {
        setPlaybackState("focus-paused");
        return;
      }

      const nowServer = getServerNow(syncSettingsRef.current.clockOffsetMs);
      const outputLatencySec = getAudioOutputLatencySec(ctx);
      setBtLatencyMs(Math.round(outputLatencySec * 1000));

      const nudgeSec = syncSettingsRef.current.manualNudgeMs / 1000;
      const delaySec = (startAtServerMs - nowServer) / 1000 - outputLatencySec - nudgeSec;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      sourceRef.current = source;

      if (delaySec >= 0) {
        const clampedOffset = Math.max(0, Math.min(buffer.duration - 0.05, mediaOffsetSec));
        source.start(ctx.currentTime + delaySec, clampedOffset);
        setPlaybackState("scheduled");
        window.setTimeout(() => {
          if (sourceRef.current === source && syncSettingsRef.current.focusActive) {
            setPlaybackState("playing");
          }
        }, Math.round(delaySec * 1000));
      } else {
        const elapsedSec = mediaOffsetSec + Math.abs(delaySec);
        if (elapsedSec >= buffer.duration) {
          setPlaybackState("waiting");
          return;
        }
        source.start(0, Math.max(0, elapsedSec));
        setPlaybackState("playing");
      }
    },
    [stopAudioSource]
  );

  const handleConnect = async () => {
    setLoadingAudio(true);
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      await ctx.resume();
      audioCtxRef.current = ctx;

      const [cal] = await Promise.all([
        calibrateClock(5),
        (async () => {
          try {
            const res = await fetch("/media/comercial-audifonos.mp3", { cache: "force-cache" });
            if (!res.ok) throw new Error("MP3 no encontrado");
            const arr = await res.arrayBuffer();
            bufferRef.current = await ctx.decodeAudioData(arr);
            setUsingDemoAudio(false);
          } catch {
            bufferRef.current = createDemoBeatBuffer(ctx, 45);
            setUsingDemoAudio(true);
          }
        })(),
      ]);

      setClockOffsetMs(cal.offsetMs);
      setRttMs(cal.rttMs);
      setBtLatencyMs(Math.round(getAudioOutputLatencySec(ctx) * 1000));
      setConnected(true);
    } finally {
      setLoadingAudio(false);
    }
  };

  useEffect(() => {
    if (!connected) return;
    const self: PeerPresence = {
      clientId,
      name,
      role: "control",
      ready: true,
      focusActive: true,
      latencyMs: rttMs,
      joinedAt: Date.now(),
    };

    const transport = connectRoomTransport(roomCode, self, {
      onModeChange: () => {},
      onPeersChange: () => {},
      onCommand: (cmd: SyncCommand) => {
        if (cmd.type === "PLAY_AT") {
          masterRef.current = { isPlaying: true, startAtServerMs: cmd.startAtServerMs, mediaOffsetSec: cmd.mediaOffsetSec };
          scheduleSyncedAudio(cmd.startAtServerMs, cmd.mediaOffsetSec);
        } else if (cmd.type === "PAUSE") {
          masterRef.current = { isPlaying: false, startAtServerMs: 0, mediaOffsetSec: cmd.mediaOffsetSec };
          stopAudioSource();
          setPlaybackState("paused");
        } else if (cmd.type === "RESET") {
          masterRef.current = { isPlaying: false, startAtServerMs: 0, mediaOffsetSec: 0 };
          stopAudioSource();
          setPlaybackState("waiting");
        }
      },
    });

    transportRef.current = transport;
    transport.sendCommand({ type: "REQUEST_STATE", requesterId: clientId });
    return () => {
      stopAudioSource();
      transport.disconnect();
    };
  }, [connected, clientId, name, roomCode, rttMs, scheduleSyncedAudio, stopAudioSource]);

  useEffect(() => {
    if (!connected) return;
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
        stopAudioSource();
        if (masterRef.current.isPlaying) setPlaybackState("focus-paused");
      } else if (masterRef.current.isPlaying) {
        audioCtxRef.current?.resume();
        scheduleSyncedAudio(masterRef.current.startAtServerMs, masterRef.current.mediaOffsetSec);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [connected, clientId, name, rttMs, scheduleSyncedAudio, stopAudioSource]);

  const adjustNudge = (deltaMs: number) => {
    const next = Math.max(-400, Math.min(400, manualNudgeMs + deltaMs));
    setManualNudgeMs(next);
    syncSettingsRef.current.manualNudgeMs = next;
    if (masterRef.current.isPlaying) {
      scheduleSyncedAudio(masterRef.current.startAtServerMs, masterRef.current.mediaOffsetSec);
    }
  };

  const sendReaction = (emoji: string) => {
    transportRef.current?.sendCommand({ type: "REACTION", emoji, senderName: name, id: `${clientId}-${Date.now()}` });
  };

  const sendRemote = (action: "PLAY" | "PAUSE" | "RESET") => {
    transportRef.current?.sendCommand({ type: "REMOTE_CONTROL", action, senderName: name });
  };

  return (
    <main className="shell" style={{ maxWidth: 460, justifyContent: "center" }}>
      {!connected ? (
        <div className="card" style={{ display: "grid", gap: 16 }}>
          <span className="pill" style={{ width: "fit-content" }}>SALA <strong>{roomCode}</strong></span>
          <h1 style={{ fontSize: "1.6rem" }}>Conecta tus audífonos</h1>
          <p className="muted" style={{ lineHeight: 1.5 }}>
            Tu teléfono funcionará como control y receptor de audio sincronizado con la pantalla TV. No salgas de esta
            pestaña o se pausará el beat.
          </p>
          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: "0.85rem", color: "var(--muted)" }}>Tu alias</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="btn btn-primary" style={{ padding: "16px 20px", fontSize: "1.05rem" }} onClick={handleConnect} disabled={loadingAudio}>
            {loadingAudio ? "Calibrando reloj y audio…" : "Conectar audífonos y entrar"}
          </button>
        </div>
      ) : (
        <div className="card" style={{ display: "grid", gap: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="pill">SALA <strong>{roomCode}</strong></span>
            <span className="pill" style={{ color: focusActive ? "var(--accent)" : "var(--danger)" }}>
              {focusActive ? "Modo Enfoque activo" : "Audio pausado"}
            </span>
          </div>

          <div style={{ padding: 20, borderRadius: 14, background: "var(--bg)", border: "1px solid var(--border)", textAlign: "center", display: "grid", gap: 6 }}>
            <strong style={{ fontSize: "1.25rem" }}>
              {playbackState === "waiting" && "Listo · Esperando señal de la TV"}
              {playbackState === "scheduled" && "Sincronizando arranque…"}
              {playbackState === "playing" && "Escuchando en vivo con la TV"}
              {playbackState === "paused" && "Comercial en pausa"}
              {playbackState === "focus-paused" && "Saliste de la app · Beat pausado"}
            </strong>
            <span className="muted" style={{ fontSize: "0.82rem" }}>
              Red {rttMs} ms · Compensación BT {btLatencyMs} ms · Ajuste {manualNudgeMs >= 0 ? `+${manualNudgeMs}` : manualNudgeMs} ms
            </span>
            {usingDemoAudio && (
              <span className="muted" style={{ fontSize: "0.78rem" }}>
                Usando beat de prueba (sube public/media/comercial-audifonos.mp3 cuando esté listo)
              </span>
            )}
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            <span style={{ fontSize: "0.85rem", color: "var(--muted)" }}>Ajuste fino de sincronía</span>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
              <button className="btn" onClick={() => adjustNudge(-50)}>−50 ms</button>
              <button className="btn" onClick={() => adjustNudge(-manualNudgeMs)}>0 ms</button>
              <button className="btn" onClick={() => adjustNudge(50)}>+50 ms</button>
            </div>
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            <span style={{ fontSize: "0.85rem", color: "var(--muted)" }}>Reacción en pantalla TV</span>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
              {["🔥", "🎧", "🕺", "⚡"].map((emoji) => (
                <button key={emoji} className="btn" style={{ fontSize: "1.3rem" }} onClick={() => sendReaction(emoji)}>
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14, display: "grid", gap: 10 }}>
            <button className="btn" onClick={() => setHostMode((v) => !v)}>
              {hostMode ? "Ocultar controles de TV" : "Usar este teléfono como control remoto de la TV"}
            </button>
            {hostMode && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                <button className="btn btn-primary" onClick={() => sendRemote("PLAY")}>Play TV</button>
                <button className="btn" onClick={() => sendRemote("PAUSE")}>Pausa</button>
                <button className="btn btn-danger" onClick={() => sendRemote("RESET")}>Reset</button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default function ControlPage() {
  return (
    <Suspense fallback={<main className="shell"><div className="card">Cargando control…</div></main>}>
      <ControlPhoneInner />
    </Suspense>
  );
}
