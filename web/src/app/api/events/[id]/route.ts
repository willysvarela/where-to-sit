import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const body = await req.json();
  const event = await prisma.event.update({
    where: { id },
    data: {
      ...(body.name && { name: body.name }),
      ...(body.description !== undefined && { description: body.description }),
      ...(body.date && { date: new Date(body.date) }),
      ...(body.venue && { venue: body.venue }),
      ...(body.status && { status: body.status }),
    },
  });

  if (body.status === "ACTIVE") {
    await startEventMonitoring(id);
  } else if (body.status === "ENDED") {
    await stopEventMonitoring(id);
  }

  return NextResponse.json(event);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  await stopEventMonitoring(id);
  await prisma.event.delete({ where: { id } });
  return NextResponse.json({ success: true });
}

async function startEventMonitoring(eventId: string) {
  const cameras = await prisma.camera.findMany({
    where: { eventId },
    include: { seats: true },
  });

  const settings = await prisma.setting.findMany();
  const settingsMap = Object.fromEntries(settings.map((s) => [s.key, s.value]));

  const visionUrl = process.env.VISION_SERVICE_URL;

  for (const camera of cameras) {
    const sourceUrl = camera.rtspUrl
      ? camera.rtspUrl
      : `http://web:3000/api/camera-stream/${camera.id}/frame`;

    await fetch(`${visionUrl}/cameras/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cameraId: camera.id,
        rtspUrl: sourceUrl,
        seats: camera.seats,
        frameInterval: parseFloat(settingsMap.FRAME_INTERVAL_SECONDS ?? "3"),
        confidenceThreshold: parseFloat(settingsMap.CONFIDENCE_THRESHOLD ?? "0.6"),
        consecutiveFrames: parseInt(settingsMap.CONSECUTIVE_FRAMES ?? "2"),
      }),
    }).catch(console.error);
  }
}

async function stopEventMonitoring(eventId: string) {
  const cameras = await prisma.camera.findMany({ where: { eventId } });
  const visionUrl = process.env.VISION_SERVICE_URL;

  for (const camera of cameras) {
    await fetch(`${visionUrl}/cameras/${camera.id}/stop`, {
      method: "POST",
    }).catch(console.error);
  }
}
