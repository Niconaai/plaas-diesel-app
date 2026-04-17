import { NextResponse } from "next/server";
import { insertDelivery } from "@/lib/local-db";

export const runtime = "nodejs";

interface DeliveryPayload {
  datum: string;
  litersOntvang: number;
  randPerLiter: number;
  createdBy: string;
}

export async function POST(request: Request) {
  const payload = (await request.json()) as DeliveryPayload;

  if (!payload.datum || !payload.createdBy) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  if (payload.litersOntvang <= 0 || payload.randPerLiter <= 0) {
    return NextResponse.json({ error: "Invalid liters or price" }, { status: 400 });
  }

  try {
    insertDelivery({
      datum: payload.datum,
      litersOntvang: payload.litersOntvang,
      randPerLiter: payload.randPerLiter,
      createdBy: payload.createdBy,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
