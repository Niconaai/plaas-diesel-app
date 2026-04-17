export type UserRole = "operator" | "manager";

export type MeasurementType = "ure" | "km";

export type VehicleType = "trekker" | "bakkie" | "vurkhyser" | "ander";

export type SyncState = "pending" | "synced" | "failed";

export interface Vehicle {
  id: string;
  naam: string;
  voertuigTipe: VehicleType;
  tipeMeetEenheid: MeasurementType;
  isAktief: boolean;
}

export interface TaskCenter {
  id: string;
  beskrywing: string;
  isSarsToelaatbaar: boolean;
}

export interface FuelTransaction {
  id: string;
  voertuigId: string;
  taakId: string;
  gebruikerId: string;
  datumTyd: string;
  litersIn: number;
  odometerLesing: number;
  syncState: SyncState;
}

export interface TankDelivery {
  id: string;
  datum: string;
  litersOntvang: number;
  randPerLiter: number;
}

export interface TankReading {
  id: string;
  maandJaar: string;
  pompBeginLesing: number;
  pompEindLesing: number;
}

export interface SessionUser {
  id: string;
  naam: string;
  rol: UserRole;
}
