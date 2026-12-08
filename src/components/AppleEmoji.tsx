"use client";

import { useState } from "react";

const APPLE_CDN = "https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64";

function emojiToCodepoints(emoji: string, stripFe0f: boolean): string {
  const cps: string[] = [];
  for (const ch of Array.from(emoji)) {
    const cp = ch.codePointAt(0);
    if (!cp) continue;
    if (stripFe0f && cp === 0xfe0f) continue;
    cps.push(cp.toString(16));
  }
  return cps.join("-");
}

interface AppleEmojiProps {
  emoji: string;
  size?: number;
  className?: string;
}

export default function AppleEmoji({ emoji, size = 48, className = "" }: AppleEmojiProps) {
  const [attempt, setAttempt] = useState<0 | 1 | 2>(0);

  if (attempt === 2) {
    return (
      <span className={className} style={{ fontSize: size, lineHeight: 1 }}>
        {emoji}
      </span>
    );
  }

  const code = attempt === 0 ? emojiToCodepoints(emoji, true) : emojiToCodepoints(emoji, false);
  const src = `${APPLE_CDN}/${code}.png`;

  return (
    <img
      src={src}
      alt={emoji}
      width={size}
      height={size}
      draggable={false}
      className={`apple-emoji-img ${className}`}
      style={{
        width: size,
        height: size,
        objectFit: "contain",
        display: "inline-block",
        verticalAlign: "middle",
        userSelect: "none",
      }}
      onError={() => {
        setAttempt((prev) => (prev === 0 ? 1 : 2));
      }}
    />
  );
}
