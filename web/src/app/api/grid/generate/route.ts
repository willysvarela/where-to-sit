import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { cameraId } = await req.json();

  const camera = await prisma.camera.findUnique({ where: { id: cameraId } });
  if (!camera) return NextResponse.json({ error: "Camera not found" }, { status: 404 });

  const sourceUrl = camera.rtspUrl
    ? camera.rtspUrl
    : `http://web:3000/api/camera-stream/${camera.id}/frame`;

  const res = await fetch(`${process.env.VISION_SERVICE_URL}/grid/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rtspUrl: sourceUrl }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return NextResponse.json(
      { error: err.detail ?? "Vision service error" },
      { status: 503 }
    );
  }

  const data = await res.json();
  return NextResponse.json({ seats: data.seats, frame: data.frame });
}
