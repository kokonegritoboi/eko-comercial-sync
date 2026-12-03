export interface ClockCalibration {
  offsetMs: number;
  rttMs: number;
}

export async function calibrateClock(samples = 5): Promise<ClockCalibration> {
  const results: ClockCalibration[] = [];

  for (let i = 0; i < samples; i++) {
    try {
      const t0 = performance.now();
      const localBefore = Date.now();
      const res = await fetch(`/api/time?n=${i}&t=${localBefore}`, {
        cache: "no-store",
      });
      const t1 = performance.now();
      if (!res.ok) continue;
      const data = (await res.json()) as { serverTime: number };
      const rttMs = t1 - t0;
      const estimatedClientAtServer = localBefore + rttMs / 2;
      const offsetMs = data.serverTime - estimatedClientAtServer;
      results.push({ offsetMs, rttMs });
    } catch {
      // Ignora pings fallidos
    }
    await new Promise((r) => setTimeout(r, 80));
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

export function createDemoBeatBuffer(ctx: AudioContext, durationSec = 45): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * durationSec;
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const bpm = 128;
  const beatSamples = Math.floor((60 / bpm) * sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const posInBeat = i % beatSamples;
      const beatIndex = Math.floor(i / beatSamples);
      const t = posInBeat / sampleRate;
      const isDownbeat = beatIndex % 4 === 0;
      const isDrop = i / sampleRate >= 15;

      const kickEnv = Math.exp(-t * (isDrop ? 16 : 22));
      const kickFreq = isDownbeat ? 110 : 85;
      const kick = Math.sin(2 * Math.PI * kickFreq * t * Math.exp(-t * 4)) * kickEnv * (isDrop ? 0.55 : 0.3);

      const hatPos = (i + Math.floor(beatSamples / 2)) % beatSamples;
      const hatT = hatPos / sampleRate;
      const hat = isDrop ? (Math.random() * 2 - 1) * Math.exp(-hatT * 45) * 0.12 : 0;

      data[i] = Math.max(-0.9, Math.min(0.9, kick + hat));
    }
  }
  return buffer;
}
