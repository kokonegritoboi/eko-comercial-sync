import { getSupabaseClient, isSupabaseConfigured } from "./supabase";

export const MEDIA_BUCKET = "eko-comercial";

export function getRoomMediaPaths(roomCode: string) {
  const safe = roomCode.toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  return {
    videoPath: `${safe}/video.mp4`,
    audioPath: `${safe}/audio.mp3`,
  };
}

export function getPublicMediaUrl(path: string, bustCache = true): string | null {
  const supabase = getSupabaseClient();
  if (!supabase || !isSupabaseConfigured) return null;
  const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path);
  if (!data?.publicUrl) return null;
  return bustCache ? `${data.publicUrl}?v=${Date.now()}` : data.publicUrl;
}

export async function uploadRoomMedia(
  roomCode: string,
  kind: "video" | "audio",
  file: File
): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase || !isSupabaseConfigured) {
    throw new Error("Supabase no está configurado en este entorno.");
  }
  const paths = getRoomMediaPaths(roomCode);
  const path = kind === "video" ? paths.videoPath : paths.audioPath;

  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, {
    upsert: true,
    cacheControl: "60",
    contentType: file.type || (kind === "video" ? "video/mp4" : "audio/mpeg"),
  });

  if (error) {
    throw new Error(error.message);
  }

  const url = getPublicMediaUrl(path, true);
  if (!url) throw new Error("No se pudo obtener la URL pública del archivo.");
  return url;
}

export async function checkExistingRoomMedia(roomCode: string): Promise<{
  videoUrl: string | null;
  audioUrl: string | null;
}> {
  const paths = getRoomMediaPaths(roomCode);
  const vUrl = getPublicMediaUrl(paths.videoPath, true);
  const aUrl = getPublicMediaUrl(paths.audioPath, true);

  const probe = async (url: string | null) => {
    if (!url) return null;
    try {
      const res = await fetch(url, { method: "HEAD", cache: "no-store" });
      return res.ok ? url : null;
    } catch {
      return null;
    }
  };

  const [videoUrl, audioUrl] = await Promise.all([probe(vUrl), probe(aUrl)]);
  return { videoUrl, audioUrl };
}
