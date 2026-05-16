"use client";
import { useRef, useEffect, useCallback } from "react";

type Seat = {
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

type Props = {
  frameBase64: string;
  seats: Seat[];
  onRemoveSeat: (idx: number) => void;
  onAddSeat: (x: number, y: number, imgWidth: number, imgHeight: number) => void;
};

export function GridCanvas({ frameBase64, seats, onRemoveSeat, onAddSeat }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const scaleRef = useRef({ sx: 1, sy: 1, offX: 0, offY: 0, imgW: 0, imgH: 0 });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;

    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const scale = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const offX = (canvas.width - drawW) / 2;
    const offY = (canvas.height - drawH) / 2;

    scaleRef.current = { sx: scale, sy: scale, offX, offY, imgW: img.naturalWidth, imgH: img.naturalHeight };

    ctx.drawImage(img, offX, offY, drawW, drawH);

    seats.forEach((seat) => {
      const x = offX + seat.x * scale;
      const y = offY + seat.y * scale;
      const w = seat.width * scale;
      const h = seat.height * scale;

      ctx.strokeStyle = "rgba(99, 102, 241, 0.9)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);

      ctx.fillStyle = "rgba(99, 102, 241, 0.25)";
      ctx.fillRect(x, y, w, h);

      ctx.fillStyle = "white";
      ctx.font = `bold ${Math.max(10, w * 0.3)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(seat.label, x + w / 2, y + h / 2);
    });
  }, [seats]);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = canvas.offsetWidth;
        canvas.height = canvas.offsetWidth * (img.naturalHeight / img.naturalWidth);
      }
      draw();
    };
    img.src = `data:image/jpeg;base64,${frameBase64}`;
  }, [frameBase64, draw]);

  useEffect(() => {
    draw();
  }, [seats, draw]);

  function handleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const cy = (e.clientY - rect.top) * (canvas.height / rect.height);

    const { sx, sy, offX, offY } = scaleRef.current;
    const imgX = (cx - offX) / sx;
    const imgY = (cy - offY) / sy;

    // Check if clicked on an existing seat (remove it)
    for (let i = seats.length - 1; i >= 0; i--) {
      const s = seats[i];
      if (imgX >= s.x && imgX <= s.x + s.width && imgY >= s.y && imgY <= s.y + s.height) {
        onRemoveSeat(i);
        return;
      }
    }

    // Otherwise add a seat at click position
    const { imgW, imgH } = scaleRef.current;
    onAddSeat(imgX, imgY, imgW, imgH);
  }

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      className="w-full cursor-crosshair"
      style={{ display: "block" }}
    />
  );
}
