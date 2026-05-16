import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await fetch(`${process.env.VISION_SERVICE_URL}/cameras/${id}/stop`, {
    method: "POST",
  }).catch(console.error);

  await prisma.camera.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
