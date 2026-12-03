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
import { checkExistingRoomMedia } from "@/lib/mediaStorage";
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
  const [transportMode, setTransportMode] = useState<"supabase" | "local-fallback">("local-fallback");
  const [irBlink, setIrBlink] = useState(false);
  const [lastActionMsg, setLastActionMsg] = useState<string>("");

  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [rttMs, setRttMs] = useState(0);
  const [btLatencyMs, setBtLatencyMs] = useState(0);
  const [manualNudgeMs, setManualNudgeMs] = useState(0);
  const [focusActive, setFocusActive] = useState(true);
  const [playbackState, setPlaybackState] = useState<"waiting" | "scheduled" | "playing" | "paused" | "focus-paused">("waiting");

  const masterRef = useRef({ isPlaying: false, startAtServerMs: 0, mediaOffsetSec: 0 });
  const syncSettingsRef = useRef({ clockOffsetMs, manualNudgeMs, focusActive });
  syncSettingsRef.current = { clockOffsetMs, manualNudgeMs, focusActive };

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

  const loadAudioBuffer = useCallback(async (ctx: AudioContext, preferredUrl?: string | null) => {
    const candidates = [preferredUrl, "/media/comercial-audifonos.mp3"].filter(Boolean) as string[];
    for (const url of candidates) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 6000);
      try {
        const res = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (!res.ok) continue;
        const arr = await res.arrayBuffer();
        bufferRef.current = await ctx.decodeAudioData(arr);
        setUsingDemoAudio(false);
        return;
      } catch {
        // intentar siguiente candidato
      } finally {
        window.clearTimeout(timer);
      }
    }
    bufferRef.current = createDemoBeatBuffer(ctx, 15);
    setUsingDemoAudio(true);
  }, []);

  const playTestBeep = () => {
    flashIr("PROBANDO AUDÍFONOS");
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.22, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  };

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

      ctx.resume().catch(() => {});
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
        const elapsedSec = (mediaOffsetSec + Math.abs(delaySec)) % buffer.duration;
        source.start(0, Math.max(0, elapsedSec));
        setPlaybackState("playing");
      }
    },
    [stopAudioSource]
  );

  const handleConnect = async () => {
    flashIr("CONECTANDO…");
    setLoadingAudio(true);
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      await ctx.resume();
      audioCtxRef.current = ctx;

      const [cal, existing] = await Promise.all([calibrateClock(4), checkExistingRoomMedia(roomCode)]);
      await loadAudioBuffer(ctx, existing.audioUrl);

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
      onModeChange: setTransportMode,
      onPeersChange: () => {},
      onCommand: async (cmd: SyncCommand) => {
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
        } else if (cmd.type === "MEDIA_UPDATED" && audioCtxRef.current) {
          flashIr("NUEVO AUDIO");
          await loadAudioBuffer(audioCtxRef.current, cmd.audioUrl);
        }
      },
    });

    transportRef.current = transport;
    transport.sendCommand({ type: "REQUEST_STATE", requesterId: clientId });
    return () => {
      stopAudioSource();
      transport.disconnect();
    };
  }, [connected, clientId, name, roomCode, rttMs, scheduleSyncedAudio, stopAudioSource, loadAudioBuffer]);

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
    flashIr(`TRK ${next >= 0 ? `+${next}` : next}MS`);
    setManualNudgeMs(next);
    syncSettingsRef.current.manualNudgeMs = next;
    if (masterRef.current.isPlaying) {
      scheduleSyncedAudio(masterRef.current.startAtServerMs, masterRef.current.mediaOffsetSec);
    }
  };

  const sendReaction = (emoji: string) => {
    flashIr(`ENVIADO ${emoji}`);
    transportRef.current?.sendCommand({
      type: "REACTION",
      emoji,
      senderName: name,
      id: `${clientId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    });
  };

  return (
    <main className="remote-stage">
      <div className="remote-body">
        <div className="ir-header">
          <span style={{ fontSize: "0.78rem", letterSpacing: "0.18em", color: "#a4abc0" }}>
            EKO RM-89 · {connected ? (transportMode === "supabase" ? "ONLINE" : "LOCAL") : "OFF"}
          </span>
          <div className={`ir-led ${irBlink ? "blink" : ""}`} title="Señal IR" />
        </div>

        <div className="remote-lcd">
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.05rem" }}>
            <span>CH 03 · {roomCode}</span>
            <span>{connected ? (focusActive ? "FOCUS ON" : "NO SIGNAL") : "STANDBY"}</span>
          </div>
          <div style={{ fontSize: "1.45rem", lineHeight: 1.08 }}>
            {lastActionMsg
              ? lastActionMsg
              : !connected
                ? "PRESIONA POWER"
                : playbackState === "waiting"
                  ? "READY · WAIT TV"
                  : playbackState === "scheduled"
                    ? "TRACKING SYNC…"
                    : playbackState === "playing"
                      ? "PLAY ▶ IN SYNC"
                      : playbackState === "paused"
                        ? "PAUSE ❚❚"
                        : "PAUSED · FOCUS"}
          </div>
          <div style={{ fontSize: "0.95rem", opacity: 0.85 }}>
            RTT {rttMs}MS · BT {btLatencyMs}MS · TRK {manualNudgeMs >= 0 ? `+${manualNudgeMs}` : manualNudgeMs}MS
          </div>
        </div>

        {!connected ? (
          <div style={{ display: "grid", gap: 12 }}>
            <label style={{ display: "grid", gap: 5 }}>
              <span className="remote-section-label" style={{ textAlign: "left" }}>TU ALIAS EN TV</span>
              <input className="r-input" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <button type="button" className="r-btn r-btn-power" onClick={handleConnect} disabled={loadingAudio}>
              {loadingAudio ? "CALIBRANDO CINTA…" : "⏻ POWER / CONECTAR AUDÍFONOS"}
            </button>
          </div>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8 }}>
              <button type="button" className="r-btn r-btn-power on" disabled style={{ minHeight: 48, fontSize: "0.82rem" }}>
                ⏻ CONECTADO {usingDemoAudio ? "(DEMO)" : "(VHS)"}
              </button>
              <button type="button" className="r-btn" onClick={playTestBeep} style={{ padding: "0 14px" }}>
                🔊 TEST
              </button>
            </div>

            {/* Reacciones en vivo estilo Instagram Live (SIN controles Play/Pause/Stop) */}
            <div style={{ display: "grid", gap: 8 }}>
              <span className="remote-section-label">MANDAR REACCIÓN EN VIVO A LA TV</span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 7 }}>
                <button type="button" className="r-btn r-btn-power" style={{ borderRadius: 12, minHeight: 54, padding: 0, fontSize: "1.4rem" }} onClick={() => sendReaction("❤️")}>❤️</button>
                <button type="button" className="r-btn r-btn-blue" style={{ minHeight: 54, padding: 0, fontSize: "1.4rem" }} onClick={() => sendReaction("🔥")}>🔥</button>
                <button type="button" className="r-btn r-btn-cyan" style={{ minHeight: 54, padding: 0, fontSize: "1.4rem" }} onClick={() => sendReaction("🎧")}>🎧</button>
                <button type="button" className="r-btn r-btn-magenta" style={{ minHeight: 54, padding: 0, fontSize: "1.4rem" }} onClick={() => sendReaction("🕺")}>🕺</button>
                <button type="button" className="r-btn r-btn-gold" style={{ minHeight: 54, padding: 0, fontSize: "1.4rem" }} onClick={() => sendReaction("⚡")}>⚡</button>
              </div>
            </div>

            <div style={{ display: "grid", gap: 6, borderTop: "1px solid #353945", paddingTop: 12 }}>
              <span className="remote-section-label">TRACKING (AJUSTE SINCRONÍA BLUETOOTH)</span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                <button type="button" className="r-btn" onClick={() => adjustNudge(-50)}>◀ −50</button>
                <button type="button" className="r-btn" onClick={() => adjustNudge(-manualNudgeMs)}>AUTO</button>
                <button type="button" className="r-btn" onClick={() => adjustNudge(50)}>+50 ▶</button>
              </div>
            </div>
          </>
        )}

        <div style={{ textAlign: "center", fontSize: "0.65rem", letterSpacing: "0.2em", color: "#686e80", marginTop: 2 }}>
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
