import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const eventId = req.nextUrl.searchParams.get("eventId");
  const cameras = await prisma.camera.findMany({
    where: eventId ? { eventId } : undefined,
    include: { _count: { select: { seats: true } } },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(cameras);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const camera = await prisma.camera.create({
    data: {
      name: body.name,
      rtspUrl: body.rtspUrl,
      eventId: body.eventId,
    },
  });
  return NextResponse.json(camera, { status: 201 });
}
