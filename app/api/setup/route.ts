import { NextResponse } from "next/server";
import {
  createTask,
  createUser,
  createVehicle,
  getSetupData,
  isManagerUser,
} from "@/lib/local-db";

export const runtime = "nodejs";

type SetupAction = "create-vehicle" | "create-task" | "create-user";

interface SetupPostPayload {
  actorId: string;
  action: SetupAction;
  payload: unknown;
}

interface CreateVehiclePayload {
  naam: string;
  tipe: string;
  tipeMeetEenheid: "ure" | "km";
  isAktief?: boolean;
}

interface CreateTaskPayload {
  beskrywing: string;
  isSarsToelaatbaar?: boolean;
}

interface CreateUserPayload {
  volleNaam: string;
  rol: "operator" | "manager";
  pinKode: string;
  isAktief?: boolean;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const actorId = searchParams.get("actorId") ?? "";

  if (!actorId) {
    return NextResponse.json({ error: "actorId is required" }, { status: 400 });
  }

  if (!isManagerUser(actorId)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const data = getSetupData();

  return NextResponse.json({
    users: data.users.map((item) => ({
      id: item.id,
      volleNaam: item.volle_naam,
      rol: item.rol,
      isAktief: Boolean(item.is_aktief),
    })),
    vehicles: data.vehicles.map((item) => ({
      id: item.id,
      naam: item.naam,
      voertuigTipe: item.tipe,
      tipeMeetEenheid: item.tipe_meet_eenheid,
      isAktief: Boolean(item.is_aktief),
    })),
    tasks: data.tasks.map((item) => ({
      id: item.id,
      beskrywing: item.beskrywing,
      isSarsToelaatbaar: Boolean(item.is_sars_toelaatbaar),
    })),
  });
}

export async function POST(request: Request) {
  const body = (await request.json()) as SetupPostPayload;

  if (!body.actorId || !body.action || !body.payload) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  if (!["create-vehicle", "create-task", "create-user"].includes(body.action)) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  if (!isManagerUser(body.actorId)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    if (body.action === "create-vehicle") {
      const payload = body.payload as CreateVehiclePayload;
      if (!payload.naam || !payload.tipe || !payload.tipeMeetEenheid) {
        return NextResponse.json({ error: "Missing vehicle fields" }, { status: 400 });
      }

      if (payload.tipeMeetEenheid !== "ure" && payload.tipeMeetEenheid !== "km") {
        return NextResponse.json({ error: "Invalid measurement type" }, { status: 400 });
      }

      createVehicle({
        naam: payload.naam,
        tipe: payload.tipe,
        tipeMeetEenheid: payload.tipeMeetEenheid,
        isAktief: payload.isAktief ?? true,
      });
    }

    if (body.action === "create-task") {
      const payload = body.payload as CreateTaskPayload;
      if (!payload.beskrywing) {
        return NextResponse.json({ error: "Missing task description" }, { status: 400 });
      }

      createTask({
        beskrywing: payload.beskrywing,
        isSarsToelaatbaar: payload.isSarsToelaatbaar ?? true,
      });
    }

    if (body.action === "create-user") {
      const payload = body.payload as CreateUserPayload;
      if (!payload.volleNaam || !payload.rol || !payload.pinKode) {
        return NextResponse.json({ error: "Missing user fields" }, { status: 400 });
      }

      if (payload.rol !== "operator" && payload.rol !== "manager") {
        return NextResponse.json({ error: "Invalid role" }, { status: 400 });
      }

      if (!/^\d{4,8}$/.test(payload.pinKode)) {
        return NextResponse.json({ error: "PIN must be 4 to 8 digits" }, { status: 400 });
      }

      createUser({
        volleNaam: payload.volleNaam,
        rol: payload.rol,
        pinKode: payload.pinKode,
        isAktief: payload.isAktief ?? true,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";

    if (message.toLowerCase().includes("unique")) {
      return NextResponse.json(
        { error: "Duplicate value: name or PIN already exists" },
        { status: 409 }
      );
    }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
