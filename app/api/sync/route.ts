import { NextResponse } from "next/server";
import { upsertTransactions } from "@/lib/local-db";

export const runtime = "nodejs";

interface SyncPayloadTransaction {
  id: string;
  voertuigId: string;
  taakId: string;
  gebruikerId: string;
  datumTyd: string;
  litersIn: number;
  odometerLesing: number;
}

interface SyncPayload {
  transactions: SyncPayloadTransaction[];
}

export async function POST(request: Request) {
  const payload = (await request.json()) as SyncPayload;

  if (!Array.isArray(payload.transactions)) {
    return NextResponse.json(
      { error: "Invalid payload" },
      {
        status: 400,
      }
    );
  }

  const validTransactions = payload.transactions.filter(
    (item) => item.id && item.voertuigId && item.taakId && item.gebruikerId
  );

  try {
    const rows = validTransactions.map((item) => ({
      client_ref: item.id,
      voertuig_id: item.voertuigId,
      taak_id: item.taakId,
      gebruiker_id: item.gebruikerId,
      datum_tyd: item.datumTyd,
      liters_in: item.litersIn,
      odometer_lesing: item.odometerLesing,
    }));

    upsertTransactions(rows);

    return NextResponse.json({
      syncedIds: validTransactions.map((item) => item.id),
      serverTimestamp: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
