import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const eventId = req.nextUrl.searchParams.get("eventId");
  const cameraId = req.nextUrl.searchParams.get("cameraId");

  const seats = await prisma.seat.findMany({
    where: {
      ...(eventId && { eventId }),
      ...(cameraId && { cameraId }),
    },
    include: { state: true },
    orderBy: [{ row: "asc" }, { col: "asc" }],
  });
  return NextResponse.json(seats);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();

  if (Array.isArray(body)) {
    // Bulk create — replaces all seats for a camera
    const { cameraId, eventId, seats } = body[0]
      ? { cameraId: body[0].cameraId, eventId: body[0].eventId, seats: body }
      : { cameraId: null, eventId: null, seats: [] };

    if (!cameraId || !eventId) {
      return NextResponse.json({ error: "cameraId and eventId required" }, { status: 400 });
    }

    await prisma.seat.deleteMany({ where: { cameraId, eventId } });
    await prisma.seat.createMany({ data: seats });

    const newSeats = await prisma.seat.findMany({ where: { cameraId, eventId } });

    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (event?.status === "ACTIVE") {
      const visionUrl = process.env.VISION_SERVICE_URL;
      fetch(`${visionUrl}/cameras/${cameraId}/seats`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seats: newSeats }),
      }).catch(console.error);
    }

    return NextResponse.json({ created: newSeats.length }, { status: 201 });
  }

  const seat = await prisma.seat.create({ data: body });
  return NextResponse.json(seat, { status: 201 });
}
