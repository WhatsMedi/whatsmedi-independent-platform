import { ImageResponse } from "next/og";
import symbol from '../../public/brand/pwa/icon-512x512.png';

// Retained for compatibility with the existing Next.js icon route. The
// rendered mark is the locked blue-green WhatsMedi asset, never a generated
// replacement or framework default.

export const runtime = "edge";
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#ffffff",
          borderRadius: 8,
        }}
      >
        <img src={symbol.src} width="32" height="32" alt="" />
      </div>
    ),
    { ...size },
  );
}
