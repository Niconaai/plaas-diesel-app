import { NextResponse } from "next/server";
import { upsertTankReading } from "@/lib/local-db";

export const runtime = "nodejs";

interface TankReadingPayload {
  month: string;
  pompBeginLesing: number;
  pompEindLesing: number;
  createdBy: string;
}

export async function POST(request: Request) {
  const payload = (await request.json()) as TankReadingPayload;

  if (!payload.month || !payload.createdBy) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  if (!/^\d{4}-\d{2}$/.test(payload.month)) {
    return NextResponse.json({ error: "Invalid month format" }, { status: 400 });
  }

  if (payload.pompEindLesing < payload.pompBeginLesing) {
    return NextResponse.json({ error: "End reading cannot be below begin reading" }, { status: 400 });
  }

  try {
    upsertTankReading(payload);

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
