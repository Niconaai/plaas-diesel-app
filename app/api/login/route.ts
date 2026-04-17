import { NextResponse } from "next/server";
import { findActiveUserByPin } from "@/lib/local-db";

export const runtime = "nodejs";

interface LoginPayload {
  pin: string;
}

export async function POST(request: Request) {
  const { pin } = (await request.json()) as LoginPayload;
  if (!pin) {
    return NextResponse.json({ error: "PIN is required" }, { status: 400 });
  }

  try {
    const data = findActiveUserByPin(pin);

    if (!data) {
      return NextResponse.json({ error: "Verkeerde PIN" }, { status: 401 });
    }

    return NextResponse.json({
      session: {
        id: data.id,
        naam: data.volle_naam,
        rol: data.rol,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
