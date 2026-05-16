type SSEController = ReadableStreamDefaultController<Uint8Array>;

const clients = new Map<string, SSEController>();

export function addSSEClient(id: string, controller: SSEController) {
  clients.set(id, controller);
}

export function removeSSEClient(id: string) {
  clients.delete(id);
}

export function broadcastSSE(event: string, data: unknown) {
  const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  const encoded = new TextEncoder().encode(message);
  for (const [id, controller] of clients) {
    try {
      controller.enqueue(encoded);
    } catch {
      clients.delete(id);
    }
  }
}

export function sendSSE(controller: SSEController, event: string, data: unknown) {
  const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  controller.enqueue(new TextEncoder().encode(message));
}
