import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { addSSEClient, removeSSEClient, sendSSE } from "@/lib/sse";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const clientId = crypto.randomUUID();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      addSSEClient(clientId, controller);

      // Send initial state
      const seats = await prisma.seat.findMany({
        include: { state: true },
        where: {
          event: { status: "ACTIVE" },
        },
        orderBy: [{ row: "asc" }, { col: "asc" }],
      });

      const cameras = await prisma.camera.findMany({
        where: { event: { status: "ACTIVE" } },
      });

      sendSSE(controller, "initial_state", { seats, cameras });

      // Keepalive
      const keepalive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          clearInterval(keepalive);
        }
      }, 30_000);

      req.signal.addEventListener("abort", () => {
        clearInterval(keepalive);
        removeSSEClient(clientId);
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
