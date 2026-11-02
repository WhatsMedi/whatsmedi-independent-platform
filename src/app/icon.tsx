import { ImageResponse } from "next/og";
import symbol from '../../public/brand/icon/whatsmedi-symbol-square-transparent-512.png';

// Retained for compatibility with the existing Next.js icon route. The
// rendered mark is the locked blue-green infinity derivative, never a
// generated replacement or framework default.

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
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse requires a plain image element. */}
        <img src={symbol.src} width="30" height="30" alt="" />
      </div>
    ),
    { ...size },
  );
}
