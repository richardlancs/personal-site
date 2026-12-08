"use client";

import { useEffect, useRef } from "react";

export default function BirdLab() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let stop = () => {};
    import("./birdLab").then(({ startBirdLab }) => {
      if (canvas.current) stop = startBirdLab(canvas.current);
    });
    return () => stop();
  }, []);
  return <canvas ref={canvas} style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh", display: "block", background: "#000" }} />;
}
