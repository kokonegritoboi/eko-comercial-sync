export interface ClockCalibration {
  offsetMs: number;
  rttMs: number;
}

export async function calibrateClock(samples = 5): Promise<ClockCalibration> {
  const results: ClockCalibration[] = [];

  for (let i = 0; i < samples; i++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2000);
    try {
      const t0 = performance.now();
      const localBefore = Date.now();
      const res = await fetch(`/api/time?n=${i}&t=${localBefore}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      const t1 = performance.now();
      if (!res.ok) continue;
      const data = (await res.json()) as { serverTime: number };
      const rttMs = t1 - t0;
      const estimatedClientAtServer = localBefore + rttMs / 2;
      const offsetMs = data.serverTime - estimatedClientAtServer;
      results.push({ offsetMs, rttMs });
    } catch {
      // Ignora pings lentos o fallidos para no bloquear móviles
    } finally {
      window.clearTimeout(timer);
    }
    await new Promise((r) => setTimeout(r, 60));
  }

  if (results.length === 0) {
    return { offsetMs: 0, rttMs: 0 };
  }

  results.sort((a, b) => a.rttMs - b.rttMs);
  const best = results.slice(0, Math.min(3, results.length));
  const avgOffset = best.reduce((acc, item) => acc + item.offsetMs, 0) / best.length;
  const avgRtt = best.reduce((acc, item) => acc + item.rttMs, 0) / best.length;

  return {
    offsetMs: Math.round(avgOffset),
    rttMs: Math.round(avgRtt),
  };
}

export function getServerNow(offsetMs: number): number {
  return Date.now() + offsetMs;
}

export function getAudioOutputLatencySec(ctx: AudioContext): number {
  const anyCtx = ctx as AudioContext & { outputLatency?: number; baseLatency?: number };
  if (typeof anyCtx.outputLatency === "number" && anyCtx.outputLatency > 0) {
    return anyCtx.outputLatency;
  }
  if (typeof anyCtx.baseLatency === "number" && anyCtx.baseLatency > 0) {
    return anyCtx.baseLatency;
  }
  return 0;
}

export function detectOutputLatencyMs(): number {
  if (typeof window === "undefined") return 0;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return 0;
    const ctx = new AudioCtx();
    const sec = getAudioOutputLatencySec(ctx);
    ctx.close().catch(() => {});
    return Math.round(Math.min(0.45, Math.max(0, sec)) * 1000);
  } catch {
    return 0;
  }
}

/**
 * Ajuste gradual de velocidad para absorber desfases entre 45 ms y 350 ms sin saltos ni glitches.
 * driftMs > 0 significa que el audio local va adelantado respecto a la TV -> frenar ligeramente.
 * driftMs < 0 significa que el audio local va atrasado respecto a la TV -> acelerar ligeramente.
 */
export function computeSyncPlaybackRate(driftMs: number): number {
  if (Math.abs(driftMs) <= 45) return 1.0;
  const delta = Math.max(-0.04, Math.min(0.04, -driftMs / 4500));
  return Number((1 + delta).toFixed(4));
}

/**
 * Genera un WAV PCM16 de 8 s con dither inaudible (-84 dB, muestras +-2 no nulas)
 * para que iOS/Android mantengan activa la sesión de audio al bloquear la pantalla.
 */
export function createKeepAliveWavUrl(durationSec = 8): string {
  const sampleRate = 8000;
  const numSamples = sampleRate * durationSec;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const sample = i % 2 === 0 ? 2 : -2;
    view.setInt16(44 + i * 2, sample, true);
  }

  const blob = new Blob([buffer], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}

export function createDemoBeatBuffer(ctx: AudioContext, durationSec = 15): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * durationSec;
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const bpm = 120;
  const beatSamples = Math.floor((60 / bpm) * sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const sec = i / sampleRate;
      const posInBeat = i % beatSamples;
      const t = posInBeat / sampleRate;
      const isDrop = sec >= 6;

      const kickEnv = Math.exp(-t * (isDrop ? 16 : 22));
      const kickFreq = isDrop ? 115 : 85;
      const kick = Math.sin(2 * Math.PI * kickFreq * t * Math.exp(-t * 5)) * kickEnv * (isDrop ? 0.65 : 0.35);

      let synth = 0;
      if (isDrop) {
        const gate = posInBeat < beatSamples * 0.45 ? 1.0 : 0.25;
        synth =
          (Math.sin(2 * Math.PI * 220 * sec) +
            0.6 * Math.sin(2 * Math.PI * 277.18 * sec) +
            0.5 * Math.sin(2 * Math.PI * 329.63 * sec)) *
          0.14 *
          gate;
      }
      data[i] = Math.max(-0.92, Math.min(0.92, kick + synth));
    }
  }
  return buffer;
}
