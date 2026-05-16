import { NextRequest, NextResponse } from "next/server";
import { storeFrame, getFrame } from "@/lib/frame-store";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await req.arrayBuffer();
  if (data.byteLength === 0) {
    return NextResponse.json({ error: "Empty frame" }, { status: 400 });
  }
  storeFrame(id, data);
  return NextResponse.json({ ok: true });
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const frame = getFrame(id);
  if (!frame) {
    return new NextResponse(null, { status: 404 });
  }
  return new Response(frame, {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" },
  });
}
