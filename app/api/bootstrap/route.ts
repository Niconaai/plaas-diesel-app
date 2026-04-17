import { NextResponse } from "next/server";
import { getBootstrapData } from "@/lib/local-db";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month");

  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json(
      { error: "month query param must be YYYY-MM" },
      { status: 400 }
    );
  }

  try {
    const { vehicles, tasks, transactions, deliveries, tankReading } = getBootstrapData(month);

    return NextResponse.json({
      vehicles: vehicles.map((item) => ({
        id: item.id,
        naam: item.naam,
        voertuigTipe: item.tipe,
        tipeMeetEenheid: item.tipe_meet_eenheid,
        isAktief: Boolean(item.is_aktief),
      })),
      tasks: tasks.map((item) => ({
        id: item.id,
        beskrywing: item.beskrywing,
        isSarsToelaatbaar: Boolean(item.is_sars_toelaatbaar),
      })),
      transactions: transactions.map((item) => ({
        id: item.client_ref,
        voertuigId: item.voertuig_id,
        taakId: item.taak_id,
        gebruikerId: item.gebruiker_id,
        datumTyd: item.datum_tyd,
        litersIn: Number(item.liters_in),
        odometerLesing: Number(item.odometer_lesing),
        syncState: "synced",
      })),
      deliveries: deliveries.map((item) => ({
        id: item.id,
        datum: item.datum,
        litersOntvang: Number(item.liters_ontvang),
        randPerLiter: Number(item.rand_per_liter),
      })),
      tankReading: tankReading
        ? {
            id: tankReading.id,
            maandJaar: tankReading.maand_jaar,
            pompBeginLesing: Number(tankReading.pomp_begin_lesing),
            pompEindLesing: Number(tankReading.pomp_eind_lesing),
          }
        : null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
