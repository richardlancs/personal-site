"use client";

// The material lab's page (development only; see Lab.ts)
import { useEffect, useRef } from "react";
import type { LabText } from "./Lab";

export default function MaterialLab({ text }: { text: LabText }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let lab: import("./Lab").Lab | null = null;
    let gui: { destroy(): void } | null = null;
    let gone = false;
    import("./Lab").then(async (m) => {
      if (gone || !canvas.current) return;
      lab = new m.Lab(canvas.current, text);
      (window as unknown as { __lab: unknown }).__lab = lab;
      if (!location.search.includes("nogui")) gui = await m.labPanel(lab);
      document.documentElement.dataset.lab = "ready";
    });
    return () => {
      gone = true;
      gui?.destroy();
      lab?.dispose();
    };
  }, [text]);
  return <canvas ref={canvas} style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh", zIndex: 1000, background: "#000" }} />;
}
