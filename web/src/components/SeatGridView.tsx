"use client";
import { useState, useEffect, useCallback } from "react";

type SeatState = { isOccupied: boolean } | null;
type Seat = {
  id: string;
  label: string;
  row: string;
  col: number;
  cameraId: string;
  state: SeatState;
};
type Camera = { id: string; name: string; status: string };

type SeatStatus = "available" | "occupied" | "unknown";

function getSeatStatus(seat: Seat, offlineCameras: Set<string>): SeatStatus {
  if (offlineCameras.has(seat.cameraId)) return "unknown";
  if (!seat.state) return "available";
  return seat.state.isOccupied ? "occupied" : "available";
}

const seatStyle: Record<SeatStatus, string> = {
  available: "bg-emerald-900/60 border-emerald-700/50 text-emerald-300 hover:bg-emerald-900/80",
  occupied: "bg-red-900/60 border-red-700/50 text-red-300",
  unknown: "bg-gray-800/60 border-gray-700/50 text-gray-500",
};

export function SeatGridView() {
  const [seats, setSeats] = useState<Seat[]>([]);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [offlineCameras, setOfflineCameras] = useState<Set<string>>(new Set());
  const [connected, setConnected] = useState(false);

  const applyInitialState = useCallback((data: { seats: Seat[]; cameras: Camera[] }) => {
    setSeats(data.seats);
    setCameras(data.cameras);
    const offline = new Set(
      data.cameras.filter((c) => c.status === "OFFLINE").map((c) => c.id)
    );
    setOfflineCameras(offline);
  }, []);

  const applySeatUpdate = useCallback((data: { seatId: string; isOccupied: boolean }) => {
    setSeats((prev) =>
      prev.map((s) =>
        s.id === data.seatId ? { ...s, state: { isOccupied: data.isOccupied } } : s
      )
    );
  }, []);

  const applyCameraStatus = useCallback((data: { cameraId: string; status: string }) => {
    setCameras((prev) =>
      prev.map((c) =>
        c.id === data.cameraId ? { ...c, status: data.status === "online" ? "ONLINE" : "OFFLINE" } : c
      )
    );
    setOfflineCameras((prev) => {
      const next = new Set(prev);
      if (data.status === "offline") {
        next.add(data.cameraId);
      } else {
        next.delete(data.cameraId);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    let es: EventSource;

    function connect() {
      es = new EventSource("/api/seat-events");

      es.addEventListener("initial_state", (e) => {
        applyInitialState(JSON.parse(e.data));
        setConnected(true);
      });

      es.addEventListener("seat_update", (e) => {
        applySeatUpdate(JSON.parse(e.data));
      });

      es.addEventListener("camera_status", (e) => {
        applyCameraStatus(JSON.parse(e.data));
      });

      es.onerror = () => {
        setConnected(false);
        es.close();
        setTimeout(connect, 3000);
      };
    }

    connect();
    return () => es?.close();
  }, [applyInitialState, applySeatUpdate, applyCameraStatus]);

  // Group seats by row
  const rows = seats.reduce<Record<string, Seat[]>>((acc, seat) => {
    acc[seat.row] = acc[seat.row] ?? [];
    acc[seat.row].push(seat);
    return acc;
  }, {});

  const sortedRows = Object.keys(rows).sort();
  const offlineCameraList = cameras.filter((c) => c.status === "OFFLINE");
  const total = seats.length;
  const occupied = seats.filter((s) => s.state?.isOccupied && !offlineCameras.has(s.cameraId)).length;
  const available = seats.filter((s) => !s.state?.isOccupied && !offlineCameras.has(s.cameraId)).length;

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">
      {/* Offline alert */}
      {offlineCameraList.length > 0 && (
        <div className="bg-red-950 border-b border-red-800 px-6 py-3">
          <p className="text-red-300 text-sm font-medium">
            Câmera offline: {offlineCameraList.map((c) => c.name).join(", ")} — assentos afetados aparecem em cinza
          </p>
        </div>
      )}

      {/* Stats bar */}
      <div className="border-b border-gray-900 px-6 py-3 flex items-center gap-6">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span className="text-gray-400 text-sm">{available} disponíveis</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-red-400" />
          <span className="text-gray-400 text-sm">{occupied} ocupados</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-gray-500" />
          <span className="text-gray-400 text-sm">{total - available - occupied} sem sinal</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className={`w-1.5 h-1.5 rounded-full ${connected ? "bg-emerald-400" : "bg-yellow-400"}`} />
          <span className="text-gray-600 text-xs">{connected ? "Ao vivo" : "Reconectando..."}</span>
        </div>
      </div>

      {/* Seat grid */}
      <div className="flex-1 p-8">
        {seats.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-gray-700 text-sm">Nenhum evento ativo ou assentos configurados.</p>
          </div>
        ) : (
          <div className="space-y-3 max-w-5xl mx-auto">
            {sortedRows.map((row) => (
              <div key={row} className="flex items-center gap-2">
                <span className="text-gray-700 text-xs font-mono w-5 text-center flex-shrink-0">{row}</span>
                <div className="flex gap-2 flex-wrap">
                  {rows[row]
                    .sort((a, b) => a.col - b.col)
                    .map((seat) => {
                      const status = getSeatStatus(seat, offlineCameras);
                      return (
                        <div
                          key={seat.id}
                          className={`w-12 h-12 rounded-lg border flex items-center justify-center text-xs font-medium transition-colors duration-300 ${seatStyle[status]}`}
                          title={`${seat.label} — ${status}`}
                        >
                          {seat.label}
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
