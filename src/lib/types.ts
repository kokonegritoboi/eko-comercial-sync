export type SyncCommand =
  | {
      type: "PLAY_AT";
      startAtServerMs: number;
      mediaOffsetSec: number;
      sentAtServerMs: number;
    }
  | {
      type: "PAUSE";
      mediaOffsetSec: number;
      sentAtServerMs: number;
    }
  | {
      type: "RESET";
      sentAtServerMs: number;
    }
  | {
      type: "REQUEST_STATE";
      requesterId: string;
    }
  | {
      type: "REMOTE_CONTROL";
      action: "PLAY" | "PAUSE" | "RESET";
      senderName: string;
    }
  | {
      type: "REACTION";
      emoji: string;
      senderName: string;
      id: string;
    };

export interface PeerPresence {
  clientId: string;
  name: string;
  role: "tv" | "control";
  ready: boolean;
  focusActive: boolean;
  latencyMs: number;
  joinedAt: number;
}
