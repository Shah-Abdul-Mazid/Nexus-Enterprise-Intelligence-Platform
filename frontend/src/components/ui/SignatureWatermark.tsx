"use client";

import React from "react";
import Image from "next/image";
import whiteSignatureAsset from "@/assets/signatures/myphotosign_292447_w.png";
import blackSignatureAsset from "@/assets/signatures/myphotosign_292447_b.png";

interface SignatureWatermarkProps {
  variant?: "inline" | "overlay";
  tone?: "light" | "dark";
  className?: string;
}

/**
 * Renders the bundled Nexus signature watermark (`myphotosign_292447_w.png` for
 * dark surfaces and `myphotosign_292447_b.png` for light surfaces).
 *
 * Note: Client-side attributes (pointer-events-none, user-select: none,
 * draggable=false, and context-menu suppression) only deter casual copying
 * and screenshot/DOM-save friction; they do not provide DRM-grade security.
 */
export const SignatureWatermark: React.FC<SignatureWatermarkProps> = ({
  variant = "inline",
  tone = "light",
  className = "",
}) => {
  const asset = tone === "light" ? whiteSignatureAsset : blackSignatureAsset;

  if (variant === "overlay") {
    return (
      <div
        aria-hidden="true"
        onContextMenu={(e) => e.preventDefault()}
        className={`pointer-events-none fixed bottom-4 right-4 z-40 select-none opacity-70 transition-opacity hover:opacity-90 ${className}`}
      >
        <Image
          src={asset}
          alt="Nexus Intelligence Verified Signature"
          unoptimized
          draggable={false}
          className="h-10 w-auto object-contain drop-shadow"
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
        src={asset}
        alt="Nexus Intelligence Verified Signature"
        unoptimized
        draggable={false}
        className="pointer-events-none h-7 w-auto object-contain opacity-90"
      />
      <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
        Verified Build
      </span>
    </div>
  );
};
