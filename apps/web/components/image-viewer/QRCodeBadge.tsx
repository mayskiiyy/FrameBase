"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QRCodeBadge({ value }: { value: string }) {
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: "svg",
      margin: 1,
      width: 128,
      color: {
        dark: "#1B1C1B",
        light: "#FFFFFF"
      }
    })
      .then((out) => {
        if (active) setSvg(out);
      })
      .catch(() => {
        if (active) setSvg("");
      });
    return () => {
      active = false;
    };
  }, [value]);

  if (!svg) return null;

  return (
    <div
      className="inline-block overflow-hidden rounded-xl bg-white p-2"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
