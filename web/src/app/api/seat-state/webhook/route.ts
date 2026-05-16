import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { broadcastSSE } from "@/lib/sse";
import { recordWebhookEvent } from "@/lib/webhook-log";

export async function POST(req: NextRequest) {
  const secret = req.headers.get("x-webhook-secret");
  if (secret !== process.env.VISION_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  recordWebhookEvent(body.type, body);

  if (body.type === "seat_update") {
    const { seatId, isOccupied, cameraId, timestamp } = body;

    const seat = await prisma.seat.findUnique({
      where: { id: seatId },
      include: { event: true },
    });

    if (!seat || seat.event.status !== "ACTIVE") {
      return NextResponse.json({ ignored: true });
    }

    await prisma.seatState.upsert({
      where: { seatId },
      create: { seatId, isOccupied },
      update: { isOccupied },
    });

    await prisma.seatStateLog.create({
      data: { seatId, eventId: seat.eventId, isOccupied },
    });

    // Update camera lastSeenAt
    await prisma.camera.update({
      where: { id: cameraId },
      data: { status: "ONLINE", lastSeenAt: new Date(timestamp) },
    });

    broadcastSSE("seat_update", { seatId, isOccupied, timestamp });
  }

  if (body.type === "camera_status") {
    const { cameraId, status, timestamp } = body;

    const dbStatus = status === "online" ? "ONLINE" : "OFFLINE";
    await prisma.camera.update({
      where: { id: cameraId },
      data: {
        status: dbStatus,
        ...(status === "online" && { lastSeenAt: new Date(timestamp) }),
      },
    });

    if (status === "offline") {
      // Grey out all seats for this camera
      const seats = await prisma.seat.findMany({ where: { cameraId } });
      for (const seat of seats) {
        await prisma.seatState.upsert({
          where: { seatId: seat.id },
          create: { seatId: seat.id, isOccupied: false },
          update: {},
        });
      }
    }

    broadcastSSE("camera_status", { cameraId, status, timestamp });
  }

  return NextResponse.json({ ok: true });
}
