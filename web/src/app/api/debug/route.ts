import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getWebhookLog } from "@/lib/webhook-log";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const visionUrl = process.env.VISION_SERVICE_URL;

  const [visionHealth, recentLogs] = await Promise.all([
    fetch(`${visionUrl}/health`, { cache: "no-store" })
      .then((r) => r.json())
      .catch((e) => ({ error: String(e) })),
    prisma.seatStateLog.findMany({
      take: 50,
      orderBy: { timestamp: "desc" },
      include: { seat: { select: { label: true, cameraId: true } } },
    }),
  ]);

  return NextResponse.json({
    visionHealth,
    webhookLog: getWebhookLog(),
    recentLogs,
  });
}
