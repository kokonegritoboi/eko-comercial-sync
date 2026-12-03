import { getSupabaseClient, isSupabaseConfigured } from "./supabase";
import type { PeerPresence, SyncCommand } from "./types";
import type { RealtimeChannel } from "@supabase/supabase-js";

export interface RoomTransportHandlers {
  onCommand: (cmd: SyncCommand) => void;
  onPeersChange: (peers: PeerPresence[]) => void;
  onModeChange: (mode: "supabase" | "local-fallback") => void;
}

export function connectRoomTransport(
  roomCode: string,
  selfPresence: PeerPresence,
  handlers: RoomTransportHandlers
) {
  const channelName = `eko-comercial:${roomCode.toUpperCase()}`;
  const supabase = getSupabaseClient();

  if (supabase && isSupabaseConfigured) {
    handlers.onModeChange("supabase");
    const channel: RealtimeChannel = supabase.channel(channelName, {
      config: {
        broadcast: { self: false },
        presence: { key: selfPresence.clientId },
      },
    });

    channel
      .on("broadcast", { event: "sync" }, ({ payload }) => {
        if (payload) handlers.onCommand(payload as SyncCommand);
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<PeerPresence>();
        const flat: PeerPresence[] = [];
        Object.values(state).forEach((entries) => {
          entries.forEach((entry) => {
            if (entry && entry.clientId) flat.push(entry);
          });
        });
        handlers.onPeersChange(flat);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track(selfPresence);
        }
      });

    return {
      sendCommand: async (cmd: SyncCommand) => {
        await channel.send({
          type: "broadcast",
          event: "sync",
          payload: cmd,
        });
      },
      updatePresence: async (next: PeerPresence) => {
        await channel.track(next);
      },
      disconnect: () => {
        supabase.removeChannel(channel);
      },
    };
  }

  handlers.onModeChange("local-fallback");
  const bc = typeof window !== "undefined" ? new BroadcastChannel(channelName) : null;
  const peersMap = new Map<string, PeerPresence>();
  peersMap.set(selfPresence.clientId, selfPresence);

  const emitPeers = () => handlers.onPeersChange(Array.from(peersMap.values()));

  if (bc) {
    bc.onmessage = (ev) => {
      const msg = ev.data as
        | { kind: "cmd"; payload: SyncCommand }
        | { kind: "presence"; payload: PeerPresence }
        | { kind: "leave"; clientId: string };
      if (!msg) return;
      if (msg.kind === "cmd") handlers.onCommand(msg.payload);
      if (msg.kind === "presence") {
        peersMap.set(msg.payload.clientId, msg.payload);
        emitPeers();
      }
      if (msg.kind === "leave") {
        peersMap.delete(msg.clientId);
        emitPeers();
      }
    };
    bc.postMessage({ kind: "presence", payload: selfPresence });
  }
  emitPeers();

  return {
    sendCommand: async (cmd: SyncCommand) => {
      bc?.postMessage({ kind: "cmd", payload: cmd });
    },
    updatePresence: async (next: PeerPresence) => {
      peersMap.set(next.clientId, next);
      bc?.postMessage({ kind: "presence", payload: next });
      emitPeers();
    },
    disconnect: () => {
      bc?.postMessage({ kind: "leave", clientId: selfPresence.clientId });
      bc?.close();
    },
  };
}
