import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const res = await fetch(
    `${process.env.VISION_SERVICE_URL}/cameras/${id}/frame`
  );

  if (!res.ok) {
    return NextResponse.json({ error: "Frame unavailable" }, { status: 503 });
  }

  const buffer = await res.arrayBuffer();
  return new NextResponse(buffer, {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" },
  });
}
