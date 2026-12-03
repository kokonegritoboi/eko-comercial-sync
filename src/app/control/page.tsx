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
  const [name, setName] = useState(() => `CH-${Math.floor(10 + Math.random() * 89)}`);
  const [connected, setConnected] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [usingDemoAudio, setUsingDemoAudio] = useState(false);
  const [irBlink, setIrBlink] = useState(false);

  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [rttMs, setRttMs] = useState(0);
  const [btLatencyMs, setBtLatencyMs] = useState(0);
  const [manualNudgeMs, setManualNudgeMs] = useState(0);
  const [focusActive, setFocusActive] = useState(true);
  const [playbackState, setPlaybackState] = useState<"waiting" | "scheduled" | "playing" | "paused" | "focus-paused">("waiting");

  const masterRef = useRef({ isPlaying: false, startAtServerMs: 0, mediaOffsetSec: 0 });
  const syncSettingsRef = useRef({ clockOffsetMs, manualNudgeMs, focusActive });
  syncSettingsRef.current = { clockOffsetMs, manualNudgeMs, focusActive };

  const flashIr = () => {
    setIrBlink(true);
    window.setTimeout(() => setIrBlink(false), 140);
  };

  const stopAudioSource = useCallback(() => {
    if (sourceRef.current) {
      try {
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // ignore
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
    flashIr();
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
            bufferRef.current = createDemoBeatBuffer(ctx, 15);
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
    flashIr();
    const next = Math.max(-400, Math.min(400, manualNudgeMs + deltaMs));
    setManualNudgeMs(next);
    syncSettingsRef.current.manualNudgeMs = next;
    if (masterRef.current.isPlaying) {
      scheduleSyncedAudio(masterRef.current.startAtServerMs, masterRef.current.mediaOffsetSec);
    }
  };

  const sendReaction = (emoji: string) => {
    flashIr();
    transportRef.current?.sendCommand({ type: "REACTION", emoji, senderName: name, id: `${clientId}-${Date.now()}` });
  };

  const sendRemote = (action: "PLAY" | "PAUSE" | "RESET") => {
    flashIr();
    transportRef.current?.sendCommand({ type: "REMOTE_CONTROL", action, senderName: name });
  };

  return (
    <main className="remote-stage">
      <div className="remote-body">
        {/* Emisor infrarrojo superior + marca retro */}
        <div className="ir-header">
          <span style={{ fontSize: "0.75rem", letterSpacing: "0.18em", color: "#9da4b8" }}>EKO RM-89</span>
          <div className={`ir-led ${irBlink ? "blink" : ""}`} title="Señal IR" />
        </div>

        {/* Pantalla LCD monocromática retro */}
        <div className="remote-lcd">
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.05rem" }}>
            <span>CH 03 · {roomCode}</span>
            <span>{connected ? (focusActive ? "FOCUS ON" : "NO SIGNAL") : "STANDBY"}</span>
          </div>
          <div style={{ fontSize: "1.4rem", lineHeight: 1.05 }}>
            {!connected && "PRESIONA POWER"}
            {connected && playbackState === "waiting" && "READY · WAIT TV"}
            {connected && playbackState === "scheduled" && "TRACKING SYNC…"}
            {connected && playbackState === "playing" && "PLAY ▶ IN SYNC"}
            {connected && playbackState === "paused" && "PAUSE ❚❚"}
            {connected && playbackState === "focus-paused" && "PAUSED · FOCUS"}
          </div>
          <div style={{ fontSize: "0.95rem", opacity: 0.85 }}>
            RTT {rttMs}MS · BT {btLatencyMs}MS · TRK {manualNudgeMs >= 0 ? `+${manualNudgeMs}` : manualNudgeMs}MS
          </div>
        </div>

        {!connected ? (
          <div style={{ display: "grid", gap: 12 }}>
            <label style={{ display: "grid", gap: 4 }}>
              <span className="remote-section-label" style={{ textAlign: "left" }}>ALIAS EN TV</span>
              <input className="r-input" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <button className="r-btn r-btn-power" onClick={handleConnect} disabled={loadingAudio}>
              {loadingAudio ? "CALIBRANDO CINTA…" : "⏻ POWER / CONECTAR AUDÍFONOS"}
            </button>
          </div>
        ) : (
          <>
            <button className="r-btn r-btn-power on" disabled>
              ⏻ AUDÍFONOS CONECTADOS {usingDemoAudio ? "(DEMO)" : "(VHS)"}
            </button>

            {/* Tracking VHS (ajuste fino de sincronía Bluetooth) */}
            <div style={{ display: "grid", gap: 6 }}>
              <span className="remote-section-label">TRACKING (AJUSTE SINCRONÍA)</span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                <button className="r-btn" onClick={() => adjustNudge(-50)}>◀ −50</button>
                <button className="r-btn" onClick={() => adjustNudge(-manualNudgeMs)}>AUTO</button>
                <button className="r-btn" onClick={() => adjustNudge(50)}>+50 ▶</button>
              </div>
            </div>

            {/* Botones de color tipo teletexto / VCR para reacciones en pantalla */}
            <div style={{ display: "grid", gap: 6 }}>
              <span className="remote-section-label">SEÑAL A PANTALLA TV</span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                <button className="r-btn r-btn-blue" onClick={() => sendReaction("🔥")}>🔥</button>
                <button className="r-btn r-btn-cyan" onClick={() => sendReaction("🎧")}>🎧</button>
                <button className="r-btn r-btn-magenta" onClick={() => sendReaction("🕺")}>🕺</button>
                <button className="r-btn" onClick={() => sendReaction("⚡")}>⚡</button>
              </div>
            </div>

            {/* Botonera física VCR para controlar la TV desde el teléfono */}
            <div style={{ display: "grid", gap: 6, borderTop: "1px solid #353945", paddingTop: 12 }}>
              <span className="remote-section-label">CONTROL VCR (MANDA A LA TV)</span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                <button className="r-btn r-btn-blue" onClick={() => sendRemote("PLAY")}>▶ PLAY</button>
                <button className="r-btn" onClick={() => sendRemote("PAUSE")}>❚❚ PAUSE</button>
                <button className="r-btn r-btn-power" style={{ borderRadius: 10, padding: "12px 8px" }} onClick={() => sendRemote("RESET")}>■ STOP</button>
              </div>
            </div>
          </>
        )}

        <div style={{ textAlign: "center", fontSize: "0.65rem", letterSpacing: "0.2em", color: "#686e80", marginTop: 4 }}>
          VIDEO CASSETTE RECORDER · STEREO HI-FI
        </div>
      </div>
    </main>
  );
}

export default function ControlPage() {
  return (
    <Suspense fallback={<main className="remote-stage"><div className="remote-body">Cargando control…</div></main>}>
      <ControlPhoneInner />
    </Suspense>
  );
}
