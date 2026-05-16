"use client";
import { useState, useEffect } from "react";
import { GridCanvas } from "@/components/GridCanvas";

type Event = { id: string; name: string };
type Camera = { id: string; name: string; eventId: string };
type DetectedSeat = { label: string; row: string; col: number; x: number; y: number; width: number; height: number };
type Seat = DetectedSeat & { id?: string; cameraId?: string; eventId?: string };

export default function ValidationPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [selectedEvent, setSelectedEvent] = useState("");
  const [selectedCamera, setSelectedCamera] = useState("");
  const [frame, setFrame] = useState<string | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    fetch("/api/events").then((r) => r.json()).then((data) => {
      setEvents(data);
      if (data.length > 0) setSelectedEvent(data[0].id);
    });
  }, []);

  useEffect(() => {
    if (!selectedEvent) return;
    fetch(`/api/cameras?eventId=${selectedEvent}`)
      .then((r) => r.json())
      .then((data) => {
        setCameras(data);
        if (data.length > 0) setSelectedCamera(data[0].id);
      });
  }, [selectedEvent]);

  async function generateGrid() {
    if (!selectedCamera) return;
    setGenerating(true);
    setStatus("");
    setSeats([]);
    setFrame(null);

    const res = await fetch("/api/grid/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cameraId: selectedCamera }),
    });

    if (!res.ok) {
      const err = await res.json();
      setStatus(`Erro: ${err.error}`);
      setGenerating(false);
      return;
    }

    const data = await res.json();
    setFrame(data.frame);
    setSeats(data.seats);
    setGenerating(false);
    setStatus(`${data.seats.length} assentos detectados. Revise e confirme.`);
  }

  function removeSeat(idx: number) {
    setSeats((prev) => prev.filter((_, i) => i !== idx));
  }

  function addSeat(x: number, y: number, imgWidth: number, imgHeight: number) {
    const defaultW = imgWidth * 0.06;
    const defaultH = imgHeight * 0.08;
    setSeats((prev) => [
      ...prev,
      {
        label: `?${prev.length + 1}`,
        row: "?",
        col: prev.length + 1,
        x: x - defaultW / 2,
        y: y - defaultH / 2,
        width: defaultW,
        height: defaultH,
      },
    ]);
  }

  async function saveGrid() {
    if (!selectedCamera || !selectedEvent || seats.length === 0) return;
    setSaving(true);

    const res = await fetch("/api/seats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(seats.map((s) => ({ ...s, cameraId: selectedCamera, eventId: selectedEvent }))),
    });

    setStatus(res.ok ? `${seats.length} assentos salvos.` : "Falha ao salvar.");
    setSaving(false);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-white">Validação da grade</h2>
        <div className="flex items-center gap-3">
          <select
            value={selectedEvent}
            onChange={(e) => setSelectedEvent(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-sm text-white focus:outline-none"
          >
            {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
          </select>
          <select
            value={selectedCamera}
            onChange={(e) => setSelectedCamera(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-sm text-white focus:outline-none"
          >
            {cameras.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button
            onClick={generateGrid}
            disabled={generating || !selectedCamera}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm text-white transition-colors disabled:opacity-50"
          >
            {generating ? "Detectando..." : "Detectar assentos"}
          </button>
        </div>
      </div>

      {status && <p className="mb-4 text-sm text-gray-400">{status}</p>}

      {frame && (
        <div className="space-y-4">
          <div className="rounded-xl overflow-hidden border border-gray-800">
            <GridCanvas
              frameBase64={frame}
              seats={seats}
              onRemoveSeat={removeSeat}
              onAddSeat={addSeat}
            />
          </div>

          <div className="flex items-center justify-between p-4 rounded-xl bg-gray-900 border border-gray-800">
            <p className="text-sm text-gray-400">
              <span className="text-white font-medium">{seats.length}</span> assentos · Clique para remover · Área vazia para adicionar
            </p>
            <button
              onClick={saveGrid}
              disabled={saving || seats.length === 0}
              className="px-5 py-2 rounded-lg bg-green-700 hover:bg-green-600 text-sm text-white transition-colors disabled:opacity-50"
            >
              {saving ? "Salvando..." : "Confirmar grade"}
            </button>
          </div>
        </div>
      )}

      {!frame && !generating && (
        <div className="text-center py-20 text-gray-600 text-sm">
          Selecione uma câmera e clique em &quot;Detectar assentos&quot; para gerar a grade.
        </div>
      )}
    </div>
  );
}
