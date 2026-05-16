"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { useParams } from "next/navigation";

type Status = "idle" | "requesting" | "streaming" | "error";

export default function CameraPage() {
  const { id } = useParams<{ id: string }>();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [status, setStatus] = useState<Status>("idle");
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [frameCount, setFrameCount] = useState(0);
  const [error, setError] = useState("");

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (intervalRef.current) clearInterval(intervalRef.current);
  }, []);

  const sendFrame = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")!.drawImage(video, 0, 0);

    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        try {
          await fetch(`/api/camera-stream/${id}/frame`, {
            method: "POST",
            headers: { "Content-Type": "image/jpeg" },
            body: blob,
          });
          setFrameCount((n) => n + 1);
        } catch {
          // Network hiccup — keep streaming, next frame will retry
        }
      },
      "image/jpeg",
      0.75
    );
  }, [id]);

  const startStream = useCallback(async () => {
    setStatus("requesting");
    setError("");
    stopStream();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setStatus("streaming");
      intervalRef.current = setInterval(sendFrame, 3000);
      sendFrame();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Camera access denied");
      setStatus("error");
    }
  }, [facingMode, stopStream, sendFrame]);

  useEffect(() => {
    return () => stopStream();
  }, [stopStream]);

  async function toggleCamera() {
    const next = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
    stopStream();
    setStatus("idle");
  }

  const statusLabel: Record<Status, string> = {
    idle: "Tap to start",
    requesting: "Requesting camera...",
    streaming: `Streaming · ${frameCount} frames sent`,
    error: error,
  };

  const statusColor: Record<Status, string> = {
    idle: "text-gray-500",
    requesting: "text-yellow-400",
    streaming: "text-emerald-400",
    error: "text-red-400",
  };

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-between py-8 px-4">
      <div className="text-center">
        <p className="text-gray-500 text-xs uppercase tracking-widest">Where to Sit</p>
        <p className="text-gray-700 text-xs mt-1 font-mono">{id.slice(0, 8)}…</p>
      </div>

      {/* Camera preview */}
      <div className="relative w-full max-w-sm aspect-video rounded-2xl overflow-hidden bg-gray-900 border border-gray-800">
        <video
          ref={videoRef}
          playsInline
          muted
          className="w-full h-full object-cover"
          style={{ transform: facingMode === "user" ? "scaleX(-1)" : "none" }}
        />
        <canvas ref={canvasRef} className="hidden" />

        {status !== "streaming" && (
          <div className="absolute inset-0 flex items-center justify-center">
            {status === "idle" && (
              <button
                onClick={startStream}
                className="w-16 h-16 rounded-full bg-indigo-600 flex items-center justify-center"
              >
                <svg className="w-7 h-7 text-white ml-1" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </button>
            )}
            {status === "requesting" && (
              <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            )}
            {status === "error" && (
              <button
                onClick={startStream}
                className="px-4 py-2 rounded-lg bg-red-800 text-white text-sm"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {status === "streaming" && (
          <div className="absolute top-3 right-3 flex items-center gap-1.5 bg-black/60 rounded-full px-2.5 py-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-white text-xs">Live</span>
          </div>
        )}
      </div>

      {/* Status + controls */}
      <div className="w-full max-w-sm space-y-4">
        <p className={`text-center text-sm ${statusColor[status]}`}>
          {statusLabel[status]}
        </p>

        <div className="flex gap-3">
          {status === "streaming" ? (
            <button
              onClick={() => { stopStream(); setStatus("idle"); setFrameCount(0); }}
              className="flex-1 py-3 rounded-xl bg-gray-800 text-white text-sm"
            >
              Stop
            </button>
          ) : (
            <button
              onClick={startStream}
              disabled={status === "requesting"}
              className="flex-1 py-3 rounded-xl bg-indigo-600 text-white text-sm disabled:opacity-50"
            >
              Start streaming
            </button>
          )}
          <button
            onClick={toggleCamera}
            className="w-12 h-12 rounded-xl bg-gray-800 flex items-center justify-center text-gray-400"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>

        <p className="text-center text-gray-700 text-xs">
          Keep this page open while the event is running
        </p>
      </div>
    </div>
  );
}
