"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { GridCanvas } from "@/components/GridCanvas";

type Step = 1 | 2;
type DetectedSeat = { label: string; row: string; col: number; x: number; y: number; width: number; height: number };
type Seat = DetectedSeat & { id?: string; cameraId?: string; eventId?: string };
type Event = { id: string; name: string; venue: string; date: string; status: string; _count: { seats: number }; cameras: { id: string }[] };

const statusLabel: Record<string, string> = { SETUP: "configurando", ACTIVE: "ativo", ENDED: "encerrado" };
const statusColor: Record<string, string> = { SETUP: "text-yellow-400", ACTIVE: "text-green-400", ENDED: "text-gray-500" };

export default function SetupPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);

  // Step 1 form
  const [eventForm, setEventForm] = useState({ name: "", description: "", date: "", venue: "" });
  const [cameraType, setCameraType] = useState<"rtsp" | "phone">("rtsp");
  const [cameraForm, setCameraForm] = useState({ name: "", rtspUrl: "" });
  const [creating, setCreating] = useState(false);

  // Created IDs
  const [eventId, setEventId] = useState("");
  const [cameraId, setCameraId] = useState("");
  const [isPhoneCamera, setIsPhoneCamera] = useState(false);

  // Step 2 grid
  const [frame, setFrame] = useState<string | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gridStatus, setGridStatus] = useState("");

  // Existing events (for management)
  const [events, setEvents] = useState<Event[]>([]);

  useEffect(() => {
    fetch("/api/events").then((r) => r.json()).then(setEvents);
  }, []);

  async function handleCreateSetup(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);

    const evRes = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(eventForm),
    });
    const event = await evRes.json();

    const camRes = await fetch("/api/cameras", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: cameraForm.name,
        rtspUrl: cameraType === "rtsp" ? cameraForm.rtspUrl : "",
        eventId: event.id,
      }),
    });
    const camera = await camRes.json();

    setEventId(event.id);
    setCameraId(camera.id);
    setIsPhoneCamera(cameraType === "phone");
    setCreating(false);
    setStep(2);
    generateGrid(camera.id);
  }

  async function generateGrid(camId: string) {
    setGenerating(true);
    setGridStatus("");
    setSeats([]);
    setFrame(null);

    const res = await fetch("/api/grid/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cameraId: camId }),
    });

    if (!res.ok) {
      const err = await res.json();
      setGridStatus(`Erro: ${err.error}`);
      setGenerating(false);
      return;
    }

    const data = await res.json();
    setFrame(data.frame);
    setSeats(data.seats);
    setGenerating(false);
    setGridStatus(`${data.seats.length} assentos detectados. Revise e confirme.`);
  }

  function removeSeat(idx: number) {
    setSeats((prev) => prev.filter((_, i) => i !== idx));
  }

  function addSeat(x: number, y: number, imgWidth: number, imgHeight: number) {
    const w = imgWidth * 0.06;
    const h = imgHeight * 0.08;
    setSeats((prev) => [
      ...prev,
      { label: `?${prev.length + 1}`, row: "?", col: prev.length + 1, x: x - w / 2, y: y - h / 2, width: w, height: h },
    ]);
  }

  async function confirmAndStart() {
    if (!cameraId || !eventId || seats.length === 0) return;
    setSaving(true);

    const seatsRes = await fetch("/api/seats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(seats.map((s) => ({ ...s, cameraId, eventId }))),
    });

    if (!seatsRes.ok) {
      setGridStatus("Falha ao salvar assentos.");
      setSaving(false);
      return;
    }

    const eventRes = await fetch(`/api/events/${eventId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "ACTIVE" }),
    });

    if (!eventRes.ok) {
      setGridStatus("Falha ao ativar evento.");
      setSaving(false);
      return;
    }

    router.push("/operator/seats");
  }

  async function updateEventStatus(id: string, status: string) {
    await fetch(`/api/events/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, status } : e)));
  }

  return (
    <div className="max-w-2xl mx-auto">
      {step === 1 && (
        <div className="space-y-8">
          <form onSubmit={handleCreateSetup} className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-white">Novo evento</h2>
              <p className="text-sm text-gray-500 mt-0.5">Configure o evento e a câmera em uma etapa.</p>
            </div>

            {/* Event fields */}
            <div className="p-5 rounded-xl bg-gray-900 border border-gray-800 space-y-3">
              <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wider">Evento</h3>
              <input
                placeholder="Nome do evento"
                value={eventForm.name}
                onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-indigo-500"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Local"
                  value={eventForm.venue}
                  onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })}
                  required
                  className="px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-indigo-500"
                />
                <input
                  type="datetime-local"
                  value={eventForm.date}
                  onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })}
                  required
                  className="px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>
              <input
                placeholder="Descrição (opcional)"
                value={eventForm.description}
                onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* Camera fields */}
            <div className="p-5 rounded-xl bg-gray-900 border border-gray-800 space-y-3">
              <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wider">Câmera</h3>
              <div className="flex gap-2">
                {(["rtsp", "phone"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setCameraType(t)}
                    className={`flex-1 py-2 rounded-lg text-sm transition-colors ${
                      cameraType === t ? "bg-indigo-600 text-white" : "bg-gray-800 text-gray-400 hover:text-white"
                    }`}
                  >
                    {t === "rtsp" ? "Câmera IP (RTSP)" : "Celular (Navegador)"}
                  </button>
                ))}
              </div>
              <input
                placeholder="Nome da câmera (ex: Lado Esquerdo)"
                value={cameraForm.name}
                onChange={(e) => setCameraForm({ ...cameraForm, name: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-indigo-500"
              />
              {cameraType === "rtsp" && (
                <input
                  placeholder="rtsp://192.168.1.100:554/stream"
                  value={cameraForm.rtspUrl}
                  onChange={(e) => setCameraForm({ ...cameraForm, rtspUrl: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm font-mono placeholder-gray-600 focus:outline-none focus:border-indigo-500"
                />
              )}
              {cameraType === "phone" && (
                <p className="text-xs text-gray-500">
                  Após criar, você receberá um link para abrir no celular. Mantenha a página aberta durante o monitoramento.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm text-white font-medium transition-colors disabled:opacity-50"
            >
              {creating ? "Criando..." : "Avançar: Validar grade →"}
            </button>
          </form>

          {/* Existing events */}
          {events.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-medium text-gray-500 uppercase tracking-wider">Eventos existentes</h3>
              {events.map((event) => (
                <div key={event.id} className="p-4 rounded-xl bg-gray-900 border border-gray-800 flex items-center justify-between">
                  <div>
                    <p className="text-white text-sm font-medium">{event.name}</p>
                    <p className="text-gray-500 text-xs mt-0.5">
                      {event.venue} · {new Date(event.date).toLocaleDateString("pt-BR")} · {event._count.seats} assentos
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-medium ${statusColor[event.status] ?? "text-gray-400"}`}>
                      {statusLabel[event.status] ?? event.status}
                    </span>
                    {event.status === "ACTIVE" && (
                      <button
                        onClick={() => updateEventStatus(event.id, "ENDED")}
                        className="px-3 py-1 rounded-lg bg-gray-700 hover:bg-gray-600 text-xs text-white transition-colors"
                      >
                        Encerrar
                      </button>
                    )}
                    {event.status === "SETUP" && (
                      <button
                        onClick={() => updateEventStatus(event.id, "ACTIVE")}
                        className="px-3 py-1 rounded-lg bg-green-700 hover:bg-green-600 text-xs text-white transition-colors"
                      >
                        Ativar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">Validação da grade</h2>
              <p className="text-sm text-gray-500 mt-0.5">Revise os assentos e inicie o evento.</p>
            </div>
            <button
              onClick={() => generateGrid(cameraId)}
              disabled={generating}
              className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm text-gray-300 transition-colors disabled:opacity-50"
            >
              {generating ? "Detectando..." : "Detectar novamente"}
            </button>
          </div>

          {isPhoneCamera && (
            <div className="p-4 rounded-xl bg-gray-900 border border-yellow-800/40">
              <p className="text-yellow-400 text-sm font-medium mb-1">Câmera de celular</p>
              <p className="text-xs text-gray-400 mb-2">Abra o link abaixo no celular e aguarde a câmera conectar antes de detectar assentos.</p>
              <p className="text-xs text-indigo-400 font-mono break-all">
                {typeof window !== "undefined" ? `${window.location.origin}/camera/${cameraId}` : ""}
              </p>
            </div>
          )}

          {gridStatus && <p className="text-sm text-gray-400">{gridStatus}</p>}

          {generating && !frame && (
            <div className="text-center py-20 text-gray-600 text-sm">Detectando assentos...</div>
          )}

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
                  onClick={confirmAndStart}
                  disabled={saving || seats.length === 0}
                  className="px-5 py-2.5 rounded-lg bg-green-700 hover:bg-green-600 text-sm text-white font-medium transition-colors disabled:opacity-50"
                >
                  {saving ? "Iniciando..." : "Confirmar grade e iniciar evento"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
