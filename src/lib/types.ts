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
      type: "MEDIA_UPDATED";
      videoUrl: string | null;
      audioUrl: string | null;
      updatedAt: number;
    }
  | {
      type: "REACTION";
      emoji: string;
      senderName: string;
      id: string;
    }
  | {
      type: "PRESENTATION_STATE";
      viewMode: "tv" | "slides";
      slideIndex: number;
      focusPaused?: boolean;
      selectedPackage?: number;
      rouletteSpin?: number;
      emojisEnabled?: boolean;
      tvMuted?: boolean;
    };

export interface PeerPresence {
  clientId: string;
  name: string;
  role: "tv" | "control" | "maestro";
  ready: boolean;
  focusActive: boolean;
  latencyMs: number;
  joinedAt: number;
}
