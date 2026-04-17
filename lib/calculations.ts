import Decimal from "decimal.js";
import type {
  FuelTransaction,
  TankDelivery,
  TankReading,
  TaskCenter,
  Vehicle,
} from "@/lib/types";

function decimalSum(values: number[]): Decimal {
  return values.reduce((acc, current) => acc.plus(current), new Decimal(0));
}

export interface ReconciliationResult {
  tankUsed: number;
  loggedUsed: number;
  shortage: number;
}

export function calculateReconciliation(
  tankReading: TankReading | null,
  transactions: FuelTransaction[]
): ReconciliationResult {
  if (!tankReading) {
    return {
      tankUsed: 0,
      loggedUsed: 0,
      shortage: 0,
    };
  }

  const tankUsed = new Decimal(tankReading.pompEindLesing).minus(
    tankReading.pompBeginLesing
  );
  const loggedUsed = decimalSum(transactions.map((item) => item.litersIn));
  const shortage = tankUsed.minus(loggedUsed);

  return {
    tankUsed: tankUsed.toNumber(),
    loggedUsed: loggedUsed.toNumber(),
    shortage: shortage.toNumber(),
  };
}

export function calculateMonthTotals(
  transactions: FuelTransaction[],
  tasks: TaskCenter[]
): {
  totalLiters: number;
  sarsToelaatbaar: number;
  nieToelaatbaar: number;
} {
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const total = decimalSum(transactions.map((item) => item.litersIn));

  const allowed = decimalSum(
    transactions
      .filter((item) => taskById.get(item.taakId)?.isSarsToelaatbaar)
      .map((item) => item.litersIn)
  );

  const disallowed = total.minus(allowed);

  return {
    totalLiters: total.toNumber(),
    sarsToelaatbaar: allowed.toNumber(),
    nieToelaatbaar: disallowed.toNumber(),
  };
}

export function groupByVehicle(
  transactions: FuelTransaction[],
  vehicles: Vehicle[]
): Array<{ voertuigNaam: string; totaalLiters: number; transaksieTelling: number }> {
  const vehicleById = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const grouped = new Map<string, Decimal>();
  const counts = new Map<string, number>();

  for (const transaction of transactions) {
    const current = grouped.get(transaction.voertuigId) ?? new Decimal(0);
    grouped.set(transaction.voertuigId, current.plus(transaction.litersIn));
    counts.set(
      transaction.voertuigId,
      (counts.get(transaction.voertuigId) ?? 0) + 1
    );
  }

  return Array.from(grouped.entries())
    .map(([vehicleId, total]) => ({
      voertuigNaam: vehicleById.get(vehicleId)?.naam ?? "Onbekend",
      totaalLiters: total.toNumber(),
      transaksieTelling: counts.get(vehicleId) ?? 0,
    }))
    .sort((left, right) => right.totaalLiters - left.totaalLiters);
}

export function totalDeliveries(deliveries: TankDelivery[]): number {
  return decimalSum(deliveries.map((item) => item.litersOntvang)).toNumber();
}
