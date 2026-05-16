"use client";
import { useState, useEffect } from "react";

type Event = { id: string; name: string };
type Camera = {
  id: string;
  name: string;
  rtspUrl: string;
  status: string;
  eventId: string;
  _count: { seats: number };
};

const statusDot = (s: string) => ({
  ONLINE: "bg-green-400",
  OFFLINE: "bg-red-400",
  UNKNOWN: "bg-gray-500",
}[s] ?? "bg-gray-500");

function getCameraLink(cameraId: string) {
  return `${window.location.origin}/camera/${cameraId}`;
}

function isPhoneCamera(rtspUrl: string) {
  return !rtspUrl || rtspUrl === "";
}

export default function CamerasPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [selectedEvent, setSelectedEvent] = useState("");
  const [adding, setAdding] = useState(false);
  const [cameraType, setCameraType] = useState<"rtsp" | "phone">("rtsp");
  const [form, setForm] = useState({ name: "", rtspUrl: "" });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/events").then((r) => r.json()).then((data) => {
      setEvents(data);
      if (data.length > 0) setSelectedEvent(data[0].id);
    });
  }, []);

  useEffect(() => {
    if (!selectedEvent) return;
    fetch(`/api/cameras?eventId=${selectedEvent}`).then((r) => r.json()).then(setCameras);
  }, [selectedEvent]);

  async function addCamera(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/cameras", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        rtspUrl: cameraType === "rtsp" ? form.rtspUrl : "",
        eventId: selectedEvent,
      }),
    });
    const cam = await res.json();
    setCameras((prev) => [...prev, cam]);
    setForm({ name: "", rtspUrl: "" });
    setAdding(false);
  }

  async function deleteCamera(id: string) {
    await fetch(`/api/cameras/${id}`, { method: "DELETE" });
    setCameras((prev) => prev.filter((c) => c.id !== id));
  }

  async function copyLink(cameraId: string) {
    await navigator.clipboard.writeText(getCameraLink(cameraId));
    setCopiedId(cameraId);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-white">Câmeras</h2>
          <select
            value={selectedEvent}
            onChange={(e) => setSelectedEvent(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-sm text-white focus:outline-none"
          >
            {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
          </select>
        </div>
        <button
          onClick={() => setAdding(true)}
          disabled={!selectedEvent}
          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm text-white transition-colors disabled:opacity-40"
        >
          Adicionar câmera
        </button>
      </div>

      {adding && (
        <form onSubmit={addCamera} className="mb-6 p-5 rounded-xl bg-gray-900 border border-gray-800 space-y-4">
          <h3 className="text-sm font-medium text-white">Nova câmera</h3>

          <div className="flex gap-2">
            {(["rtsp", "phone"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setCameraType(t)}
                className={`flex-1 py-2 rounded-lg text-sm transition-colors ${
                  cameraType === t
                    ? "bg-indigo-600 text-white"
                    : "bg-gray-800 text-gray-400 hover:text-white"
                }`}
              >
                {t === "rtsp" ? "Câmera IP (RTSP)" : "Celular (Navegador)"}
              </button>
            ))}
          </div>

          <input
            placeholder="Nome da câmera (ex: Lado Esquerdo)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
            className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-indigo-500"
          />

          {cameraType === "rtsp" && (
            <input
              placeholder="rtsp://192.168.1.100:554/stream"
              value={form.rtspUrl}
              onChange={(e) => setForm({ ...form, rtspUrl: e.target.value })}
              required
              className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm font-mono placeholder-gray-600 focus:outline-none focus:border-indigo-500"
            />
          )}

          {cameraType === "phone" && (
            <p className="text-xs text-gray-500">
              Após adicionar, você receberá um link para abrir no celular. Mantenha a página aberta durante o monitoramento.
            </p>
          )}

          <div className="flex gap-2">
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm text-white transition-colors">Adicionar</button>
            <button type="button" onClick={() => setAdding(false)} className="px-4 py-2 rounded-lg text-sm text-gray-400 hover:text-white transition-colors">Cancelar</button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {cameras.map((cam) => (
          <div key={cam.id} className="p-5 rounded-xl bg-gray-900 border border-gray-800">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className={`w-2 h-2 rounded-full flex-shrink-0 mt-1 ${statusDot(cam.status)}`} />
                <div>
                  <p className="text-white font-medium text-sm">{cam.name}</p>
                  {isPhoneCamera(cam.rtspUrl) ? (
                    <p className="text-indigo-400 text-xs mt-0.5">Câmera de celular (navegador)</p>
                  ) : (
                    <p className="text-gray-500 text-xs font-mono mt-0.5">{cam.rtspUrl}</p>
                  )}
                  <p className="text-gray-600 text-xs mt-0.5">{cam._count.seats} assentos configurados</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {isPhoneCamera(cam.rtspUrl) && (
                  <button
                    onClick={() => copyLink(cam.id)}
                    className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors"
                  >
                    {copiedId === cam.id ? "Copiado!" : "Copiar link"}
                  </button>
                )}
                <button
                  onClick={() => deleteCamera(cam.id)}
                  className="text-xs text-red-500 hover:text-red-400 transition-colors"
                >
                  Remover
                </button>
              </div>
            </div>

            {isPhoneCamera(cam.rtspUrl) && (
              <div className="mt-3 ml-5 p-2.5 rounded-lg bg-gray-800 border border-gray-700">
                <p className="text-gray-500 text-xs font-mono break-all">
                  {typeof window !== "undefined" ? getCameraLink(cam.id) : ""}
                </p>
              </div>
            )}
          </div>
        ))}

        {cameras.length === 0 && !adding && (
          <p className="text-center text-gray-600 py-12 text-sm">Nenhuma câmera. Use &quot;Configurar&quot; para criar ou adicione uma acima.</p>
        )}
      </div>
    </div>
  );
}
