"use client";

import React from "react";
import Image from "next/image";
import signatureAsset from "@/assets/signatures/myphotosign_292447_b.png";

interface SignatureWatermarkProps {
  variant?: "inline" | "overlay";
  className?: string;
}

/**
 * Renders the bundled Nexus signature watermark (`myphotosign_292447_b.png`).
 *
 * Note: Client-side attributes (pointer-events-none, user-select: none,
 * draggable=false, and context-menu suppression) only deter casual copying
 * and screenshot/DOM-save friction; they do not provide DRM-grade security.
 */
export const SignatureWatermark: React.FC<SignatureWatermarkProps> = ({
  variant = "inline",
  className = "",
}) => {
  if (variant === "overlay") {
    return (
      <div
        aria-hidden="true"
        onContextMenu={(e) => e.preventDefault()}
        className={`pointer-events-none fixed bottom-4 right-4 z-40 select-none opacity-35 transition-opacity hover:opacity-50 ${className}`}
      >
        <Image
          src={signatureAsset}
          alt="Nexus Intelligence Verified Signature"
          draggable={false}
          className="h-9 w-auto object-contain invert brightness-200 drop-shadow"
        />
      </div>
    );
  }

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className={`inline-flex select-none items-center gap-2 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 ${className}`}
    >
      <Image
        src={signatureAsset}
        alt="Nexus Intelligence Verified Signature"
        draggable={false}
        className="pointer-events-none h-6 w-auto object-contain invert brightness-200 opacity-80"
      />
      <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
        Verified Build
      </span>
    </div>
  );
};
